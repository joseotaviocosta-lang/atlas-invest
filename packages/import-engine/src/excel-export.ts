/**
 * Canonical Data Contracts and Pure Excel (.xlsx) Generation Engine for Portfolio Exports (Phase 0.2.0 - APP-19B).
 *
 * Strict Architectural Rules:
 * 1. ONE_SOURCE_OF_TRUTH: Zero parallel calculation of financial numbers. All positions,
 *    quantities, average costs, market values and percentages MUST come pre-computed from
 *    canonical portfolio valuation/replay read models.
 * 2. DECIMAL_SAFETY: Quantities, unit costs, values and percentages are represented as canonical
 *    decimal strings. When placed into Excel cells, safe numeric conversions are applied only with
 *    explicit cell formats (Currency, Percent, Quantity).
 * 3. ZERO_FORMULA_INJECTION: Text fields (e.g. ticker, asset name, asset class) starting with
 *    formula triggers ('=', '+', '-', '@', '\t', '\r') are sanitized to prevent DDE/Formula execution.
 * 4. PURE_CORE: Zero I/O, zero network, zero filesystem access inside this engine. Returns an in-memory
 *    Uint8Array/Buffer suitable for streaming or saving.
 * 5. ZERO_SECRETS: Prohibits passwords, tokens, session IDs, internal DB primary keys, or user emails.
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

export interface PortfolioExportMetadata {
  readonly portfolioName?: string | null;
  readonly baseCurrency?: string | null;
  readonly asOfDate?: string | null;
  readonly generatedAt?: string | null;
}

export interface PortfolioExcelExportPayload {
  readonly metadata?: PortfolioExportMetadata;
  readonly positions: readonly PortfolioPositionExportRow[];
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
 * Builds an ExcelJS Workbook from canonical portfolio export rows.
 * Implements styling, auto-filter, column widths, and proper Excel cell formatting.
 */
export async function buildPortfolioExcelWorkbook(payload: PortfolioExcelExportPayload): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Project Atlas';
  workbook.lastModifiedBy = 'Project Atlas';
  workbook.created = new Date();
  workbook.modified = new Date();

  const sheet = workbook.addWorksheet('Posições', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 0 }],
  });

  const currency = (payload.metadata?.baseCurrency || 'BRL').toUpperCase();
  const portfolioName = payload.metadata?.portfolioName || 'Carteira Principal';
  const asOfDate = payload.metadata?.asOfDate || new Date().toISOString().slice(0, 10);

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

  // Define column dimensions and alignments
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

  // Number Formats
  const currencyFormat = `[$R$-416] #,##0.00;([$R$-416] #,##0.00);"-"`;
  const unitPriceFormat = `[$R$-416] #,##0.0000;([$R$-416] #,##0.0000);"-"`;
  const quantityFormat = `#,##0.########;(#,##0.########);"-"`;
  const percentFormat = `0.00%;(0.00%);"-"`;

  // Populate data rows
  let rowIndex = 5;
  for (const pos of payload.positions) {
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
    
    // Percentages: if string is "12.34" representing 12.34%, in Excel percent formatting 12.34% is 0.1234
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

    // Alignment and cell formatting by column
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'left' };
    row.getCell(3).alignment = { horizontal: 'center' };

    // Quantidade
    const cellQty = row.getCell(4);
    cellQty.alignment = { horizontal: 'right' };
    if (numQty !== null) cellQty.numFmt = quantityFormat;

    // Custo Médio
    const cellAvgCost = row.getCell(5);
    cellAvgCost.alignment = { horizontal: 'right' };
    if (numAvgCost !== null) cellAvgCost.numFmt = unitPriceFormat;

    // Valor Investido
    const cellInvested = row.getCell(6);
    cellInvested.alignment = { horizontal: 'right' };
    if (numInvested !== null) cellInvested.numFmt = currencyFormat;

    // Cotação Atual
    const cellPrice = row.getCell(7);
    cellPrice.alignment = { horizontal: 'right' };
    if (numPrice !== null) cellPrice.numFmt = unitPriceFormat;

    // Valor Atual
    const cellValue = row.getCell(8);
    cellValue.alignment = { horizontal: 'right' };
    if (numValue !== null) cellValue.numFmt = currencyFormat;

    // Resultado R$
    const cellResult = row.getCell(9);
    cellResult.alignment = { horizontal: 'right' };
    if (numResult !== null) {
      cellResult.numFmt = currencyFormat;
      if (numResult > 0) {
        cellResult.font = { name: 'Calibri', size: 10, color: { argb: 'FF16A34A' } }; // Positive green
      } else if (numResult < 0) {
        cellResult.font = { name: 'Calibri', size: 10, color: { argb: 'FFDC2626' } }; // Negative red
      }
    }

    // Resultado %
    const cellResultPct = row.getCell(10);
    cellResultPct.alignment = { horizontal: 'right' };
    if (numResultPct !== null) {
      cellResultPct.numFmt = percentFormat;
      if (numResultPct > 0) {
        cellResultPct.font = { name: 'Calibri', size: 10, color: { argb: 'FF16A34A' } };
      } else if (numResultPct < 0) {
        cellResultPct.font = { name: 'Calibri', size: 10, color: { argb: 'FFDC2626' } };
      }
    }

    // Peso %
    const cellWeight = row.getCell(11);
    cellWeight.alignment = { horizontal: 'right' };
    if (numWeight !== null) cellWeight.numFmt = percentFormat;

    rowIndex += 1;
  }

  // If there are positions, enable auto-filter across row 4
  if (payload.positions.length > 0) {
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: rowIndex - 1, column: 11 },
    };
  }

  return workbook;
}

/**
 * Pure export service: builds workbook and renders to Uint8Array buffer.
 */
export async function exportPortfolioPositionsToExcelBuffer(payload: PortfolioExcelExportPayload): Promise<Uint8Array> {
  const workbook = await buildPortfolioExcelWorkbook(payload);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
