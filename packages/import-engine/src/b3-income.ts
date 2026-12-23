import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { LocalDate, Money, Quantity } from '@atlas/domain';
import { buildIncomeEventIdentityKey, type IncomeEventType } from '@atlas/income-engine';

export const B3_INCOME_PARSER_VERSION = 'B3_INCOME_IMPORTER_V1';

export const EXPLICIT_INCOME_TICKER_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  PMLL11: 'MALL11',
  MBRF3: 'MRFG3',
});

export interface ParsedB3MovementIncomeRow {
  readonly rowNumber: number;
  readonly direction: 'CREDITO' | 'DEBITO';
  readonly paymentDate: string; // YYYY-MM-DD
  readonly rawMovementType: string;
  readonly incomeType: IncomeEventType;
  readonly ticker: string;
  readonly product: string;
  readonly institution: string;
  readonly sourceQuantity: string | null;
  readonly sourceUnitPrice: string | null;
  readonly operationValue: string; // exact decimal string from B3 Valor da Operação
}

export interface ParsedB3ReceivableRow {
  readonly rowNumber: number;
  readonly ticker: string;
  readonly product: string;
  readonly shareClass: string;
  readonly rawEventType: string;
  readonly incomeType: IncomeEventType | null;
  readonly isReimbursement: boolean;
  readonly paymentDate: string | null; // YYYY-MM-DD or null ('-')
  readonly institution: string;
  readonly accountNumber: string;
  readonly sourceQuantity: string | null;
  readonly sourceUnitPrice: string | null;
  readonly netValue: string;
}

export interface ParsedB3MovementResult {
  readonly fileName: string;
  readonly fileSha256: string;
  readonly parserVersion: string;
  readonly totalRowsScanned: number;
  readonly incomeRows: readonly ParsedB3MovementIncomeRow[];
  readonly skippedCounts: Readonly<Record<string, number>>;
  readonly dateSpan: { readonly earliest: string | null; readonly latest: string | null };
}

export interface ParsedB3ReceivableResult {
  readonly fileName: string;
  readonly fileSha256: string;
  readonly parserVersion: string;
  readonly totalRowsScanned: number;
  readonly rows: readonly ParsedB3ReceivableRow[];
  readonly declaredTotalNet: string | null;
  readonly computedTotalNet: string;
}

export interface XpProvisionedSourceEntry {
  readonly index: number;
  readonly ticker: string;
  readonly rawIndexador: string;
  readonly incomeType: IncomeEventType;
  readonly paymentDate: string | null; // null for 'Indefinido'
  readonly quantityProvisioned: string;
  readonly amount: string;
}

export interface NormalizedIncomeImportCandidate {
  readonly identityKey: string;
  readonly sourceType: 'B3_FILE' | 'XP_FILE';
  readonly sourceName: string;
  readonly sourceReference: string;
  readonly externalId: string;
  readonly fileSha256: string;
  readonly rowNumber: number;
  readonly ticker: string;
  readonly resolvedTicker: string;
  readonly assetId: string | null;
  readonly accountId: string;
  readonly portfolioId: string;
  readonly incomeType: IncomeEventType;
  readonly status: 'PAID' | 'PAYABLE' | 'ENTITLED';
  readonly currency: 'BRL';
  readonly paymentDate: string | null;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly observedAt: string;
  readonly institution: string;
  readonly rawEventLabel: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly resolutionStatus: 'ACCEPTED' | 'UNRESOLVED_ASSET' | 'DUPLICATE_IN_BATCH';
}

function normLabel(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cellText(cell: ExcelJS.Cell | undefined): string {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  const val = cell.value;
  if (typeof val === 'object') {
    if (val instanceof Date) {
      const y = val.getUTCFullYear();
      const m = String(val.getUTCMonth() + 1).padStart(2, '0');
      const d = String(val.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((c) => c.text).join('').trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return String(val).trim();
}

function parseBrDateOrNull(raw: string): string | null {
  const s = raw.trim();
  if (!s || s === '-' || normLabel(s) === 'INDEFINIDO') return null;
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : s;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  try {
    LocalDate.from(iso);
    return iso;
  } catch {
    return null;
  }
}

function parseDecOrNull(raw: string): string | null {
  const s = raw.trim();
  if (!s || s === '-') return null;
  let normalized = s;
  if (s.includes(',')) {
    normalized = s.replace(/\./g, '').replace(',', '.');
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  try {
    return Quantity.from(normalized).value;
  } catch {
    return null;
  }
}

function extractTicker(product: string): string {
  return (product.split(' ')[0] ?? '').split('-')[0]!.trim().toUpperCase();
}

export function mapRawIncomeLabelToType(raw: string): {
  incomeType: IncomeEventType | null;
  isReimbursement: boolean;
} {
  const up = normLabel(raw);
  const isReimbursement = up.startsWith('REEMBOLSO');
  const core = isReimbursement ? up.replace(/^REEMBOLSO\s*-\s*/, '').trim() : up;

  if (core === 'DIVIDENDO' || core === 'DIVI') {
    return { incomeType: 'DIVIDEND', isReimbursement };
  }
  if (core === 'JUROS SOBRE CAPITAL PROPRIO' || core === 'JURO' || core === 'JCP') {
    return { incomeType: 'JCP', isReimbursement };
  }
  if (core === 'RENDIMENTO') {
    return { incomeType: 'FII_INCOME', isReimbursement };
  }
  return { incomeType: null, isReimbursement };
}

/**
 * Pure parser for B3 Movimentação XLSX extracting ONLY canonical received income rows
 * (`Credito` + `Dividendo` / `Juros Sobre Capital Próprio` / `Rendimento`).
 * Skips `- Transferido` custody-lending shadows and non-income movements explicitly.
 */
export async function parseB3MovementIncomeWorkbook(
  buffer: Buffer,
  fileName: string,
): Promise<ParsedB3MovementResult> {
  const fileSha256 = createHash('sha256').update(buffer).digest('hex');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error(`Workbook '${fileName}' has no worksheets.`);
  }

  const incomeRows: ParsedB3MovementIncomeRow[] = [];
  const skippedCounts: Record<string, number> = {};
  let totalRowsScanned = 0;

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const dirRaw = cellText(row.getCell(1));
    const dateRaw = cellText(row.getCell(2));
    const movRaw = cellText(row.getCell(3));
    const prodRaw = cellText(row.getCell(4));
    const instRaw = cellText(row.getCell(5));
    const qtyRaw = cellText(row.getCell(6));
    const unitRaw = cellText(row.getCell(7));
    const valRaw = cellText(row.getCell(8));

    if (!dirRaw && !dateRaw && !movRaw && !prodRaw) continue;
    totalRowsScanned++;

    const dirNorm = normLabel(dirRaw);
    const direction: 'CREDITO' | 'DEBITO' = dirNorm.startsWith('DEB') ? 'DEBITO' : 'CREDITO';
    const movNorm = normLabel(movRaw);

    if (movNorm.includes('TRANSFERIDO')) {
      skippedCounts['SKIPPED_TRANSFERIDO_LENDING_SHADOW'] =
        (skippedCounts['SKIPPED_TRANSFERIDO_LENDING_SHADOW'] ?? 0) + 1;
      continue;
    }

    const mapped = mapRawIncomeLabelToType(movRaw);
    if (!mapped.incomeType || mapped.isReimbursement) {
      const bucket =
        movNorm === 'REEMBOLSO' ? 'SKIPPED_REEMBOLSO_LENDING' : 'SKIPPED_NON_INCOME_MOVEMENT';
      skippedCounts[bucket] = (skippedCounts[bucket] ?? 0) + 1;
      continue;
    }

    if (direction !== 'CREDITO') {
      skippedCounts['SKIPPED_DEBITO_INCOME'] = (skippedCounts['SKIPPED_DEBITO_INCOME'] ?? 0) + 1;
      continue;
    }

    const paymentDate = parseBrDateOrNull(dateRaw);
    const opValue = parseDecOrNull(valRaw);
    if (!paymentDate || !opValue || !Money.from(opValue, 'BRL').isPositive()) {
      skippedCounts['SKIPPED_INVALID_DATE_OR_AMOUNT'] =
        (skippedCounts['SKIPPED_INVALID_DATE_OR_AMOUNT'] ?? 0) + 1;
      continue;
    }

    incomeRows.push(
      Object.freeze({
        rowNumber: r,
        direction,
        paymentDate,
        rawMovementType: movRaw,
        incomeType: mapped.incomeType,
        ticker: extractTicker(prodRaw),
        product: prodRaw,
        institution: instRaw,
        sourceQuantity: parseDecOrNull(qtyRaw),
        sourceUnitPrice: parseDecOrNull(unitRaw),
        operationValue: opValue,
      }),
    );
  }

  const dates = incomeRows.map((x) => x.paymentDate).sort();
  return Object.freeze({
    fileName,
    fileSha256,
    parserVersion: B3_INCOME_PARSER_VERSION,
    totalRowsScanned,
    incomeRows: Object.freeze(incomeRows),
    skippedCounts: Object.freeze(skippedCounts),
    dateSpan: Object.freeze({
      earliest: dates[0] ?? null,
      latest: dates[dates.length - 1] ?? null,
    }),
  });
}

/**
 * Pure parser for B3 `Proventos a Receber` (`eventos-*.xlsx`).
 * Preserves `paymentDate = null` when B3 reports `'-'` (never fabricates a date).
 */
export async function parseB3ProventosAReceberWorkbook(
  buffer: Buffer,
  fileName: string,
): Promise<ParsedB3ReceivableResult> {
  const fileSha256 = createHash('sha256').update(buffer).digest('hex');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error(`Workbook '${fileName}' has no worksheets.`);
  }

  const rows: ParsedB3ReceivableRow[] = [];
  let declaredTotalNet: string | null = null;
  let computedTotal = Money.zero('BRL');
  let totalRowsScanned = 0;

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const prodRaw = cellText(row.getCell(1));
    const shareClass = cellText(row.getCell(2));
    const evtTypeRaw = cellText(row.getCell(3));
    const payDateRaw = cellText(row.getCell(4));
    const instRaw = cellText(row.getCell(5));
    const accRaw = cellText(row.getCell(6));
    const qtyRaw = cellText(row.getCell(7));
    const unitRaw = cellText(row.getCell(8));
    const netRaw = cellText(row.getCell(9));

    if (!prodRaw && normLabel(unitRaw).includes('TOTAL')) {
      declaredTotalNet = parseDecOrNull(netRaw);
      continue;
    }
    if (!prodRaw && !evtTypeRaw) continue;
    totalRowsScanned++;

    const netVal = parseDecOrNull(netRaw);
    if (!netVal) continue;
    computedTotal = computedTotal.add(Money.from(netVal, 'BRL'));

    const mapped = mapRawIncomeLabelToType(evtTypeRaw);
    rows.push(
      Object.freeze({
        rowNumber: r,
        ticker: extractTicker(prodRaw),
        product: prodRaw,
        shareClass,
        rawEventType: evtTypeRaw,
        incomeType: mapped.incomeType,
        isReimbursement: mapped.isReimbursement,
        paymentDate: parseBrDateOrNull(payDateRaw),
        institution: instRaw,
        accountNumber: accRaw,
        sourceQuantity: parseDecOrNull(qtyRaw),
        sourceUnitPrice: parseDecOrNull(unitRaw),
        netValue: netVal,
      }),
    );
  }

  return Object.freeze({
    fileName,
    fileSha256,
    parserVersion: B3_INCOME_PARSER_VERSION,
    totalRowsScanned,
    rows: Object.freeze(rows),
    declaredTotalNet,
    computedTotalNet: computedTotal.amount,
  });
}

/**
 * Normalizes parsed B3 Movimentação received income rows into canonical append-only
 * revision candidates with deterministic `identityKey` and explicit asset resolution.
 */
export function normalizeB3MovementIncomeCandidates(input: {
  readonly parsed: ParsedB3MovementResult;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
  readonly observedAt: string;
}): readonly NormalizedIncomeImportCandidate[] {
  const trancheCounter = new Map<string, number>();
  const seenKeys = new Set<string>();
  const candidates: NormalizedIncomeImportCandidate[] = [];

  // Sort deterministically by (paymentDate, ticker, incomeType, operationValue, rowNumber)
  const ordered = [...input.parsed.incomeRows].sort((a, b) => {
    if (a.paymentDate !== b.paymentDate) return a.paymentDate.localeCompare(b.paymentDate);
    if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker);
    if (a.incomeType !== b.incomeType) return a.incomeType.localeCompare(b.incomeType);
    if (a.operationValue !== b.operationValue) return a.operationValue.localeCompare(b.operationValue);
    return a.rowNumber - b.rowNumber;
  });

  for (const row of ordered) {
    const resolvedTicker = EXPLICIT_INCOME_TICKER_ALIASES[row.ticker] ?? row.ticker;
    const assetId = input.assetIdByTicker.get(resolvedTicker) ?? null;

    // Tranche index disambiguates legitimate multiple payouts of same asset/type/date/amount
    const trancheBase = `${resolvedTicker}|${row.incomeType}|${row.paymentDate}|${row.operationValue}`;
    const trancheSeq = (trancheCounter.get(trancheBase) ?? 0) + 1;
    trancheCounter.set(trancheBase, trancheSeq);

    const sourceRef = `B3MOV:${row.paymentDate}:${resolvedTicker}:${row.incomeType}:${row.operationValue}:T${trancheSeq}`;
    const identityKey = buildIncomeEventIdentityKey({
      portfolioId: input.portfolioId,
      accountId: input.accountId,
      assetId: assetId ?? `UNRESOLVED:${resolvedTicker}`,
      incomeType: row.incomeType,
      entitlementDate: row.paymentDate,
      sourceIdentity: sourceRef,
    });

    const isDup = seenKeys.has(identityKey);
    seenKeys.add(identityKey);

    candidates.push(
      Object.freeze({
        identityKey,
        sourceType: 'B3_FILE',
        sourceName: `B3 Movimentação (${input.parsed.fileName})`,
        sourceReference: sourceRef,
        externalId: `${sourceRef}|R${row.rowNumber}`,
        fileSha256: input.parsed.fileSha256,
        rowNumber: row.rowNumber,
        ticker: row.ticker,
        resolvedTicker,
        assetId,
        accountId: input.accountId,
        portfolioId: input.portfolioId,
        incomeType: row.incomeType,
        status: 'PAID',
        currency: 'BRL',
        paymentDate: row.paymentDate,
        eligibleQuantity: row.sourceQuantity,
        amountPerUnit: row.sourceUnitPrice,
        // B3 Movimentação reports exact credited value (net for JCP); never infer IRRF
        grossAmount: row.operationValue,
        withholdingTax: null,
        netAmount: row.operationValue,
        observedAt: input.observedAt,
        institution: row.institution,
        rawEventLabel: row.rawMovementType,
        metadata: Object.freeze({
          parserVersion: input.parsed.parserVersion,
          fileName: input.parsed.fileName,
          fileSha256: input.parsed.fileSha256,
          rowNumber: row.rowNumber,
          rawMovementType: row.rawMovementType,
          sourceQuantity: row.sourceQuantity,
          sourceUnitPrice: row.sourceUnitPrice,
          b3ValueSemantics:
            row.incomeType === 'JCP'
              ? 'NET_CREDITED_BY_B3_WITHHOLDING_NOT_SEPARATED'
              : 'EXACT_CREDITED_BY_B3',
          tickerAliasApplied: row.ticker !== resolvedTicker ? `${row.ticker}->${resolvedTicker}` : null,
        }),
        resolutionStatus: !assetId
          ? 'UNRESOLVED_ASSET'
          : isDup
            ? 'DUPLICATE_IN_BATCH'
            : 'ACCEPTED',
      }),
    );
  }

  return Object.freeze(candidates);
}

/**
 * Normalizes XP Official PDF provisioned proventos entries (`historico_30_11_2026.pdf`)
 * into canonical append-only revision candidates (`PAYABLE` when dated, `ENTITLED` with
 * `paymentDate = null` when `Indefinido`).
 */
export function normalizeXpProvisionedIncomeCandidates(input: {
  readonly entries: readonly XpProvisionedSourceEntry[];
  readonly documentName: string;
  readonly documentSha256: string;
  readonly referenceDate: string; // '2026-11-30'
  readonly observedAt: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
}): readonly NormalizedIncomeImportCandidate[] {
  const trancheCounter = new Map<string, number>();
  const candidates: NormalizedIncomeImportCandidate[] = [];

  for (const entry of input.entries) {
    const resolvedTicker = EXPLICIT_INCOME_TICKER_ALIASES[entry.ticker] ?? entry.ticker;
    const assetId = input.assetIdByTicker.get(resolvedTicker) ?? null;
    const payKey = entry.paymentDate ?? 'UNKNOWN_DATE';
    const trancheBase = `${resolvedTicker}|${entry.incomeType}|${payKey}|${entry.quantityProvisioned}|${entry.amount}`;
    const trancheSeq = (trancheCounter.get(trancheBase) ?? 0) + 1;
    trancheCounter.set(trancheBase, trancheSeq);

    const sourceRef = `XP_PROV:${input.referenceDate}:${resolvedTicker}:${entry.incomeType}:${payKey}:${entry.amount}:T${trancheSeq}`;
    const identityKey = buildIncomeEventIdentityKey({
      portfolioId: input.portfolioId,
      accountId: input.accountId,
      assetId: assetId ?? `UNRESOLVED:${resolvedTicker}`,
      incomeType: entry.incomeType,
      entitlementDate: input.referenceDate,
      sourceIdentity: sourceRef,
    });

    const amountPerUnit = Quantity.from(entry.quantityProvisioned).isPositive()
      ? Quantity.from(entry.amount).divide(Quantity.from(entry.quantityProvisioned)).value
      : null;

    candidates.push(
      Object.freeze({
        identityKey,
        sourceType: 'XP_FILE',
        sourceName: `XP Posição Consolidada (${input.documentName})`,
        sourceReference: sourceRef,
        externalId: `${sourceRef}|IDX${entry.index}`,
        fileSha256: input.documentSha256,
        rowNumber: entry.index,
        ticker: entry.ticker,
        resolvedTicker,
        assetId,
        accountId: input.accountId,
        portfolioId: input.portfolioId,
        incomeType: entry.incomeType,
        status: entry.paymentDate ? 'PAYABLE' : 'ENTITLED',
        currency: 'BRL',
        paymentDate: entry.paymentDate,
        eligibleQuantity: entry.quantityProvisioned,
        amountPerUnit,
        grossAmount: entry.amount,
        withholdingTax: null, // XP PDF reports provisioned value without separate IRRF column; never infer
        netAmount: entry.amount,
        observedAt: input.observedAt,
        institution: 'XP INVESTIMENTOS CCTVM S/A.',
        rawEventLabel: entry.rawIndexador,
        metadata: Object.freeze({
          parserVersion: B3_INCOME_PARSER_VERSION,
          documentName: input.documentName,
          documentSha256: input.documentSha256,
          referenceDate: input.referenceDate,
          xpRowIndex: entry.index,
          rawIndexador: entry.rawIndexador,
          paymentDateUnknown: entry.paymentDate === null,
        }),
        resolutionStatus: assetId ? 'ACCEPTED' : 'UNRESOLVED_ASSET',
      }),
    );
  }

  return Object.freeze(candidates);
}
