/**
 * APP-26E-HV01-R2 — Canonical income-history XLSX export builder.
 * Pure workbook generation (zero I/O): receives already-projected canonical
 * rows + server totals, returns an in-memory Buffer. No financial formulas
 * are computed here; every number arrives pre-aggregated from the income
 * engine. Text cells are formula-injection sanitized (OWASP) exactly like
 * the portfolio excel-export engine. Unknown values stay blank — never 0.
 */
import ExcelJS from 'exceljs';

export interface IncomeHistoryExportRow {
  readonly ticker: string;
  readonly incomeTypeLabel: string;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  /** Null = gross not discriminated by the source (never rendered as known). */
  readonly grossAmount: string | null;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly currency: string;
  readonly sourceLabel: string;
  readonly statusLabel: string;
  readonly sourceReference: string | null;
}

export interface IncomeHistoryExportBucket {
  readonly label: string;
  readonly netTotal: string;
  readonly grossKnownTotal: string | null;
  readonly eventCount: number;
  readonly undiscriminatedCount: number;
}

export interface IncomeHistoryExportPayload {
  readonly portfolioName: string | null;
  readonly generatedAt: string;
  readonly referenceDate: string;
  readonly currency: string;
  readonly filterDescription: string;
  readonly filteredCount: number;
  readonly excludedForeignEventsCount: number;
  readonly buckets: readonly IncomeHistoryExportBucket[];
  readonly rows: readonly IncomeHistoryExportRow[];
}

function sanitizeCell(value: string): string {
  // OWASP CSV/formula injection guard: leading =, +, -, @, tab or CR.
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function decimalToCellNumber(value: string): number | string {
  // Preserve exactness: only convert when the decimal string is safely
  // representable (<=15 significant digits); otherwise keep exact text.
  const digits = value.replace(/[^0-9]/g, '').replace(/^0+/, '');
  if (digits.length > 15) return value;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}

function civilToExcelDate(iso: string | null): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export async function buildIncomeHistoryWorkbook(
  payload: IncomeHistoryExportPayload,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Atlas Invest';
  wb.created = civilToExcelDate(payload.generatedAt.slice(0, 10)) ?? new Date(0);

  const moneyFmt = '#,##0.00';
  const qtyFmt = '#,##0.##########';

  const resumo = wb.addWorksheet('Resumo');
  resumo.columns = [
    { header: 'Item', width: 38 },
    { header: 'Valor', width: 30 },
  ];
  const headerStyle = { font: { bold: true } };
  resumo.getRow(1).font = headerStyle.font;
  const meta: Array<[string, string]> = [
    ['Carteira', payload.portfolioName ?? '—'],
    ['Data de geração', payload.generatedAt],
    ['Data de referência', payload.referenceDate],
    ['Moeda', payload.currency],
    ['Filtros aplicados', payload.filterDescription],
    ['Quantidade de eventos', String(payload.filteredCount)],
    ['Eventos em moeda estrangeira excluídos', String(payload.excludedForeignEventsCount)],
    ['Cobertura', 'Totais sobre o conjunto filtrado completo (não apenas a página visível). Valores brutos marcados como não discriminados referem-se a fontes que informam apenas o valor provisionado/líquido.'],
  ];
  for (const [k, v] of meta) resumo.addRow([sanitizeCell(k), sanitizeCell(v)]);
  resumo.addRow([]);
  resumo.addRow(['Resumo financeiro por situação', 'Total líquido', 'Bruto conhecido', 'Eventos', 'Não discriminados']).font = headerStyle.font;
  for (const b of payload.buckets) {
    resumo.addRow([
      sanitizeCell(b.label),
      decimalToCellNumber(b.netTotal),
      b.grossKnownTotal === null ? null : decimalToCellNumber(b.grossKnownTotal),
      b.eventCount,
      b.undiscriminatedCount,
    ]);
  }
  resumo.getColumn(2).numFmt = moneyFmt;
  resumo.getColumn(3).numFmt = moneyFmt;

  const ws = wb.addWorksheet('Proventos');
  ws.columns = [
    { header: 'Ativo', width: 12 },
    { header: 'Tipo', width: 26 },
    { header: 'Data COM', width: 13 },
    { header: 'Pagamento', width: 13 },
    { header: 'Quantidade', width: 14 },
    { header: 'Valor unitário', width: 15 },
    { header: 'Valor bruto', width: 14 },
    { header: 'Imposto retido', width: 14 },
    { header: 'Valor líquido', width: 14 },
    { header: 'Moeda', width: 9 },
    { header: 'Origem', width: 22 },
    { header: 'Situação', width: 30 },
    { header: 'Referência', width: 44 },
  ];
  ws.getRow(1).font = headerStyle.font;
  for (const r of payload.rows) {
    ws.addRow([
      sanitizeCell(r.ticker),
      sanitizeCell(r.incomeTypeLabel),
      civilToExcelDate(r.recordDate),
      civilToExcelDate(r.paymentDate),
      r.eligibleQuantity === null ? null : decimalToCellNumber(r.eligibleQuantity),
      r.amountPerUnit === null ? null : decimalToCellNumber(r.amountPerUnit),
      r.grossAmount === null ? null : decimalToCellNumber(r.grossAmount),
      r.withholdingTax === null ? null : decimalToCellNumber(r.withholdingTax),
      decimalToCellNumber(r.netAmount),
      sanitizeCell(r.currency),
      sanitizeCell(r.sourceLabel),
      sanitizeCell(r.statusLabel),
      r.sourceReference === null ? null : sanitizeCell(r.sourceReference),
    ]);
  }
  ws.getColumn(3).numFmt = 'dd/mm/yyyy';
  ws.getColumn(4).numFmt = 'dd/mm/yyyy';
  ws.getColumn(5).numFmt = qtyFmt;
  ws.getColumn(6).numFmt = '#,##0.########';
  for (const col of [7, 8, 9]) ws.getColumn(col).numFmt = moneyFmt;
  ws.autoFilter = { from: 'A1', to: 'M1' };

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
