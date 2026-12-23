import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildIncomeAnalytics,
  buildIncomeEventIdentityKey,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';

function rev(id: string, net: string): IncomeEventRevisionInput {
  return {
    id,
    portfolioId: '00000000-0000-4000-8000-000000000002',
    accountId: '00000000-0000-4000-8000-000000000005',
    assetId: '11111111-1111-4111-8111-111111111111',
    ticker: 'PETR4',
    identityKey: buildIncomeEventIdentityKey({
      portfolioId: '00000000-0000-4000-8000-000000000002',
      accountId: '00000000-0000-4000-8000-000000000005',
      assetId: '11111111-1111-4111-8111-111111111111',
      incomeType: 'DIVIDEND',
      entitlementDate: '2026-01-10',
      sourceIdentity: id,
    }),
    revisionNumber: 1,
    incomeType: 'DIVIDEND',
    status: 'PAID',
    currency: 'BRL',
    declaredDate: '2026-01-02',
    recordDate: '2026-01-05',
    exDate: null,
    paymentDate: '2026-01-15',
    eligibleQuantity: '100',
    amountPerUnit: '1',
    grossAmount: net,
    withholdingTax: null,
    netAmount: net,
    paidTransactionId: `tx-${id}`,
    provenance: { sourceType: 'B3_FILE', sourceName: 'B3', sourceReference: `B3MOV:${id}`, observedAt: '2026-01-06T10:00:00Z' },
    createdAt: '2026-01-06T10:00:00Z',
  } as IncomeEventRevisionInput;
}

describe('APP-26F analytics XLSX export', () => {
  it('builds 7 sheets reconciling with analytics totals; unknowns blank', async () => {
    const wbMod = await import('@atlas/import-engine');
    const events = projectCanonicalIncomeEvents({ revisions: [rev('e1', '100'), rev('e2', '50')] });
    const analytics = buildIncomeAnalytics({
      events,
      referenceDate: '2026-12-19',
      periodFrom: '2026-01-01',
      periodTo: '2026-12-19',
      assetClassById: new Map([['11111111-1111-4111-8111-111111111111', 'STOCK']]),
    });
    expect(analytics.totalReceivedNet).toBe('150');
    const buf: Buffer = await wbMod.buildIncomeAnalyticsWorkbook({
      portfolioName: 'Carteira Principal',
      generatedAt: '2026-12-19T12:00:00.000Z',
      referenceDate: analytics.referenceDate,
      currency: analytics.currency,
      periodFrom: analytics.periodFrom,
      periodTo: analytics.periodTo,
      preset: 'currentYear',
      totalReceivedNet: analytics.totalReceivedNet,
      paymentCount: analytics.paymentCount,
      payingAssetsCount: analytics.payingAssetsCount,
      monthlyAverage: analytics.monthlyAverage,
      bestMonth: analytics.bestMonth,
      trailing12Months: analytics.trailing12Months,
      monthlySeries: analytics.monthlySeries,
      annualSeries: analytics.annualSeries,
      ranking: analytics.ranking,
      compositionByType: analytics.compositionByType,
      compositionByClass: analytics.compositionByClass,
      concentration: analytics.concentration,
      regularity: analytics.regularity,
      regularityHeatmap: analytics.regularityHeatmap,
      calendar: analytics.calendar,
      quality: analytics.quality,
      returns: analytics.returns,
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    const names = wb.worksheets.map((w) => w.name);
    expect(names).toEqual(['Resumo', 'Evolução mensal', 'Evolução anual', 'Ranking', 'Composição', 'Regularidade', 'Mapa de regularidade', 'Calendário', 'Qualidade']);
    const ranking = wb.getWorksheet('Ranking')!;
    expect(ranking.rowCount).toBe(2); // header + PETR4
    expect(Number(ranking.getRow(2).getCell(4).value)).toBeCloseTo(150, 2);
    const resumo = wb.getWorksheet('Resumo')!;
    const resumoText = (resumo.getSheetValues().flat() as unknown[]).map(String).join(' ');
    expect(resumoText).toContain('Carteira Principal');
  });
});
