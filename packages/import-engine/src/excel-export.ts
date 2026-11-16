/**
 * Canonical Data Contracts and Pure Excel (.xlsx) Generation Engine for Portfolio Exports (Phase 0.3.0 - APP-20C).
 *
 * Strict Architectural Rules:
 * 1. ONE_SOURCE_OF_TRUTH: Zero parallel calculation of financial numbers. All positions,
 *    quantities, average costs, market values, proventos (dividends, JCP, FII income) and
 *    ledger transactions MUST come pre-computed from canonical portfolio/ledger read models.
 * 2. DECIMAL_SAFETY: Quantities, unit costs, values and percentages are represented as canonical
 *    decimal strings. When placed into Excel cells, safe numeric conversions are applied only with
 *    explicit cell formats (Currency, Percent, Quantity).
 * 3. ZERO_FORMULA_INJECTION: Text fields (e.g. ticker, asset name, asset class, operation, institution)
 *    starting with formula triggers ('=', '+', '-', '@', '\t', '\r') are sanitized with a leading single quote.
 * 4. PURE_CORE: Zero I/O, zero network, zero filesystem access inside this engine. Returns an in-memory
 *    Uint8Array/Buffer suitable for streaming or saving.
 * 5. ZERO_SECRETS: Prohibits passwords, tokens, session IDs, internal DB primary keys, or user emails.
 * 6. MULTI_SHEET_STRUCTURE:
 *    - Sheet 1: "Posições" (100% backward compatible with 0.2.0)
 *    - Sheet 2: "Proventos" (Dividends, JCP, FII Income)
 *    - Sheet 3: "Movimentações" (Canonical ledger transaction history)
 */

import ExcelJS from 'exceljs';

export interface PortfolioPositionExportRow {
  readonly ticker: string;
  readonly assetName: string | null;
  readonly assetClass: string | null;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly investedAmount: string | null;
  readonly currentPrice: string | null;
  readonly currentValue: string | null;
  readonly unrealizedResult: string | null;
  readonly unrealizedResultPercent: string | null;
  readonly portfolioWeight: string | null;
}

export type IncomeExportType = 'DIVIDEND' | 'JCP' | 'FII_INCOME';

export interface PortfolioIncomeExportRow {
  readonly date: string; // YYYY-MM-DD
  readonly ticker: string;
  readonly incomeType: IncomeExportType | string;
  readonly grossAmount: string;
  readonly withholdingTax?: string | null;
  readonly netAmount?: string | null;
  readonly institution?: string | null;
}

export interface PortfolioTransactionExportRow {
  readonly tradeDate: string; // YYYY-MM-DD
  readonly ticker: string;
  readonly operation: string; // BUY, SELL, SPLIT, REVERSE_SPLIT, BONUS, AMORTIZATION, etc.
  readonly quantity: string;
  readonly unitPrice?: string | null;
  readonly totalAmount?: string | null;
  readonly fees?: string | null;
  readonly institution?: string | null;
  /** Internal stable sort tiebreakers — not emitted to Excel cells */
  readonly createdAt?: string | null;
  readonly sortKey?: string | null;
}

export interface PortfolioExportMetadata {
  readonly portfolioName?: string | null;
  readonly baseCurrency?: string | null;
  readonly asOfDate?: string | null;
  readonly generatedAt?: string | null;
  readonly exportFormatVersion?: number;
}

export interface PortfolioExcelExportPayload {
  readonly metadata?: PortfolioExportMetadata;
  readonly positions: readonly PortfolioPositionExportRow[];
  readonly incomes?: readonly PortfolioIncomeExportRow[];
  readonly transactions?: readonly PortfolioTransactionExportRow[];
}

/**
 * Maps raw income type to Portuguese presentation label.
 */
export function formatIncomeTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Outros Proventos';
  switch (type.toUpperCase()) {
    case 'DIVIDEND':
      return 'Dividendos';
    case 'JCP':
      return 'Juros s/ Capital Próprio';
    case 'FII_INCOME':
      return 'Rendimento de FII';
    default:
      return type;
  }
}

/**
 * Maps raw transaction operation type to Portuguese presentation label.
 */
export function formatOperationTypeLabel(op: string | null | undefined): string {
  if (!op) return 'Operação';
  switch (op.toUpperCase()) {
    case 'BUY':
      return 'Compra';
    case 'SELL':
      return 'Venda';
    case 'SPLIT':
      return 'Desdobramento';
    case 'REVERSE_SPLIT':
      return 'Grupamento';
    case 'BONUS':
      return 'Bonificação';
    case 'AMORTIZATION':
      return 'Amortização';
    case 'TRANSFER_IN':
      return 'Transferência (Entrada)';
    case 'TRANSFER_OUT':
      return 'Transferência (Saída)';
    case 'DIVIDEND':
      return 'Dividendo';
    case 'JCP':
      return 'Juros s/ Capital Próprio';
    case 'FII_INCOME':
      return 'Rendimento FII';
    default:
      return op;
  }
}

/**
 * Formats a canonical YYYY-MM-DD date string to dd/mm/yyyy in a timezone-safe manner.
 * Never converts through new Date(iso) in a way that shifts days.
 */
export function formatIsoDateToBr(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return dateStr;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/**
 * Sanitizes text to prevent CSV/Excel Formula Injection (OWASP CSV Injection).
 * If a text starts with '=', '+', '-', '@', tab, or carriage return, prefixes with a single quote.
 */
export function sanitizeExcelText(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const rawStr = String(value);
  if (rawStr.length === 0) {
    return '';
  }
  const firstChar = rawStr.charAt(0);
  if (firstChar === '=' || firstChar === '+' || firstChar === '-' || firstChar === '@' || firstChar === '\t' || firstChar === '\r') {
    return `'${rawStr}`;
  }
  return rawStr.trim();
}

/**
 * Sanitizes a portfolio or file name for use in default filename generators.
 * Strips filesystem-reserved characters: \ / : * ? " < > |
 */
export function sanitizeExportFileName(name: string | null | undefined, fallback = 'Carteira'): string {
  if (!name || name.trim().length === 0) {
    return fallback;
  }
  const clean = name.replace(/[\\/:*?"<>|]/g, '').trim();
  return clean.length > 0 ? clean : fallback;
}

/**
 * Generates the canonical default filename for a portfolio export.
 * Pattern: Atlas_Posicoes_[PortfolioName]_[YYYY-MM-DD].xlsx
 */
export function buildExportFileName(portfolioName?: string | null, dateStr?: string | null): string {
  const safeName = sanitizeExportFileName(portfolioName, 'Carteira').replace(/\s+/g, '_');
  const safeDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  return `Atlas_Posicoes_${safeName}_${safeDate}.xlsx`;
}

/**
 * Safely parses a decimal string to a number for Excel presentation where acceptable.
 * If null, undefined, empty, or non-finite, returns null.
 */
function parseSafeDecimalNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === '—' || trimmed === '-') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Number Formats for ExcelJS (Consistent with PT-BR financial conventions)
 */
const CURRENCY_FMT = `[$R$-416] #,##0.00;([$R$-416] #,##0.00);"-"`;
const UNIT_PRICE_FMT = `[$R$-416] #,##0.0000;([$R$-416] #,##0.0000);"-"`;
const QUANTITY_FMT = `#,##0.########;(#,##0.########);"-"`;
const PERCENT_FMT = `0.00%;(0.00%);"-"`;

/**
 * Sorts incomes deterministically: date ASC, ticker ASC, incomeType ASC, grossAmount ASC.
 */
export function sortIncomesDeterministically(incomes: readonly PortfolioIncomeExportRow[]): PortfolioIncomeExportRow[] {
  return [...incomes].sort((a, b) => {
    const dComp = (a.date || '').localeCompare(b.date || '');
    if (dComp !== 0) return dComp;
    const tComp = (a.ticker || '').localeCompare(b.ticker || '');
    if (tComp !== 0) return tComp;
    const typeComp = (a.incomeType || '').localeCompare(b.incomeType || '');
    if (typeComp !== 0) return typeComp;
    return (a.grossAmount || '').localeCompare(b.grossAmount || '');
  });
}

/**
 * Sorts transactions deterministically: tradeDate ASC, createdAt ASC, sortKey/ticker ASC.
 */
export function sortTransactionsDeterministically(transactions: readonly PortfolioTransactionExportRow[]): PortfolioTransactionExportRow[] {
  return [...transactions].sort((a, b) => {
    const dComp = (a.tradeDate || '').localeCompare(b.tradeDate || '');
    if (dComp !== 0) return dComp;
    const cComp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (cComp !== 0) return cComp;
    const kComp = (a.sortKey || '').localeCompare(b.sortKey || '');
    if (kComp !== 0) return kComp;
    return (a.ticker || '').localeCompare(b.ticker || '');
  });
}

/**
 * Populates Sheet 1: "Posições" (100% backward compatible with 0.2.0)
 */
function buildPositionsWorksheet(
  workbook: ExcelJS.Workbook,
  positions: readonly PortfolioPositionExportRow[],
  portfolioName: string,
  asOfDate: string,
  currency: string,
): void {
  const sheet = workbook.addWorksheet('Posições', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 0 }],
  });

  // Row 1: Title Block
  const titleRow = sheet.getRow(1);
  titleRow.values = [`Atlas Invest — Posições Consolidadas (${sanitizeExcelText(portfolioName)})`];
  titleRow.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  sheet.mergeCells('A1:K1');

  // Row 2: Subtitle / Metadata Block
  const subtitleRow = sheet.getRow(2);
  subtitleRow.values = [`Data-base: ${asOfDate} | Moeda: ${currency} | Gerado em: ${new Date().toISOString().replace('T', ' ').slice(0, 19)}`];
  subtitleRow.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  sheet.mergeCells('A2:K2');

  // Row 3: Blank separator
  sheet.getRow(3).values = [];

  // Row 4: Table Headers
  const headerRow = sheet.getRow(4);
  headerRow.values = [
    'Ticker',
    'Ativo',
    'Classe',
    'Quantidade',
    `Custo Médio (${currency})`,
    `Valor Investido (${currency})`,
    `Cotação Atual (${currency})`,
    `Valor Atual (${currency})`,
    `Resultado (${currency})`,
    'Resultado %',
    'Peso %',
  ];

  headerRow.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' }, // Slate-900 Atlas header theme
  };
  headerRow.height = 24;

  // Define column dimensions
  sheet.columns = [
    { key: 'ticker', width: 14 },
    { key: 'assetName', width: 32 },
    { key: 'assetClass', width: 16 },
    { key: 'quantity', width: 16 },
    { key: 'averageCost', width: 18 },
    { key: 'investedAmount', width: 20 },
    { key: 'currentPrice', width: 18 },
    { key: 'currentValue', width: 20 },
    { key: 'unrealizedResult', width: 18 },
    { key: 'unrealizedResultPercent', width: 16 },
    { key: 'portfolioWeight', width: 14 },
  ];

  let rowIndex = 5;
  for (const pos of positions) {
    const row = sheet.getRow(rowIndex);

    const safeTicker = sanitizeExcelText(pos.ticker);
    const safeName = sanitizeExcelText(pos.assetName || pos.ticker);
    const safeClass = sanitizeExcelText(pos.assetClass || 'Outros');

    const numQty = parseSafeDecimalNumber(pos.quantity);
    const numAvgCost = parseSafeDecimalNumber(pos.averageCost);
    const numInvested = parseSafeDecimalNumber(pos.investedAmount);
    const numPrice = parseSafeDecimalNumber(pos.currentPrice);
    const numValue = parseSafeDecimalNumber(pos.currentValue);
    const numResult = parseSafeDecimalNumber(pos.unrealizedResult);

    const rawResultPct = parseSafeDecimalNumber(pos.unrealizedResultPercent);
    const numResultPct = rawResultPct !== null ? rawResultPct / 100 : null;

    const rawWeight = parseSafeDecimalNumber(pos.portfolioWeight);
    const numWeight = rawWeight !== null ? rawWeight / 100 : null;

    row.values = [
      safeTicker,
      safeName,
      safeClass,
      numQty !== null ? numQty : (pos.quantity || '—'),
      numAvgCost !== null ? numAvgCost : '—',
      numInvested !== null ? numInvested : '—',
      numPrice !== null ? numPrice : '—',
      numValue !== null ? numValue : '—',
      numResult !== null ? numResult : '—',
      numResultPct !== null ? numResultPct : '—',
      numWeight !== null ? numWeight : '—',
    ];

    row.font = { name: 'Calibri', size: 10 };
    row.alignment = { vertical: 'middle' };

    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'left' };
    row.getCell(3).alignment = { horizontal: 'center' };

    const cellQty = row.getCell(4);
    cellQty.alignment = { horizontal: 'right' };
    if (numQty !== null) cellQty.numFmt = QUANTITY_FMT;

    const cellAvgCost = row.getCell(5);
    cellAvgCost.alignment = { horizontal: 'right' };
    if (numAvgCost !== null) cellAvgCost.numFmt = UNIT_PRICE_FMT;

    const cellInvested = row.getCell(6);
    cellInvested.alignment = { horizontal: 'right' };
    if (numInvested !== null) cellInvested.numFmt = CURRENCY_FMT;

    const cellPrice = row.getCell(7);
    cellPrice.alignment = { horizontal: 'right' };
    if (numPrice !== null) cellPrice.numFmt = UNIT_PRICE_FMT;

    const cellValue = row.getCell(8);
    cellValue.alignment = { horizontal: 'right' };
    if (numValue !== null) cellValue.numFmt = CURRENCY_FMT;

    const cellResult = row.getCell(9);
    cellResult.alignment = { horizontal: 'right' };
    if (numResult !== null) {
      cellResult.numFmt = CURRENCY_FMT;
      if (numResult > 0) {
        cellResult.font = { name: 'Calibri', size: 10, color: { argb: 'FF16A34A' } };
      } else if (numResult < 0) {
        cellResult.font = { name: 'Calibri', size: 10, color: { argb: 'FFDC2626' } };
      }
    }

    const cellResultPct = row.getCell(10);
    cellResultPct.alignment = { horizontal: 'right' };
    if (numResultPct !== null) {
      cellResultPct.numFmt = PERCENT_FMT;
      if (numResultPct > 0) {
        cellResultPct.font = { name: 'Calibri', size: 10, color: { argb: 'FF16A34A' } };
      } else if (numResultPct < 0) {
        cellResultPct.font = { name: 'Calibri', size: 10, color: { argb: 'FFDC2626' } };
      }
    }

    const cellWeight = row.getCell(11);
    cellWeight.alignment = { horizontal: 'right' };
    if (numWeight !== null) cellWeight.numFmt = PERCENT_FMT;

    rowIndex += 1;
  }

  if (positions.length > 0) {
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: rowIndex - 1, column: 11 },
    };
  }
}

/**
 * Populates Sheet 2: "Proventos"
 */
function buildIncomesWorksheet(
  workbook: ExcelJS.Workbook,
  incomes: readonly PortfolioIncomeExportRow[],
  portfolioName: string,
  asOfDate: string,
  currency: string,
): void {
  const sheet = workbook.addWorksheet('Proventos', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 0 }],
  });

  // Row 1: Title Block
  const titleRow = sheet.getRow(1);
  titleRow.values = [`Atlas Invest — Proventos Recebidos (${sanitizeExcelText(portfolioName)})`];
  titleRow.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  sheet.mergeCells('A1:G1');

  // Row 2: Subtitle / Metadata Block
  const subtitleRow = sheet.getRow(2);
  subtitleRow.values = [`Data-base: ${asOfDate} | Moeda: ${currency} | Total de Lançamentos: ${incomes.length}`];
  subtitleRow.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  sheet.mergeCells('A2:G2');

  // Row 3: Blank separator
  sheet.getRow(3).values = [];

  // Row 4: Table Headers
  const headerRow = sheet.getRow(4);
  headerRow.values = [
    'Data',
    'Ticker',
    'Tipo de Provento',
    `Valor Bruto (${currency})`,
    `IR Retido (${currency})`,
    `Valor Líquido (${currency})`,
    'Instituição / Conta',
  ];

  headerRow.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.height = 24;

  sheet.columns = [
    { key: 'date', width: 14 },
    { key: 'ticker', width: 14 },
    { key: 'incomeType', width: 26 },
    { key: 'grossAmount', width: 20 },
    { key: 'withholdingTax', width: 18 },
    { key: 'netAmount', width: 20 },
    { key: 'institution', width: 28 },
  ];

  const sortedIncomes = sortIncomesDeterministically(incomes);
  let rowIndex = 5;

  for (const inc of sortedIncomes) {
    const row = sheet.getRow(rowIndex);

    const safeDate = formatIsoDateToBr(inc.date);
    const safeTicker = sanitizeExcelText(inc.ticker);
    const safeTypeLabel = sanitizeExcelText(formatIncomeTypeLabel(inc.incomeType));
    const safeInstitution = sanitizeExcelText(inc.institution || '—');

    const numGross = parseSafeDecimalNumber(inc.grossAmount);
    const numTax = parseSafeDecimalNumber(inc.withholdingTax);
    const numNet = parseSafeDecimalNumber(inc.netAmount);

    row.values = [
      safeDate,
      safeTicker,
      safeTypeLabel,
      numGross !== null ? numGross : (inc.grossAmount || '—'),
      numTax !== null ? numTax : (inc.withholdingTax !== undefined && inc.withholdingTax !== null ? inc.withholdingTax : '—'),
      numNet !== null ? numNet : (inc.netAmount !== undefined && inc.netAmount !== null ? inc.netAmount : '—'),
      safeInstitution,
    ];

    row.font = { name: 'Calibri', size: 10 };
    row.alignment = { vertical: 'middle' };

    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(3).alignment = { horizontal: 'left' };

    const cellGross = row.getCell(4);
    cellGross.alignment = { horizontal: 'right' };
    if (numGross !== null) cellGross.numFmt = CURRENCY_FMT;

    const cellTax = row.getCell(5);
    cellTax.alignment = { horizontal: 'right' };
    if (numTax !== null) cellTax.numFmt = CURRENCY_FMT;

    const cellNet = row.getCell(6);
    cellNet.alignment = { horizontal: 'right' };
    if (numNet !== null) cellNet.numFmt = CURRENCY_FMT;

    row.getCell(7).alignment = { horizontal: 'left' };

    rowIndex += 1;
  }

  if (incomes.length > 0) {
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: rowIndex - 1, column: 7 },
    };
  }
}

/**
 * Populates Sheet 3: "Movimentações"
 */
function buildTransactionsWorksheet(
  workbook: ExcelJS.Workbook,
  transactions: readonly PortfolioTransactionExportRow[],
  portfolioName: string,
  asOfDate: string,
  currency: string,
): void {
  const sheet = workbook.addWorksheet('Movimentações', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 0 }],
  });

  // Row 1: Title Block
  const titleRow = sheet.getRow(1);
  titleRow.values = [`Atlas Invest — Extrato de Movimentações (${sanitizeExcelText(portfolioName)})`];
  titleRow.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  sheet.mergeCells('A1:H1');

  // Row 2: Subtitle / Metadata Block
  const subtitleRow = sheet.getRow(2);
  subtitleRow.values = [`Data-base: ${asOfDate} | Moeda: ${currency} | Total de Movimentações: ${transactions.length}`];
  subtitleRow.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  sheet.mergeCells('A2:H2');

  // Row 3: Blank separator
  sheet.getRow(3).values = [];

  // Row 4: Table Headers
  const headerRow = sheet.getRow(4);
  headerRow.values = [
    'Data do Negócio',
    'Ticker',
    'Operação',
    'Quantidade',
    `Preço Unitário (${currency})`,
    `Valor Total (${currency})`,
    `Taxas / Custos (${currency})`,
    'Instituição / Corretora',
  ];

  headerRow.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.height = 24;

  sheet.columns = [
    { key: 'tradeDate', width: 16 },
    { key: 'ticker', width: 14 },
    { key: 'operation', width: 22 },
    { key: 'quantity', width: 16 },
    { key: 'unitPrice', width: 18 },
    { key: 'totalAmount', width: 20 },
    { key: 'fees', width: 18 },
    { key: 'institution', width: 28 },
  ];

  const sortedTransactions = sortTransactionsDeterministically(transactions);
  let rowIndex = 5;

  for (const tx of sortedTransactions) {
    const row = sheet.getRow(rowIndex);

    const safeDate = formatIsoDateToBr(tx.tradeDate);
    const safeTicker = sanitizeExcelText(tx.ticker);
    const safeOperation = sanitizeExcelText(formatOperationTypeLabel(tx.operation));
    const safeInstitution = sanitizeExcelText(tx.institution || '—');

    const numQty = parseSafeDecimalNumber(tx.quantity);
    const numPrice = parseSafeDecimalNumber(tx.unitPrice);
    const numTotal = parseSafeDecimalNumber(tx.totalAmount);
    const numFees = parseSafeDecimalNumber(tx.fees);

    row.values = [
      safeDate,
      safeTicker,
      safeOperation,
      numQty !== null ? numQty : (tx.quantity || '—'),
      numPrice !== null ? numPrice : (tx.unitPrice !== undefined && tx.unitPrice !== null ? tx.unitPrice : '—'),
      numTotal !== null ? numTotal : (tx.totalAmount !== undefined && tx.totalAmount !== null ? tx.totalAmount : '—'),
      numFees !== null ? numFees : (tx.fees !== undefined && tx.fees !== null ? tx.fees : '—'),
      safeInstitution,
    ];

    row.font = { name: 'Calibri', size: 10 };
    row.alignment = { vertical: 'middle' };

    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(3).alignment = { horizontal: 'center' };

    const cellQty = row.getCell(4);
    cellQty.alignment = { horizontal: 'right' };
    if (numQty !== null) cellQty.numFmt = QUANTITY_FMT;

    const cellPrice = row.getCell(5);
    cellPrice.alignment = { horizontal: 'right' };
    if (numPrice !== null) cellPrice.numFmt = UNIT_PRICE_FMT;

    const cellTotal = row.getCell(6);
    cellTotal.alignment = { horizontal: 'right' };
    if (numTotal !== null) cellTotal.numFmt = CURRENCY_FMT;

    const cellFees = row.getCell(7);
    cellFees.alignment = { horizontal: 'right' };
    if (numFees !== null) cellFees.numFmt = CURRENCY_FMT;

    row.getCell(8).alignment = { horizontal: 'left' };

    rowIndex += 1;
  }

  if (transactions.length > 0) {
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: rowIndex - 1, column: 8 },
    };
  }
}

/**
 * Builds a complete ExcelJS Workbook from canonical portfolio export rows.
 * Implements Sheet 1: "Posições", Sheet 2: "Proventos", Sheet 3: "Movimentações".
 */
export async function buildPortfolioExcelWorkbook(payload: PortfolioExcelExportPayload): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Project Atlas';
  workbook.lastModifiedBy = 'Project Atlas';
  workbook.created = new Date();
  workbook.modified = new Date();

  const currency = (payload.metadata?.baseCurrency || 'BRL').toUpperCase();
  const portfolioName = payload.metadata?.portfolioName || 'Carteira Principal';
  const asOfDate = payload.metadata?.asOfDate || new Date().toISOString().slice(0, 10);

  // 1. Sheet "Posições" (100% backward compatible)
  buildPositionsWorksheet(workbook, payload.positions || [], portfolioName, asOfDate, currency);

  // 2. Sheet "Proventos" (only created if incomes is provided, or in multi-sheet mode)
  if (payload.incomes !== undefined) {
    buildIncomesWorksheet(workbook, payload.incomes, portfolioName, asOfDate, currency);
  }

  // 3. Sheet "Movimentações" (only created if transactions is provided, or in multi-sheet mode)
  if (payload.transactions !== undefined) {
    buildTransactionsWorksheet(workbook, payload.transactions, portfolioName, asOfDate, currency);
  }

  return workbook;
}

/**
 * Pure export service: builds workbook and renders to Uint8Array buffer.
 * If incomes or transactions are omitted, generates only the positions sheet (100% backward compatible with 0.2.0).
 * If incomes or transactions are provided (even empty arrays []), generates the corresponding sheets.
 */
export async function exportPortfolioPositionsToExcelBuffer(payload: PortfolioExcelExportPayload): Promise<Uint8Array> {
  const workbook = await buildPortfolioExcelWorkbook(payload);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

/**
 * Explicit multi-sheet exporter that guarantees all 3 canonical sheets are present
 * (Posições, Proventos, Movimentações), defaulting empty arrays if omitted.
 */
export async function exportPortfolioMultiSheetToExcelBuffer(payload: PortfolioExcelExportPayload): Promise<Uint8Array> {
  const multiPayload: PortfolioExcelExportPayload = {
    ...payload,
    incomes: payload.incomes || [],
    transactions: payload.transactions || [],
  };
  const workbook = await buildPortfolioExcelWorkbook(multiPayload);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
