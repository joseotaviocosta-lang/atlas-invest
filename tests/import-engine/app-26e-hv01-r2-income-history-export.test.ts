import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { buildIncomeHistoryWorkbook } from '@atlas/import-engine';

describe('APP-26E-HV01-R2 — income history XLSX export builder', () => {
  it('builds Resumo+Proventos, preserves unknowns blank, sanitizes formula-leading text', async () => {
    // Access the builder through the package entry (same code path the API uses).
    const mod = await import('../../packages/import-engine/src/income-history-export');
    const buf: Buffer = await mod.buildIncomeHistoryWorkbook({
      portfolioName: 'Carteira Principal',
      generatedAt: '2026-12-19T12:00:00.000Z',
      referenceDate: '2026-12-19',
      currency: 'BRL',
      filterDescription: 'Sem filtros (moeda BRL)',
      filteredCount: 2,
      excludedForeignEventsCount: 0,
      buckets: [
        { label: 'Recebido', netTotal: '143.50', grossKnownTotal: '100', eventCount: 2, undiscriminatedCount: 1 },
        { label: 'A receber (pagamentos futuros)', netTotal: '0', grossKnownTotal: null, eventCount: 0, undiscriminatedCount: 0 },
      ],
      rows: [
        {
          ticker: 'HYPE3',
          incomeTypeLabel: 'Juros sobre capital próprio',
          recordDate: null,
          paymentDate: '2026-01-15',
          eligibleQuantity: '200',
          amountPerUnit: '0.2925',
          grossAmount: null, // XP undiscriminated -> blank, never 0
          withholdingTax: null,
          netAmount: '58.50',
          currency: 'BRL',
          sourceLabel: 'XP_FILE — XP Posição Consolidada',
          statusLabel: 'Recebido',
          sourceReference: '=XP_PROV:evil', // formula injection attempt
        },
        {
          ticker: 'PETR4',
          incomeTypeLabel: 'Dividendos',
          recordDate: '2026-12-07',
          paymentDate: '2026-12-23',
          eligibleQuantity: '200',
          amountPerUnit: null,
          grossAmount: '242.071898',
          withholdingTax: null,
          netAmount: '242.071898',
          currency: 'BRL',
          sourceLabel: 'XP_FILE — XP',
          statusLabel: 'A receber',
          sourceReference: 'XP_PROV:X:PETR4:T1',
        },
      ],
    });
    expect(Buffer.isBuffer(buf) || buf instanceof Uint8Array).toBe(true);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    expect(wb.getWorksheet('Resumo')).toBeTruthy();
    const ws = wb.getWorksheet('Proventos');
    expect(ws).toBeTruthy();
    expect(ws!.rowCount).toBe(3); // header + 2 rows

    const r1 = ws!.getRow(2);
    // gross (col 7) and tax (col 8) blank for undiscriminated XP row
    expect(r1.getCell(7).value ?? null).toBeNull();
    expect(r1.getCell(8).value ?? null).toBeNull();
    expect(Number(r1.getCell(9).value)).toBeCloseTo(58.5, 2);
    // formula-leading reference sanitized with leading apostrophe
    expect(String(r1.getCell(13).value)).toMatch(/^'=XP_PROV/);
    const r2 = ws!.getRow(3);
    expect(Number(r2.getCell(7).value)).toBeCloseTo(242.071898, 6);
  });

  it('package entry re-exports the builder used by the API', async () => {
    const pkg = await import('@atlas/import-engine');
    expect(typeof (pkg as Record<string, unknown>).buildIncomeHistoryWorkbook).toBe('function');
  });
});
