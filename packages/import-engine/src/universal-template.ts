/**
 * APP-23D — Atlas universal investment template (pure).
 *
 * One canonical transport for every origin (manual fill, future Nubank/Avenue
 * adapters). It is NOT a second engine: it emits `CanonicalInvestmentImportRow`
 * and the existing pipeline (classify → preview → confirm) does the rest.
 *
 * Safety rules encoded here:
 * - the layout version is a column, not a guess from headers alone;
 * - dates are civil `YYYY-MM-DD` only (no locale guessing);
 * - decimals are plain strings with `.` (no locale comma, no NaN/Infinity);
 * - a foreign row is never confirmable while foreign persistence is unsafe
 *   (it previews, but `confirmCapable === false`);
 * - withholding is never silently dropped: a row carrying it is preview-only.
 */

import { LocalDate, Money } from '@atlas/domain';
import type { ImportPreviewWarning } from './institution-sources';
import { isForeignInstitution, resolveCanonicalInstitution } from './institution-sources';

export const ATLAS_TEMPLATE_ID = 'ATLAS-INVESTMENTS';
export const ATLAS_TEMPLATE_VERSION = '2';
/** v1 files remain valid forever; v2 adds the two-sided FX fields. */
export const SUPPORTED_TEMPLATE_VERSIONS = ['1', '2'] as const;
export const ATLAS_TEMPLATE_PARSER_VERSION = 'atlas-universal-template@1';
export const ATLAS_TEMPLATE_XLSX_FILE = 'Atlas_Importacao_Investimentos.xlsx';
export const ATLAS_TEMPLATE_CSV_FILE = 'Atlas_Importacao_Investimentos.csv';
export const ATLAS_TEMPLATE_SHEET = 'Operacoes';

/** Core columns required in every template file. */
export const UNIVERSAL_TEMPLATE_CORE_COLUMNS = [
  'template_version',
  'institution',
  'account',
  'date',
  'event_type',
  'asset',
  'exchange',
  'currency',
  'quantity',
  'unit_price',
  'gross_amount',
  'fees',
  'from_currency',
  'from_amount',
  'to_currency',
  'to_amount',
] as const;

/** Optional columns understood by the parser. */
export const UNIVERSAL_TEMPLATE_OPTIONAL_COLUMNS = [
  'asset_type',
  'fx_rate',
  'fee_currency',
  'settlement_date',
  'withholding',
  'withholding_kind',
  'net_amount',
  'external_id',
  'description',
  'source_reference',
  'notes',
] as const;

export const UNIVERSAL_TEMPLATE_COLUMNS = [
  ...UNIVERSAL_TEMPLATE_CORE_COLUMNS,
  ...UNIVERSAL_TEMPLATE_OPTIONAL_COLUMNS,
] as const;

export type UniversalTemplateColumn = (typeof UNIVERSAL_TEMPLATE_COLUMNS)[number];

/** Event labels accepted by the template. */
export const TEMPLATE_EVENT_TYPES = [
  'BUY',
  'SELL',
  'DIVIDEND',
  'DEPOSIT',
  'WITHDRAWAL',
  'FEE',
  'FX',
] as const;
export type TemplateEventType = (typeof TEMPLATE_EVENT_TYPES)[number];

/** Recognized labels that are explicitly not representable yet. */
export const TEMPLATE_UNSUPPORTED_EVENT_LABELS = ['CORPORATE_ACTION'] as const;

export const TEMPLATE_CURRENCIES = ['BRL', 'USD'] as const;
export const TEMPLATE_WITHHOLDING_KINDS = ['FOREIGN_WITHHOLDING'] as const;

export type TemplateRowStatus = 'READY' | 'NEEDS_REVIEW' | 'UNSUPPORTED' | 'INVALID';

export interface TemplateIssue {
  readonly code: string;
  readonly field?: string;
  readonly message: string;
}

/**
 * Canonical import row — the single normalizer contract every adapter converges
 * to (B3, future Nubank/Avenue, universal template).
 */
export interface CanonicalInvestmentImportRow {
  readonly rowNumber: number;
  readonly templateVersion: string;
  readonly institutionRaw: string;
  readonly institutionCode: string | null;
  readonly accountLabel: string | null;
  readonly date: string;
  readonly settlementDate: string | null;
  readonly eventType: string;
  readonly asset: string | null;
  readonly assetType: string | null;
  readonly exchange: string | null;
  readonly currency: string;
  readonly quantity: string | null;
  readonly unitPrice: string | null;
  readonly grossAmount: string | null;
  readonly fees: string | null;
  /** APP-23G-R1 — two-sided FX fields (v2). Null for non-FX rows. */
  readonly fromCurrency: string | null;
  readonly fromAmount: string | null;
  readonly toCurrency: string | null;
  readonly toAmount: string | null;
  readonly fxRate: string | null;
  readonly feeCurrency: string | null;
  readonly withholding: string | null;
  readonly withholdingKind: string | null;
  readonly netAmount: string | null;
  readonly externalId: string | null;
  readonly description: string | null;
  readonly sourceReference: string | null;
  readonly notes: string | null;
  readonly status: TemplateRowStatus;
  /** False when the row may preview but must never be written to the ledger. */
  readonly confirmCapable: boolean;
  readonly issues: readonly TemplateIssue[];
  readonly warnings: readonly ImportPreviewWarning[];
}

export interface ParsedUniversalTemplate {
  readonly version: string | null;
  readonly rows: readonly CanonicalInvestmentImportRow[];
  readonly duplicateHeaders: readonly string[];
  readonly ignoredColumns: readonly string[];
  readonly headerIssues: readonly TemplateIssue[];
  readonly empty: boolean;
}

const DECIMAL_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
const CIVIL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

/** Exact decimal string validation. Rejects NaN, Infinity, locale commas, `1e3`. */
export function isStrictDecimal(value: string): boolean {
  return DECIMAL_PATTERN.test(value.trim());
}

export function isValidCivilDate(value: string): boolean {
  const trimmed = value.trim();
  if (!CIVIL_DATE_PATTERN.test(trimmed)) return false;
  try {
    LocalDate.from(trimmed);
    return true;
  } catch {
    return false;
  }
}

function isNonZeroDecimal(value: string | null): boolean {
  if (value === null) return false;
  return !/^-?0(?:\.0+)?$/.test(value.trim());
}

function cell(row: readonly string[], index: number | undefined): string {
  if (index === undefined) return '';
  return (row[index] ?? '').trim();
}

type EventFamily = 'TRADE' | 'INCOME' | 'CASH' | 'FX' | 'UNSUPPORTED';

function eventFamily(eventType: string): EventFamily {
  if (eventType === 'BUY' || eventType === 'SELL') return 'TRADE';
  if (eventType === 'DIVIDEND') return 'INCOME';
  if (eventType === 'DEPOSIT' || eventType === 'WITHDRAWAL' || eventType === 'FEE') return 'CASH';
  if (eventType === 'FX') return 'FX';
  return 'UNSUPPORTED';
}

/**
 * Parses a matrix (rows of cells) already extracted from CSV or XLSX.
 * Column order is irrelevant; unknown columns are ignored and reported.
 */
export function parseUniversalTemplateMatrix(
  matrix: readonly (readonly string[])[],
  options: { maxRows?: number } = {},
): ParsedUniversalTemplate {
  const maxRows = options.maxRows ?? 2000;
  const headerRow = matrix[0] ?? [];
  const normalizedHeaders = headerRow.map(normalizeHeader);

  const indexByColumn = new Map<UniversalTemplateColumn, number>();
  const duplicateHeaders: string[] = [];
  const ignoredColumns: string[] = [];

  normalizedHeaders.forEach((header, index) => {
    if (!header) return;
    const known = (UNIVERSAL_TEMPLATE_COLUMNS as readonly string[]).includes(header)
      ? (header as UniversalTemplateColumn)
      : null;
    if (!known) {
      ignoredColumns.push(headerRow[index] ?? header);
      return;
    }
    if (indexByColumn.has(known)) {
      duplicateHeaders.push(known);
      return;
    }
    indexByColumn.set(known, index);
  });

  const headerIssues: TemplateIssue[] = [];
  if (duplicateHeaders.length > 0) {
    headerIssues.push({
      code: 'DUPLICATE_HEADER',
      message: `Colunas duplicadas no modelo: ${[...new Set(duplicateHeaders)].join(', ')}`,
    });
  }
  const missing = UNIVERSAL_TEMPLATE_CORE_COLUMNS.filter((column) => !indexByColumn.has(column));
  if (missing.length > 0) {
    headerIssues.push({
      code: 'MISSING_REQUIRED_COLUMN',
      message: `Colunas obrigatórias ausentes: ${missing.join(', ')}`,
    });
  }

  const versionIndex = indexByColumn.get('template_version');
  const version = versionIndex !== undefined ? (matrix[1]?.[versionIndex] ?? '').trim() || null : null;

  const rows: CanonicalInvestmentImportRow[] = [];
  const dataRows = matrix.slice(1);

  for (let i = 0; i < dataRows.length; i += 1) {
    if (rows.length >= maxRows) break;
    const raw = dataRows[i]!;
    if (raw.every((value) => (value ?? '').trim() === '')) continue; // empty row: ignored
    rows.push(
      buildRow({
        rowNumber: i + 2, // 1-based sheet row (header is row 1)
        raw,
        indexByColumn,
        expectedVersion: version,
      }),
    );
  }

  return {
    version,
    rows,
    duplicateHeaders: [...new Set(duplicateHeaders)],
    ignoredColumns,
    headerIssues,
    empty: rows.length === 0,
  };
}

function buildRow(input: {
  rowNumber: number;
  raw: readonly string[];
  indexByColumn: Map<UniversalTemplateColumn, number>;
  expectedVersion: string | null;
}): CanonicalInvestmentImportRow {
  const get = (column: UniversalTemplateColumn): string => {
    const index = input.indexByColumn.get(column);
    return index === undefined ? '' : cell(input.raw, index);
  };

  const issues: TemplateIssue[] = [];
  const warnings = new Set<ImportPreviewWarning>();

  const templateVersion = get('template_version') || input.expectedVersion || '';
  if (!(SUPPORTED_TEMPLATE_VERSIONS as readonly string[]).includes(templateVersion)) {
    issues.push({
      code: 'UNSUPPORTED_TEMPLATE_VERSION',
      field: 'template_version',
      message: `Versão de modelo não suportada: "${templateVersion || '(vazia)'}". Suportadas: ${SUPPORTED_TEMPLATE_VERSIONS.join(', ')}.`,
    });
  }

  const institutionRaw = get('institution');
  const institutionCode = resolveCanonicalInstitution(institutionRaw);
  if (!institutionRaw) {
    issues.push({
      code: 'MISSING_INSTITUTION',
      field: 'institution',
      message: 'Instituição é obrigatória.',
    });
  } else if (!institutionCode) {
    warnings.add('UNKNOWN_INSTITUTION');
  }

  const accountLabel = get('account') || null;
  if (!accountLabel) {
    issues.push({ code: 'MISSING_ACCOUNT', field: 'account', message: 'Conta é obrigatória.' });
    warnings.add('UNKNOWN_ACCOUNT');
  }

  const date = get('date');
  if (!date) {
    issues.push({ code: 'MISSING_DATE', field: 'date', message: 'Data é obrigatória.' });
  } else if (!isValidCivilDate(date)) {
    issues.push({
      code: 'INVALID_DATE',
      field: 'date',
      message: `Data inválida: "${date}". Use YYYY-MM-DD.`,
    });
  }

  const settlementDate = get('settlement_date') || null;
  if (settlementDate && !isValidCivilDate(settlementDate)) {
    issues.push({
      code: 'INVALID_DATE',
      field: 'settlement_date',
      message: `Data de liquidação inválida: "${settlementDate}". Use YYYY-MM-DD.`,
    });
  }

  const eventRaw = get('event_type').toUpperCase();
  const eventType = eventRaw;
  const isV1 = templateVersion === '1';
  // In v1, FX is not representable because v1 lacks two-sided columns.
  const family = isV1 && eventType === 'FX' ? 'UNSUPPORTED' : eventFamily(eventType);
  if (!eventType) {
    issues.push({ code: 'MISSING_EVENT', field: 'event_type', message: 'Tipo de evento é obrigatório.' });
  } else if (family === 'UNSUPPORTED') {
    issues.push({
      code: 'UNSUPPORTED_EVENT',
      field: 'event_type',
      message: `Evento "${eventType}" ainda não é suportado pelo modelo.`,
    });
  }

  const asset = get('asset').toUpperCase() || null;
  const assetType = get('asset_type').toUpperCase() || null;
  const exchange = get('exchange').toUpperCase() || null;
  const currency = get('currency').toUpperCase();
  if (family !== 'FX') {
    if (!currency) {
      issues.push({ code: 'MISSING_CURRENCY', field: 'currency', message: 'Moeda é obrigatória.' });
      warnings.add('MISSING_CURRENCY');
    } else if (!(TEMPLATE_CURRENCIES as readonly string[]).includes(currency)) {
      issues.push({
        code: 'UNSUPPORTED_CURRENCY',
        field: 'currency',
        message: `Moeda "${currency}" não suportada. Use BRL ou USD.`,
      });
    }
  }

  const quantity = get('quantity') || null;
  const unitPrice = get('unit_price') || null;
  const grossAmount = get('gross_amount') || null;
  const fees = get('fees') || null;
  const withholding = get('withholding') || null;
  const netAmount = get('net_amount') || null;
  const withholdingKind = get('withholding_kind').toUpperCase() || null;
  // APP-23G-R1 — two-sided FX fields (v2). Ignored for non-FX rows.
  const fromCurrency = get('from_currency').toUpperCase() || null;
  const fromAmount = get('from_amount') || null;
  const toCurrency = get('to_currency').toUpperCase() || null;
  const toAmount = get('to_amount') || null;
  const fxRate = get('fx_rate') || null;
  const feeCurrency = get('fee_currency').toUpperCase() || null;

  for (const [field, value] of [
    ['quantity', quantity],
    ['unit_price', unitPrice],
    ['gross_amount', grossAmount],
    ['fees', fees],
    ['withholding', withholding],
    ['net_amount', netAmount],
    ['from_amount', fromAmount],
    ['to_amount', toAmount],
    ['fx_rate', fxRate],
  ] as const) {
    if (value !== null && !isStrictDecimal(value)) {
      issues.push({
        code: 'INVALID_DECIMAL',
        field,
        message: `Valor decimal inválido em "${field}": "${value}". Use ponto decimal e nenhum separador de milhar.`,
      });
    }
  }

  // APP-23F — income consistency. Values are copied exactly; a mismatch is a
  // review state (never silently overwritten) and blocks confirmation.
  let consistencyReview = false;
  const moneyOrNull = (value: string | null): Money | null =>
    value !== null && isStrictDecimal(value) ? Money.from(value, currency || 'BRL') : null;
  if (family === 'INCOME') {
    const gross = moneyOrNull(grossAmount);
    const tax = moneyOrNull(withholding);
    const net = moneyOrNull(netAmount);

    if (tax && tax.isNegative()) {
      issues.push({
        code: 'INVALID_WITHHOLDING',
        field: 'withholding',
        message: 'Retenção não pode ser negativa.',
      });
    }
    if (gross && tax && !tax.isNegative() && tax.compare(gross) > 0) {
      issues.push({
        code: 'WITHHOLDING_EXCEEDS_GROSS',
        field: 'withholding',
        message: 'Retenção maior que o valor bruto.',
      });
    }
    if (gross && tax && !tax.isNegative() && net) {
      const expectedNet = gross.subtract(tax);
      if (!net.equals(expectedNet)) {
        consistencyReview = true;
        issues.push({
          code: 'NET_MISMATCH',
          field: 'net_amount',
          message: 'Valor líquido não corresponde a bruto menos retenção.',
        });
      }
    }
    if (gross && !tax && net && !net.equals(gross)) {
      consistencyReview = true;
      issues.push({
        code: 'UNEXPLAINED_NET_DIFFERENCE',
        field: 'net_amount',
        message: 'Há diferença entre bruto e líquido sem retenção informada.',
      });
    }
  }
  const foreignByCurrency = currency !== '' && currency !== 'BRL';
  const foreignByInstitution = isForeignInstitution(
    institutionCode as Parameters<typeof isForeignInstitution>[0],
  );
  const isForeign = foreignByCurrency || foreignByInstitution;

  if (assetType && !['STOCK', 'ETF'].includes(assetType)) {
    issues.push({
      code: 'UNSUPPORTED_ASSET_TYPE',
      field: 'asset_type',
      message: "Tipo de ativo \"" + assetType + "\" não suportado no modelo. Use STOCK ou ETF.",
    });
  }

  // Required fields per event family.
  if (family === 'TRADE') {
    if (!asset) issues.push({ code: 'MISSING_ASSET', field: 'asset', message: 'Ativo é obrigatório para compra/venda.' });
    if (!quantity) issues.push({ code: 'MISSING_QUANTITY', field: 'quantity', message: 'Quantidade é obrigatória.' });
    if (!unitPrice) issues.push({ code: 'MISSING_UNIT_PRICE', field: 'unit_price', message: 'Preço unitário é obrigatório.' });
    if (isForeign && !exchange) {
      issues.push({
        code: 'MISSING_EXCHANGE',
        field: 'exchange',
        message: 'Exchange é obrigatória para ativos estrangeiros.',
      });
      warnings.add('UNKNOWN_EXCHANGE');
    }
  }
  if (family === 'INCOME') {
    if (!asset) issues.push({ code: 'MISSING_ASSET', field: 'asset', message: 'Ativo é obrigatório para proventos.' });
    if (!grossAmount) issues.push({ code: 'MISSING_AMOUNT', field: 'gross_amount', message: 'Valor bruto é obrigatório.' });
  }
  if (family === 'CASH') {
    if (!grossAmount) issues.push({ code: 'MISSING_AMOUNT', field: 'gross_amount', message: 'Valor é obrigatório.' });
  }
  if (family === 'FX') {
    // APP-23G-R1 — both sides are mandatory and must be distinct currencies.
    if (!fromCurrency) {
      issues.push({ code: 'MISSING_FROM_CURRENCY', field: 'from_currency', message: 'Moeda de origem é obrigatória.' });
    }
    if (!fromAmount) {
      issues.push({ code: 'MISSING_FROM_AMOUNT', field: 'from_amount', message: 'Valor de origem é obrigatório.' });
    }
    if (!toCurrency) {
      issues.push({ code: 'MISSING_TO_CURRENCY', field: 'to_currency', message: 'Moeda de destino é obrigatória.' });
    }
    if (!toAmount) {
      issues.push({ code: 'MISSING_TO_AMOUNT', field: 'to_amount', message: 'Valor de destino é obrigatório.' });
    }
    for (const [field, value] of [
      ['from_currency', fromCurrency],
      ['to_currency', toCurrency],
    ] as const) {
      if (value && !(TEMPLATE_CURRENCIES as readonly string[]).includes(value)) {
        issues.push({
          code: 'UNSUPPORTED_CURRENCY',
          field,
          message: `Moeda "${value}" não suportada. Use BRL ou USD.`,
        });
      }
    }
    if (fromCurrency && toCurrency && fromCurrency === toCurrency) {
      issues.push({
        code: 'SAME_CURRENCY_FX',
        field: 'to_currency',
        message: 'Câmbio exige moedas de origem e destino diferentes.',
      });
    }
    const positive = (value: string | null): boolean =>
      value !== null && isStrictDecimal(value) && Money.from(value, 'BRL').isPositive();
    if (fromAmount && isStrictDecimal(fromAmount) && !positive(fromAmount)) {
      issues.push({ code: 'INVALID_FX_AMOUNT', field: 'from_amount', message: 'Valor de origem deve ser positivo.' });
    }
    if (toAmount && isStrictDecimal(toAmount) && !positive(toAmount)) {
      issues.push({ code: 'INVALID_FX_AMOUNT', field: 'to_amount', message: 'Valor de destino deve ser positivo.' });
    }
    if (fxRate && isStrictDecimal(fxRate) && !positive(fxRate)) {
      issues.push({ code: 'INVALID_FX_RATE', field: 'fx_rate', message: 'Taxa deve ser positiva.' });
    }
    if (fees && !feeCurrency) {
      issues.push({ code: 'MISSING_FEE_CURRENCY', field: 'fee_currency', message: 'Tarifa exige moeda.' });
    }
    if (feeCurrency && !fees) {
      issues.push({ code: 'MISSING_FEE_AMOUNT', field: 'fees', message: 'Moeda da tarifa exige valor.' });
    }
    if (feeCurrency && !(TEMPLATE_CURRENCIES as readonly string[]).includes(feeCurrency)) {
      issues.push({
        code: 'UNSUPPORTED_CURRENCY',
        field: 'fee_currency',
        message: `Moeda da tarifa "${feeCurrency}" não suportada. Use BRL ou USD.`,
      });
    }
  }

  if (withholdingKind && !(TEMPLATE_WITHHOLDING_KINDS as readonly string[]).includes(withholdingKind)) {
    issues.push({
      code: 'UNSUPPORTED_WITHHOLDING_KIND',
      field: 'withholding_kind',
      message: `Tipo de retenção "${withholdingKind}" não suportado. Use FOREIGN_WITHHOLDING.`,
    });
  }
  if (isNonZeroDecimal(withholding) && withholdingKind !== 'FOREIGN_WITHHOLDING') {
    issues.push({
      code: 'MISSING_WITHHOLDING_KIND',
      field: 'withholding_kind',
      message: 'Informe withholding_kind = FOREIGN_WITHHOLDING quando houver retenção.',
    });
  }

  // Gross amount is authoritative. No derived arithmetic is performed here
  // (zero float in financial paths); a divergence is resolved in preview review.

  const hasBlockingIssue = issues.some((issue) => issue.code !== 'NET_MISMATCH' && issue.code !== 'UNEXPLAINED_NET_DIFFERENCE');
  const confirmCapable = !hasBlockingIssue && !consistencyReview && canConfirmRow({
    eventType,
    currency,
    isForeign,
    withholding,
  });

  let status: TemplateRowStatus;
  if (hasBlockingIssue) {
    status = family === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'INVALID';
  } else if (consistencyReview) {
    status = 'NEEDS_REVIEW';
  } else if (!confirmCapable) {
    status = 'UNSUPPORTED';
  } else {
    status = 'READY';
  }

  // Tax is unsupported for the whole foreign universe, even when import is safe.
  if (isForeign) warnings.add('FOREIGN_TAX_UNSUPPORTED');

  return Object.freeze({
    rowNumber: input.rowNumber,
    templateVersion,
    institutionRaw,
    institutionCode,
    accountLabel,
    date,
    settlementDate,
    eventType,
    asset,
    assetType,
    exchange,
    currency,
    quantity,
    unitPrice,
    grossAmount,
    fees,
    fromCurrency,
    fromAmount,
    toCurrency,
    toAmount,
    fxRate,
    feeCurrency,
    withholding,
    withholdingKind,
    netAmount,
    externalId: get('external_id') || null,
    description: get('description') || null,
    sourceReference: get('source_reference') || null,
    notes: get('notes') || null,
    status,
    confirmCapable,
    issues: Object.freeze(issues),
    warnings: Object.freeze([...warnings].sort() as ImportPreviewWarning[]),
  });
}

/**
 * APP-23E capability gate.
 *
 * After the jurisdiction boundary exists, foreign BUY/SELL are safe to persist
 * (native USD, fractional quantities, no Brazilian tax routing). Foreign
 * dividends remain preview-only because the income model cannot persist the
 * foreign withholding without losing semantics. Cash events stay deferred.
 */
export function canConfirmRow(input: {
  eventType: string;
  currency: string;
  isForeign: boolean;
  withholding: string | null;
}): boolean {
  // APP-23G-R1 — a valid two-sided FX row is persistable as its own event.
  if (input.eventType === 'FX') return true;
  // Trades: Brazilian or foreign, both persistable with native currency.
  if (input.eventType === 'BUY' || input.eventType === 'SELL') return true;

  // Dividends: the gross is the ledger amount and the withholding is persisted
  // in the generic `taxes` field (APP-23F), so foreign dividends are safe.
  // Brazilian dividends with withholding remain blocked: their withholding is
  // IRRF-adjacent and has no canonical capture path in this phase.
  if (input.eventType === 'DIVIDEND') {
    if (isNonZeroDecimal(input.withholding)) {
      return input.isForeign && input.currency !== 'BRL';
    }
    return input.isForeign || input.currency === 'BRL';
  }

  // Cash movements and operational fees are value-only events in the native
  // currency; the ledger already supports them (no asset required).
  if (
    input.eventType === 'DEPOSIT' ||
    input.eventType === 'WITHDRAWAL' ||
    input.eventType === 'FEE'
  ) {
    return true;
  }

  return false;
}

/** Detects the Atlas template from a header sample (never from the filename). */
export function detectUniversalTemplate(input: {
  headerRow: readonly string[];
}): { isAtlasTemplate: boolean; version: string | null; reason: string } {
  const headers = input.headerRow.map(normalizeHeader);
  const has = (column: string): boolean => headers.includes(column);
  const versionIndex = headers.indexOf('template_version');
  const hasMarker = versionIndex >= 0 || has('institution');
  const expected = ['template_version', 'institution', 'event_type', 'asset', 'currency'];
  const matches = expected.filter((column) => has(column)).length;

  if (hasMarker && matches >= 4 && has('event_type') && has('institution')) {
    return {
      isAtlasTemplate: true,
      version: null,
      reason: 'Cabeçalho do Modelo do Atlas reconhecido.',
    };
  }
  return {
    isAtlasTemplate: false,
    version: null,
    reason: 'Cabeçalho não corresponde ao Modelo do Atlas.',
  };
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

/** Deterministic CSV cell formatting (quotes/commas). Content is Atlas-owned. */
function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/**
 * CSV representation of the `Operacoes` sheet: header only, no example rows
 * (examples live in the XLSX `Exemplos` sheet so they can never be imported by
 * accident). CRLF keeps Windows/Excel interoperability.
 */
export function buildUniversalTemplateCsv(): string {
  return `${UNIVERSAL_TEMPLATE_COLUMNS.map(csvCell).join(',')}\r\n`;
}

export interface UniversalTemplateExample {
  readonly label: string;
  readonly cells: readonly string[];
}

function exampleRow(
  label: string,
  values: Readonly<Record<string, string>>,
): UniversalTemplateExample {
  return { label, cells: UNIVERSAL_TEMPLATE_COLUMNS.map((column) => values[column] ?? '') };
}

/** Synthetic examples only — never user data. Marked as examples in the sheet. */
export const UNIVERSAL_TEMPLATE_EXAMPLES: readonly UniversalTemplateExample[] = Object.freeze([
  exampleRow('EXEMPLO — REMOVER ANTES DE IMPORTAR (Brasil)', {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'NUBANK',
    account: 'Nubank — Conta de Investimentos',
    date: '2026-10-08',
    event_type: 'BUY',
    asset: 'ITSA4',
    asset_type: 'STOCK',
    exchange: 'B3',
    currency: 'BRL',
    quantity: '100',
    unit_price: '10.50',
    gross_amount: '1050.00',
    fees: '0',
    external_id: 'exemplo-br-1',
    description: 'Compra exemplo',
    source_reference: 'exemplo sintético',
  }),
  exampleRow('EXEMPLO — REMOVER ANTES DE IMPORTAR (Exterior)', {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-15',
    event_type: 'BUY',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '0.5',
    unit_price: '212.34',
    gross_amount: '106.17',
    fees: '0',
    external_id: 'exemplo-us-1',
    description: 'Compra fracionada exemplo',
    source_reference: 'exemplo sintético',
  }),
  exampleRow('EXEMPLO — REMOVER ANTES DE IMPORTAR (Dividendo)', {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-20',
    event_type: 'DIVIDEND',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    gross_amount: '10.00',
    withholding: '3.00',
    withholding_kind: 'FOREIGN_WITHHOLDING',
    net_amount: '7.00',
    external_id: 'exemplo-div-1',
    description: 'Dividendo exemplo',
    source_reference: 'exemplo sintético',
  }),
  exampleRow('EXEMPLO — REMOVER ANTES DE IMPORTAR (Câmbio BRL → USD)', {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-21',
    event_type: 'FX',
    from_currency: 'BRL',
    from_amount: '5400.00',
    to_currency: 'USD',
    to_amount: '1000.00',
    fx_rate: '5.40',
    fees: '20.00',
    fee_currency: 'BRL',
    external_id: 'exemplo-fx-1',
    description: 'Conversão exemplo',
    source_reference: 'exemplo sintético',
  }),
  exampleRow('EXEMPLO — REMOVER ANTES DE IMPORTAR (Depósito USD)', {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-22',
    event_type: 'DEPOSIT',
    currency: 'USD',
    gross_amount: '1000.00',
    external_id: 'exemplo-cash-1',
    description: 'Depósito exemplo',
    source_reference: 'exemplo sintético',
  }),
]);
export const UNIVERSAL_TEMPLATE_INSTRUCTIONS: readonly string[] = Object.freeze([
  'Modelo de importação do Atlas — formato de transporte, não é backup nem extrato da corretora.',
  'Preencha apenas a aba Operacoes. A aba Exemplos é ilustrativa e não é importada.',
  'template_version deve ser 1. Datas no formato YYYY-MM-DD. Decimais com ponto (ex.: 10.50); não use vírgula.',
  'Eventos aceitos: BUY, SELL, DIVIDEND, DEPOSIT, WITHDRAWAL, FEE. FX e eventos corporativos ainda não são suportados.',
  'institution: use o código conhecido (NUBANK, AVENUE, B3) ou o nome exato da corretora.',
  'account: nome da conta no Atlas. Se houver mais de uma conta compatível, a linha vai para revisão.',
  'Ativos estrangeiros exigem asset + exchange + currency (ex.: AAPL / NASDAQ / USD).',
  'Retenção estrangeira: preencha withholding e withholding_kind = FOREIGN_WITHHOLDING. Nunca é IRRF.',
  'Hoje só é possível confirmar operações brasileiras (BRL) de compra, venda e proventos sem retenção.',
  'Linhas estrangeiras e eventos de caixa aparecem na prévia, mas não podem ser confirmadas nesta fase.',
  'Duplicidades entre arquivos diferentes aparecem como possível duplicidade; nada é mesclado automaticamente.',
]);

/** XLSX template with Operacoes / Instrucoes / Listas / Exemplos sheets. */
export async function buildUniversalTemplateXlsx(): Promise<Buffer> {
  const ExcelJS = await import('exceljs');
  const workbook = new (ExcelJS.default ?? ExcelJS).Workbook();
  workbook.creator = 'Project Atlas';
  workbook.title = 'Modelo de Importação de Investimentos';

  const operations = workbook.addWorksheet(ATLAS_TEMPLATE_SHEET);
  operations.addRow([...UNIVERSAL_TEMPLATE_COLUMNS]);
  operations.getRow(1).font = { bold: true };
  operations.views = [{ state: 'frozen', ySplit: 1 }];
  UNIVERSAL_TEMPLATE_COLUMNS.forEach((column, index) => {
    operations.getColumn(index + 1).width = Math.max(14, column.length + 4);
  });

  const listSheet = workbook.addWorksheet('Listas');
  listSheet.addRow(['event_type', 'currency', 'withholding_kind']);
  listSheet.getRow(1).font = { bold: true };
  const maxList = Math.max(
    TEMPLATE_EVENT_TYPES.length,
    TEMPLATE_CURRENCIES.length,
    TEMPLATE_WITHHOLDING_KINDS.length,
  );
  for (let i = 0; i < maxList; i += 1) {
    listSheet.addRow([
      TEMPLATE_EVENT_TYPES[i] ?? '',
      TEMPLATE_CURRENCIES[i] ?? '',
      TEMPLATE_WITHHOLDING_KINDS[i] ?? '',
    ]);
  }

  const instructions = workbook.addWorksheet('Instrucoes');
  instructions.columns = [{ width: 120 }];
  for (const line of UNIVERSAL_TEMPLATE_INSTRUCTIONS) instructions.addRow([line]);

  const examples = workbook.addWorksheet('Exemplos');
  examples.addRow(['#', ...UNIVERSAL_TEMPLATE_COLUMNS]);
  examples.getRow(1).font = { bold: true };
  for (const example of UNIVERSAL_TEMPLATE_EXAMPLES) {
    examples.addRow([example.label, ...example.cells]);
  }

  // Dropdowns are intentionally omitted: exceljs 4 typing is unstable and the
  // server validates every value regardless (no macros, no formulas).

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/** Converts the XLSX `Operacoes` sheet into the parser matrix. */
export async function readUniversalTemplateXlsx(
  buffer: Buffer,
): Promise<{ matrix: string[][]; sheetFound: boolean }> {
  const ExcelJS = await import('exceljs');
  const workbook = new (ExcelJS.default ?? ExcelJS).Workbook();
  await workbook.xlsx.load(buffer as unknown as never);
  const sheet = workbook.getWorksheet(ATLAS_TEMPLATE_SHEET) ?? workbook.worksheets[0];
  if (!sheet) return { matrix: [], sheetFound: false };

  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell) => {
      const value = cell.value;
      if (value === null || value === undefined) {
        cells.push('');
      } else if (typeof value === 'object' && 'text' in value) {
        cells.push(String((value as { text: unknown }).text ?? ''));
      } else if (typeof value === 'object' && 'result' in value) {
        cells.push(String((value as { result: unknown }).result ?? ''));
      } else {
        cells.push(String(value));
      }
    });
    matrix.push(cells);
  });
  return { matrix, sheetFound: true };
}