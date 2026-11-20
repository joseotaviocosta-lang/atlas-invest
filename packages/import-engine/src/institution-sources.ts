/**
 * APP-23A — Multi-institution ingestion foundation (pure).
 *
 * Separates three concepts that are frequently confused when a document is
 * imported:
 *
 *   Institution  = who holds the custody (Nubank, Avenue).
 *   Source       = which document/transport produced the evidence
 *                  (B3 Área do Investidor export, Nubank note, Avenue
 *                  statement).
 *   Market       = the trading venue (B3). B3 is NOT the broker: an export
 *                  produced by B3 may describe positions custodied at Nubank.
 *
 * No I/O, no parsing, no ledger writes. Financial amounts are decimal strings;
 * dates are civil `YYYY-MM-DD` strings (never timestamps).
 */

import { createHash } from 'node:crypto';
import { normalizeDecimalValue } from './fingerprint';

// ---------------------------------------------------------------------------
// Institutions
// ---------------------------------------------------------------------------

export const INSTITUTION_ROLES = [
  /** Holds the investor's custody; owns the account. */
  'CUSTODIAN',
  /** Trading venue / market infrastructure. Never the custodian in an import. */
  'MARKET_INFRASTRUCTURE',
] as const;
export type InstitutionRole = (typeof INSTITUTION_ROLES)[number];

export const CANONICAL_INSTITUTION_CODES = ['NUBANK', 'AVENUE', 'B3'] as const;
export type CanonicalInstitutionCode = (typeof CANONICAL_INSTITUTION_CODES)[number];

export interface CanonicalInstitution {
  readonly code: CanonicalInstitutionCode;
  readonly displayName: string;
  readonly role: InstitutionRole;
  readonly country: string;
  readonly defaultCurrency: string;
  /** Lower-case aliases accepted when normalizing a document's institution name. */
  readonly aliases: readonly string[];
  readonly notes: string;
}

/**
 * NUBANK vs NUINVEST: NuInvest was Nubank's investment platform. The custody
 * institution today is Nubank, so the catalogue keeps a single institution and
 * treats "NuInvest" as an alias (decision recorded in
 * docs/imports/MULTI_INSTITUTION_INGESTION_FOUNDATION.md). A separate code
 * would duplicate the same custody and split positions.
 */
export const CANONICAL_INSTITUTIONS: readonly CanonicalInstitution[] = Object.freeze([
  {
    code: 'NUBANK',
    displayName: 'Nubank',
    role: 'CUSTODIAN',
    country: 'BR',
    defaultCurrency: 'BRL',
    aliases: ['nubank', 'nuinvest', 'nu invest', 'nu pagamentos', 'nu financeira'],
    notes:
      'Brazilian custody. B3-listed assets arrive through the B3 export; CDB, Tesouro Direto, funds and Caixinhas come from Nubank documents.',
  },
  {
    code: 'AVENUE',
    displayName: 'Avenue',
    role: 'CUSTODIAN',
    country: 'US',
    defaultCurrency: 'USD',
    aliases: ['avenue', 'avenue securities', 'avenue usa'],
    notes:
      'US custody. Native currency USD; fractional shares and foreign withholding are expected. Foreign tax is out of scope.',
  },
  {
    code: 'B3',
    displayName: 'B3',
    role: 'MARKET_INFRASTRUCTURE',
    country: 'BR',
    defaultCurrency: 'BRL',
    aliases: ['b3', 'b3 s.a', 'brasil bolsa balcao', 'brasil, bolsa, balcão'],
    notes:
      'Market infrastructure and document source. Never recorded as the custodian of an imported position.',
  },
]);

const INSTITUTION_BY_CODE = new Map(
  CANONICAL_INSTITUTIONS.map((institution) => [institution.code, institution]),
);

export function getCanonicalInstitution(
  code: string,
): CanonicalInstitution | undefined {
  return INSTITUTION_BY_CODE.get(code as CanonicalInstitutionCode);
}

/** Lower-case ASCII-ish normalization (accents stripped, whitespace collapsed). */
export function normalizeInstitutionName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Maps a document's institution label to a canonical code. Unknown labels are
 * NOT guessed: they return null and stay in review (fail-closed).
 */
export function resolveCanonicalInstitution(raw: string | null | undefined): CanonicalInstitutionCode | null {
  if (!raw) return null;
  const normalized = normalizeInstitutionName(raw);
  if (!normalized) return null;
  for (const institution of CANONICAL_INSTITUTIONS) {
    if (institution.aliases.some((alias) => normalizeInstitutionName(alias) === normalized)) {
      return institution.code;
    }
  }
  return null;
}

export function isForeignInstitution(code: CanonicalInstitutionCode | null | undefined): boolean {
  if (!code) return false;
  return getCanonicalInstitution(code)?.country !== 'BR';
}

// ---------------------------------------------------------------------------
// Import sources
// ---------------------------------------------------------------------------

export const IMPORT_SOURCE_FAMILIES = [
  'B3_MANUAL_EXPORT',
  'B3_API',
  'NUBANK_DOCUMENT',
  'AVENUE_DOCUMENT',
  'GENERIC_CSV',
] as const;
export type ImportSourceFamily = (typeof IMPORT_SOURCE_FAMILIES)[number];

export const IMPORT_SOURCE_TRANSPORTS = ['FILE_UPLOAD'] as const;
export type ImportSourceTransport = (typeof IMPORT_SOURCE_TRANSPORTS)[number];

export const IMPORT_SOURCE_STATUSES = [
  /** Contract + detector exist and the existing pipeline consumes it today. */
  'FOUNDATION',
  /** Official document exists but the layout was not seen yet. No parser, no promise. */
  'DISCOVERY_REQUIRED',
  /** Deliberately unavailable; requires a commercial/technical contract. */
  'NOT_AVAILABLE_TO_PERSONAL_PILOT',
] as const;
export type ImportSourceStatus = (typeof IMPORT_SOURCE_STATUSES)[number];

export const IMPORT_SOURCE_TAX_STATUSES = [
  /** Settled by the existing Brazilian engines (4G equity / FII / 6015). */
  'BR_EXISTING_ENGINE',
  /** Outside the tax engines today; no tax conclusion is produced. */
  'OUT_OF_SCOPE',
  /** Foreign assets are explicitly unsupported for tax (fail-closed). */
  'FOREIGN_TAX_UNSUPPORTED',
  /** Not a taxable event family (baseline, cash movement). */
  'NOT_APPLICABLE',
] as const;
export type ImportSourceTaxStatus = (typeof IMPORT_SOURCE_TAX_STATUSES)[number];

export interface ImportSourceDefinition {
  readonly id: string;
  readonly family: ImportSourceFamily;
  /** Who ISSUED the document (may be B3). Never the custody of the imported row. */
  readonly issuingInstitutionCode: CanonicalInstitutionCode;
  /** Where the custody institution of each row comes from. */
  readonly custodyInstitutionSource: 'DOCUMENT_FIELD' | 'FIXED';
  readonly transport: ImportSourceTransport;
  readonly status: ImportSourceStatus;
  /** Formats the source can produce, when known from official documentation. */
  readonly formats: readonly string[];
  /** Asset families this source can describe (documentation-level). */
  readonly assetFamilies: readonly string[];
  readonly taxStatus: ImportSourceTaxStatus;
  /** Existing pipeline sourceType consumed today (only for FOUNDATION sources). */
  readonly existingSourceType?: string;
  readonly honestDescription: string;
}

export const IMPORT_SOURCES: readonly ImportSourceDefinition[] = Object.freeze([
  // ---- B3 (market infrastructure / document source) ----------------------
  {
    id: 'B3_INVESTOR_EXPORT',
    family: 'B3_MANUAL_EXPORT',
    issuingInstitutionCode: 'B3',
    custodyInstitutionSource: 'DOCUMENT_FIELD',
    transport: 'FILE_UPLOAD',
    status: 'FOUNDATION',
    formats: ['XLSX'],
    assetFamilies: ['B3_LISTED'],
    taxStatus: 'BR_EXISTING_ENGINE',
    existingSourceType: 'B3_NEGOTIATION_XLSX',
    honestDescription:
      'Importe arquivo exportado da Área do Investidor da B3 (negociações, movimentação ou relatório anual). A instituição real vem do próprio documento; a B3 não é a corretora.',
  },
  {
    id: 'B3_API',
    family: 'B3_API',
    issuingInstitutionCode: 'B3',
    custodyInstitutionSource: 'DOCUMENT_FIELD',
    transport: 'FILE_UPLOAD',
    status: 'NOT_AVAILABLE_TO_PERSONAL_PILOT',
    formats: [],
    assetFamilies: ['B3_LISTED'],
    taxStatus: 'BR_EXISTING_ENGINE',
    honestDescription:
      'A Área do Investidor expõe API apenas no modelo B2B. Não há conexão automática para pessoa física nesta fase.',
  },
  // ---- Nubank ------------------------------------------------------------
  {
    id: 'NUBANK_TRADE_NOTE',
    family: 'NUBANK_DOCUMENT',
    issuingInstitutionCode: 'NUBANK',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['B3_LISTED'],
    taxStatus: 'BR_EXISTING_ENGINE',
    honestDescription:
      'Notas de negociação do Nubank. Complementam o export da B3 como evidência; o layout ainda não foi validado.',
  },
  {
    id: 'NUBANK_FIXED_INCOME_NOTE',
    family: 'NUBANK_DOCUMENT',
    issuingInstitutionCode: 'NUBANK',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FIXED_INCOME_CDB', 'FIXED_INCOME_LCI_LCA', 'FIXED_INCOME_TESOURO'],
    taxStatus: 'OUT_OF_SCOPE',
    honestDescription:
      'Notas de CDB, LCI/LCA e Tesouro Direto. Sem parser validado; nenhum valor ou imposto é calculado.',
  },
  {
    id: 'NUBANK_INVESTMENT_STATEMENT',
    family: 'NUBANK_DOCUMENT',
    issuingInstitutionCode: 'NUBANK',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FUNDS', 'FIXED_INCOME_CDB', 'B3_LISTED'],
    taxStatus: 'OUT_OF_SCOPE',
    honestDescription:
      'Extrato consolidado de investimentos do Nubank. Layout ainda não disponível para desenho de parser.',
  },
  {
    id: 'NUBANK_CAIXINHA',
    family: 'NUBANK_DOCUMENT',
    issuingInstitutionCode: 'NUBANK',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: [],
    assetFamilies: ['CASH_SAVINGS_BUCKET'],
    taxStatus: 'OUT_OF_SCOPE',
    honestDescription:
      'Caixinhas não são fornecidas pela Área do Investidor da B3. Fonte independente, documentação pendente.',
  },
  // ---- Avenue ------------------------------------------------------------
  {
    id: 'AVENUE_INVESTMENT_STATEMENT',
    family: 'AVENUE_DOCUMENT',
    issuingInstitutionCode: 'AVENUE',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FOREIGN_STOCK', 'FOREIGN_ETF', 'FOREIGN_CASH'],
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    honestDescription:
      'Extrato da conta de investimentos Avenue (posições, saldo e movimentações). Layout ainda não validado.',
  },
  {
    id: 'AVENUE_TRADE_CONFIRMATION',
    family: 'AVENUE_DOCUMENT',
    issuingInstitutionCode: 'AVENUE',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FOREIGN_STOCK', 'FOREIGN_ETF'],
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    honestDescription:
      'Confirmações de ordens e notas de corretagem Avenue (compras e vendas, inclusive frações).',
  },
  {
    id: 'AVENUE_INCOME_REPORT',
    family: 'AVENUE_DOCUMENT',
    issuingInstitutionCode: 'AVENUE',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FOREIGN_DIVIDENDS'],
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    honestDescription:
      'Relatórios mensais de rendimentos e dividendos no exterior, com retenção estrangeira separada.',
  },
  {
    id: 'AVENUE_CAPITAL_GAINS_REPORT',
    family: 'AVENUE_DOCUMENT',
    issuingInstitutionCode: 'AVENUE',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FOREIGN_STOCK', 'FOREIGN_ETF'],
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    honestDescription:
      'Relatórios mensais de ganhos de capital Avenue. Não alimentam DARF 6015 nem motores fiscais brasileiros.',
  },
  {
    id: 'AVENUE_ANNUAL_REPORT',
    family: 'AVENUE_DOCUMENT',
    issuingInstitutionCode: 'AVENUE',
    custodyInstitutionSource: 'FIXED',
    transport: 'FILE_UPLOAD',
    status: 'DISCOVERY_REQUIRED',
    formats: ['PDF'],
    assetFamilies: ['FOREIGN_STOCK', 'FOREIGN_ETF', 'FOREIGN_CASH'],
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    honestDescription:
      'Relatório anual Avenue consolidando posições e rendimentos do ano-calendário.',
  },
  // ---- Generic CSV (existing pipeline) -----------------------------------
  {
    id: 'GENERIC_CSV',
    family: 'GENERIC_CSV',
    issuingInstitutionCode: 'B3',
    custodyInstitutionSource: 'DOCUMENT_FIELD',
    transport: 'FILE_UPLOAD',
    status: 'FOUNDATION',
    formats: ['CSV'],
    assetFamilies: ['B3_LISTED'],
    taxStatus: 'BR_EXISTING_ENGINE',
    existingSourceType: 'GENERIC_CSV',
    honestDescription:
      'CSV no formato canônico do Atlas (data, ticker, operação, quantidade e preço).',
  },
]);

export function getImportSource(id: string): ImportSourceDefinition | undefined {
  return IMPORT_SOURCES.find((source) => source.id === id);
}

export function listImportSourcesByInstitution(
  code: CanonicalInstitutionCode,
): readonly ImportSourceDefinition[] {
  return IMPORT_SOURCES.filter((source) => source.issuingInstitutionCode === code);
}

/**
 * Sources that can carry foreign assets. Their results must never be mapped to
 * BRAZILIAN_EQUITY, FII, or a 6015 obligation (APP-23A §50/§51).
 */
export function isForeignSource(id: string): boolean {
  const source = getImportSource(id);
  return source?.taxStatus === 'FOREIGN_TAX_UNSUPPORTED';
}

// ---------------------------------------------------------------------------
// Source detection
// ---------------------------------------------------------------------------

export const DETECTION_CONFIDENCES = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type DetectionConfidence = (typeof DETECTION_CONFIDENCES)[number];

export type ImportSourceDetection =
  | {
      readonly kind: 'DETECTED';
      readonly sourceId: string;
      readonly confidence: DetectionConfidence;
      readonly reason: string;
    }
  | {
      readonly kind: 'DISCOVERY_REQUIRED';
      readonly sourceId: string;
      readonly confidence: 'LOW';
      readonly reason: string;
    }
  | {
      readonly kind: 'UNSUPPORTED_FORMAT';
      readonly sourceId: null;
      readonly confidence: 'LOW';
      readonly reason: string;
    };

export interface SourceDetectionInput {
  readonly fileName: string;
  /** First ~2 KB of text content, when the transport is textual. */
  readonly headerSample?: string;
}

const B3_FILE_HINTS = ['b3', 'area do investidor', 'area-do-investidor', 'negociacao', 'movimentacao'];
const NUBANK_FILE_HINTS = ['nubank', 'nuinvest', 'nuinvest'];
const AVENUE_FILE_HINTS = ['avenue'];

function lower(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Recognizes what the file most likely is, using only extension, filename and an
 * optional header sample. It never guesses a layout it has not seen: documents
 * from Nubank/Avenue are reported as DISCOVERY_REQUIRED instead of "detected".
 *
 * The authoritative B3 sheet detection stays in `detectB3XlsxLayout` (it opens
 * the workbook); this function only narrows the candidate source.
 */
export function detectImportSource(input: SourceDetectionInput): ImportSourceDetection {
  const name = input.fileName.trim();
  const normalizedName = lower(name);
  const extension = normalizedName.includes('.')
    ? normalizedName.slice(normalizedName.lastIndexOf('.'))
    : '';
  const header = lower(input.headerSample ?? '');

  if (extension === '.csv') {
    return {
      kind: 'DETECTED',
      sourceId: 'GENERIC_CSV',
      confidence: 'HIGH',
      reason: 'Extensão .csv no contrato canônico do Atlas.',
    };
  }

  if (extension !== '.xlsx' && extension !== '.xls' && extension !== '.pdf') {
    return {
      kind: 'UNSUPPORTED_FORMAT',
      sourceId: null,
      confidence: 'LOW',
      reason: `Extensão "${extension || '(sem extensão)'}" não reconhecida.`,
    };
  }

  const haystack = `${normalizedName} ${header}`;

  if (extension === '.pdf') {
    if (NUBANK_FILE_HINTS.some((hint) => haystack.includes(hint))) {
      return {
        kind: 'DISCOVERY_REQUIRED',
        sourceId: 'NUBANK_INVESTMENT_STATEMENT',
        confidence: 'LOW',
        reason: 'PDF do Nubank identificado pelo nome; layout ainda não validado.',
      };
    }
    if (AVENUE_FILE_HINTS.some((hint) => haystack.includes(hint))) {
      return {
        kind: 'DISCOVERY_REQUIRED',
        sourceId: 'AVENUE_INVESTMENT_STATEMENT',
        confidence: 'LOW',
        reason: 'PDF da Avenue identificado pelo nome; layout ainda não validado.',
      };
    }
    return {
      kind: 'UNSUPPORTED_FORMAT',
      sourceId: null,
      confidence: 'LOW',
      reason: 'PDF sem instituição reconhecida; não há parser genérico de PDF.',
    };
  }

  if (B3_FILE_HINTS.some((hint) => haystack.includes(hint))) {
    return {
      kind: 'DETECTED',
      sourceId: 'B3_INVESTOR_EXPORT',
      confidence: 'MEDIUM',
      reason: 'Planilha com indício de Área do Investidor B3; a aba é confirmada pelo detector de layout.',
    };
  }

  return {
    kind: 'UNSUPPORTED_FORMAT',
    sourceId: null,
    confidence: 'LOW',
    reason: 'Planilha sem assinatura de origem reconhecida.',
  };
}

// ---------------------------------------------------------------------------
// Preview contract
// ---------------------------------------------------------------------------

export const IMPORT_PREVIEW_WARNINGS = [
  'UNKNOWN_ASSET',
  'UNKNOWN_ACCOUNT',
  'UNKNOWN_INSTITUTION',
  'UNKNOWN_EXCHANGE',
  'UNKNOWN_SECURITY',
  'UNSUPPORTED_EVENT',
  'MISSING_CURRENCY',
  'MISSING_COST',
  'FOREIGN_TAX_UNSUPPORTED',
  'POSSIBLE_DUPLICATE',
  'CONFLICTING_SOURCE',
] as const;
export type ImportPreviewWarning = (typeof IMPORT_PREVIEW_WARNINGS)[number];

export const IMPORT_PREVIEW_ROW_STATUSES = [
  'READY',
  'NEEDS_REVIEW',
  'DUPLICATE',
  'UNSUPPORTED',
  'INVALID',
] as const;
export type ImportPreviewRowStatus = (typeof IMPORT_PREVIEW_ROW_STATUSES)[number];

export interface ImportPreviewRow {
  readonly rowNumber: number;
  /** Civil date from the document (`YYYY-MM-DD`); never a timestamp. */
  readonly date: string;
  readonly sourceId: string;
  readonly institutionCode: CanonicalInstitutionCode | null;
  readonly accountId: string | null;
  /** Canonical asset reference when resolved; otherwise the raw symbol. */
  readonly assetKey: string | null;
  readonly assetTicker: string | null;
  readonly eventType: string;
  /** Exact decimal strings; null when the source does not carry the field. */
  readonly quantity: string | null;
  readonly unitPrice: string | null;
  readonly amount: string | null;
  readonly currency: string;
  readonly status: ImportPreviewRowStatus;
  readonly warnings: readonly ImportPreviewWarning[];
}

export interface ImportPreviewSummary {
  readonly rowsDetected: number;
  readonly rowsValid: number;
  readonly rowsIgnored: number;
  readonly duplicates: number;
  readonly conflicts: number;
  readonly warnings: Readonly<Record<ImportPreviewWarning, number>>;
}

function countWarnings(rows: readonly ImportPreviewRow[]): Record<ImportPreviewWarning, number> {
  const counts = Object.fromEntries(
    IMPORT_PREVIEW_WARNINGS.map((warning) => [warning, 0]),
  ) as Record<ImportPreviewWarning, number>;
  for (const row of rows) {
    for (const warning of row.warnings) counts[warning] += 1;
  }
  return counts;
}

export function buildImportPreviewSummary(
  rows: readonly ImportPreviewRow[],
): ImportPreviewSummary {
  return {
    rowsDetected: rows.length,
    rowsValid: rows.filter((row) => row.status === 'READY').length,
    rowsIgnored: rows.filter(
      (row) => row.status === 'UNSUPPORTED' || row.status === 'INVALID',
    ).length,
    duplicates: rows.filter((row) => row.status === 'DUPLICATE').length,
    conflicts: rows.filter((row) => row.warnings.includes('CONFLICTING_SOURCE')).length,
    warnings: countWarnings(rows),
  };
}

// ---------------------------------------------------------------------------
// Cross-source provenance & duplicate detection (never merges)
// ---------------------------------------------------------------------------

/**
 * Economic identity of one fact, independent of which document reported it.
 * Every component is canonicalized (decimal strings, civil date, upper-case
 * codes) so that `38.50` and `38.5` match. The source is deliberately NOT part
 * of the key: the same trade reported by two documents must collide.
 */
export function crossSourceMatchKey(input: {
  institutionCode: CanonicalInstitutionCode | null;
  accountId: string | null;
  assetKey: string | null;
  eventType: string;
  date: string;
  quantity: string | null;
  unitPrice: string | null;
  amount: string | null;
  currency: string;
}): string {
  return [
    input.institutionCode ?? 'UNKNOWN_INSTITUTION',
    input.accountId ?? 'UNSPECIFIED_ACCOUNT',
    input.assetKey ?? 'UNKNOWN_ASSET',
    input.eventType.trim().toUpperCase(),
    input.date,
    normalizeDecimalValue(input.quantity),
    normalizeDecimalValue(input.unitPrice),
    normalizeDecimalValue(input.amount),
    input.currency.trim().toUpperCase(),
  ].join('|');
}

/** Price/amount-insensitive key for near-duplicate detection (corrected values). */
export function probableCrossSourceMatchKey(input: {
  institutionCode: CanonicalInstitutionCode | null;
  accountId: string | null;
  assetKey: string | null;
  eventType: string;
  date: string;
  quantity: string | null;
  currency: string;
}): string {
  return [
    input.institutionCode ?? 'UNKNOWN_INSTITUTION',
    input.accountId ?? 'UNSPECIFIED_ACCOUNT',
    input.assetKey ?? 'UNKNOWN_ASSET',
    input.eventType.trim().toUpperCase(),
    input.date,
    normalizeDecimalValue(input.quantity),
    input.currency.trim().toUpperCase(),
  ].join('|');
}

export interface CrossSourceRow {
  readonly rowNumber: number;
  readonly sourceId: string;
  readonly institutionCode: CanonicalInstitutionCode | null;
  readonly accountId: string | null;
  readonly assetKey: string | null;
  readonly eventType: string;
  readonly date: string;
  readonly quantity: string | null;
  readonly unitPrice: string | null;
  readonly amount: string | null;
  readonly currency: string;
}

export interface CrossSourceDuplicateGroup {
  readonly matchKey: string;
  readonly classification: 'POSSIBLE_DUPLICATE' | 'CONFLICTING_SOURCE';
  readonly rowNumbers: readonly number[];
  readonly sourceIds: readonly string[];
  readonly note: string;
}

/**
 * Finds the same economic fact reported by different sources. It only REPORTS:
 * no merge, no dedupe decision, no ledger write. Confirm-time reconciliation
 * (future phase) remains the authority.
 */
export function findCrossSourceDuplicates(
  rows: readonly CrossSourceRow[],
): readonly CrossSourceDuplicateGroup[] {
  const groups = new Map<string, CrossSourceRow[]>();
  for (const row of rows) {
    const key = probableCrossSourceMatchKey(row);
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }

  const result: CrossSourceDuplicateGroup[] = [];
  for (const [matchKey, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sourceIds = [...new Set(group.map((row) => row.sourceId))].sort();
    if (sourceIds.length < 2) continue;

    const exactKeys = new Set(group.map((row) => crossSourceMatchKey(row)));
    const classification = exactKeys.size === 1 ? 'POSSIBLE_DUPLICATE' : 'CONFLICTING_SOURCE';
    result.push({
      matchKey,
      classification,
      rowNumbers: group.map((row) => row.rowNumber).sort((a, b) => a - b),
      sourceIds,
      note:
        classification === 'POSSIBLE_DUPLICATE'
          ? 'Mesmo fato econômico reportado por fontes distintas; não mesclar automaticamente.'
          : 'Mesmo fato econômico com valores divergentes entre fontes; exige revisão humana.',
    });
  }
  return result;
}

/** Stable SHA-256 of the economic key (provenance/dedupe audit). */
export function crossSourceFingerprint(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

// ---------------------------------------------------------------------------
// Foreign tax isolation (§50/§51)
// ---------------------------------------------------------------------------

export const FOREIGN_TAX_STATUS = 'FOREIGN_TAX_UNSUPPORTED' as const;

/**
 * Brazilian tax classification (BRAZILIAN_EQUITY / FII / 6015) may only be
 * attempted for Brazilian custody. Foreign sources or institutions are excluded
 * up front; the parser/classification phase must fail closed for them
 * (APP-23A §50/§51). This predicate never classifies — it only gates.
 */
export function isBrazilianTaxClassificationEligible(input: {
  sourceId: string;
  custodyInstitutionCode: CanonicalInstitutionCode | null;
}): boolean {
  return !isForeignSource(input.sourceId) && !isForeignInstitution(input.custodyInstitutionCode);
}
