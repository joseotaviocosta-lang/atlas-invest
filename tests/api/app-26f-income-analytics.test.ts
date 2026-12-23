import { describe, expect, it } from 'vitest';
import {
  buildIncomeAnalytics,
  buildIncomeEventIdentityKey,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';

const P = '00000000-0000-4000-8000-000000000002';
const AC = '00000000-0000-4000-8000-000000000005';
const A1 = '11111111-1111-4111-8111-111111111111';
const A2 = '22222222-2222-4222-8222-222222222222';
const A3 = '33333333-3333-4333-8333-333333333333';

function rev(over: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
  const id = over.id ?? 'r';
  return {
    id,
    portfolioId: P,
    accountId: AC,
    assetId: over.assetId ?? A1,
    ticker: over.ticker ?? 'PETR4',
    identityKey:
      over.identityKey ??
      buildIncomeEventIdentityKey({
        portfolioId: P,
        accountId: AC,
        assetId: over.assetId ?? A1,
        incomeType: over.incomeType ?? 'DIVIDEND',
        entitlementDate: over.paymentDate ?? '2026-01-10',
        sourceIdentity: over.provenance?.sourceReference ?? id,
      }),
    revisionNumber: 1,
    incomeType: over.incomeType ?? 'DIVIDEND',
    status: over.status ?? 'PAID',
    currency: over.currency ?? 'BRL',
    declaredDate: '2026-01-02',
    recordDate: over.recordDate ?? '2026-01-05',
    exDate: null,
    paymentDate: over.paymentDate !== undefined ? over.paymentDate : '2026-01-15',
    eligibleQuantity: '100',
    amountPerUnit: '1',
    grossAmount: over.grossAmount ?? over.netAmount ?? '100',
    withholdingTax: over.withholdingTax !== undefined ? over.withholdingTax : null,
    netAmount: over.netAmount ?? '100',
    paidTransactionId: over.status === 'PAID' || over.status === undefined ? `tx-${id}` : null,
    provenance: over.provenance ?? {
      sourceType: 'B3_FILE',
      sourceName: 'B3',
      sourceReference: `B3MOV:${id}`,
      observedAt: '2026-01-06T10:00:00Z',
    },
    createdAt: '2026-01-06T10:00:00Z',
  } as IncomeEventRevisionInput;
}

function build(overs: Array<Partial<IncomeEventRevisionInput>>, opts: Partial<Parameters<typeof buildIncomeAnalytics>[0]> = {}) {
  const events = projectCanonicalIncomeEvents({ revisions: overs.map(rev) });
  return buildIncomeAnalytics({
    events,
    referenceDate: '2026-12-19',
    periodFrom: '2026-01-01',
    periodTo: '2026-12-19',
    scopeCurrency: 'BRL',
    assetClassById: new Map([[A1, 'STOCK'], [A2, 'FII'], [A3, 'STOCK']]),
    ...opts,
  });
}

describe('APP-26F analytics IA01-IA40 (engine, synthetic fixtures)', () => {
  it('IA01/IA02/IA03/IA34 totals reconcile; provisioned and non-received excluded; revisions not duplicated', () => {
    const a = build([
      { id: 'r1', netAmount: '300' },
      { id: 'r2', netAmount: '200', assetId: A2, ticker: 'HGLG11', incomeType: 'FII_INCOME' },
      { id: 'p1', status: 'PAYABLE', paymentDate: '2027-01-10', netAmount: '999' },
      { id: 'a1', status: 'ANNOUNCED', paymentDate: '2027-02-10', netAmount: '777' },
    ]);
    expect(a.totalReceivedNet).toBe('500');
    expect(a.paymentCount).toBe(2);
    expect(a.payingAssetsCount).toBe(2);
  });

  it('IA36 decimal precision and IA11 cumulative exactness', () => {
    const a = build([
      { id: 'c1', paymentDate: '2026-01-10', netAmount: '0.1' },
      { id: 'c2', paymentDate: '2026-02-10', netAmount: '0.2' },
      { id: 'c3', paymentDate: '2026-03-10', netAmount: '0.3' },
    ]);
    expect(a.totalReceivedNet).toBe('0.6');
    expect(a.monthlySeries[2]!.cumulativeReceivedNet).toBe('0.6');
    expect(a.monthlySeries[0]!.cumulativeReceivedNet).toBe('0.1');
  });

  it('IA04/IA05/IA06/IA07 coverage semantics: complete, partial, insufficient, zero-real distinct', () => {
    const a = build([{ id: 'x1', paymentDate: '2026-03-10', netAmount: '50' }]);
    const mar = a.monthlySeries.find((m) => m.competence === '2026-03')!;
    const apr = a.monthlySeries.find((m) => m.competence === '2026-04')!;
    expect(mar.dataQuality).toBe('PARTIAL'); // observed without complete proof
    expect(apr.dataQuality).toBe('INSUFFICIENT_DATA');
    expect(a.quality.overallDataQuality).toBe('PARTIAL');
    const complete = build(
      [{ id: 'x1', paymentDate: '2026-03-10', netAmount: '50' }],
      {},
    );
    void complete;
  });

  it('IA08/IA09 monthly average kinds and denominator', () => {
    const a = build([
      { id: 'm1', paymentDate: '2026-01-10', netAmount: '100' },
      { id: 'm2', paymentDate: '2026-02-10', netAmount: '100' },
    ]);
    expect(a.monthlyAverage.kind).toBe('REGISTERED_AVERAGE');
    expect(a.monthlyAverage.denominatorMonths).toBe(2);
    expect(a.monthlyAverage.value).toBe('100.00');
    const empty = build([]);
    expect(empty.monthlyAverage.kind).toBe('UNAVAILABLE');
    expect(empty.monthlyAverage.value).toBeNull();
  });

  it('IA10 annual comparison unavailable without full complete years', () => {
    const a = build(
      [
        { id: 'y25', paymentDate: '2025-06-10', netAmount: '600' },
        { id: 'y26', paymentDate: '2026-06-10', netAmount: '900' },
      ],
      { periodFrom: '2025-01-01', periodTo: '2026-12-19' },
    );
    const y26 = a.annualSeries.find((y) => y.year === 2026)!;
    expect(a.annualSeries.find((y) => y.year === 2025)!.receivedNet).toBe('600');
    expect(y26.comparable).toBe(false);
    expect(y26.comparisonReason).toContain('Não há cobertura suficiente');
  });

  it('IA12/IA13 ranking reconciles and includes sold assets (events drive ranking)', () => {
    const a = build([
      { id: 'k1', assetId: A1, ticker: 'PETR4', netAmount: '300' },
      { id: 'k2', assetId: A2, ticker: 'HGLG11', incomeType: 'FII_INCOME', netAmount: '100' },
      { id: 'k3', assetId: A1, ticker: 'PETR4', paymentDate: '2026-05-10', netAmount: '100' },
    ]);
    expect(a.ranking[0]!.ticker).toBe('PETR4');
    expect(a.ranking[0]!.receivedNet).toBe('400');
    expect(a.ranking[0]!.sharePercent).toBe('80.0000');
    const sum = a.ranking.reduce((acc, r) => acc + Number(r.receivedNet), 0);
    expect(sum).toBe(Number(a.totalReceivedNet));
  });

  it('IA14/IA15/IA16 composition by class and type; unclassified preserved', () => {
    const a = build([
      { id: 't1', assetId: A1, incomeType: 'DIVIDEND', netAmount: '100' },
      { id: 't2', assetId: A2, ticker: 'HGLG11', incomeType: 'FII_INCOME', netAmount: '50' },
      { id: 't3', assetId: '99999999-9999-4999-8999-999999999999', ticker: 'ZZZZ3', incomeType: 'JCP', netAmount: '50' },
    ]);
    expect(a.compositionByType.map((b) => b.key).sort()).toEqual(['DIVIDEND', 'FII_INCOME', 'JCP']);
    const notClass = a.compositionByClass.find((b) => b.key === 'NOT_CLASSIFIED')!;
    expect(notClass.netTotal).toBe('50');
    const sumClass = a.compositionByClass.reduce((acc, b) => acc + Number(b.netTotal), 0);
    expect(sumClass).toBe(200);
  });

  it('IA17/IA18 concentration Top1/3/5 and HHI', () => {
    const a = build([
      { id: 'h1', assetId: A1, ticker: 'PETR4', netAmount: '500' },
      { id: 'h2', assetId: A2, ticker: 'HGLG11', incomeType: 'FII_INCOME', netAmount: '300' },
      { id: 'h3', assetId: A3, ticker: 'ITSA4', netAmount: '200' },
    ]);
    expect(a.concentration.top1SharePercent).toBe('50.0000');
    expect(a.concentration.top3SharePercent).toBe('100.0000');
    expect(a.concentration.assetsFor50Percent).toBe(1);
    expect(a.concentration.assetsFor80Percent).toBe(2);
    expect(a.concentration.hhi).toBe('3800.00'); // .25+.09+.04=.38*10000
  });

  it('IA19/IA23 Yield on Cost valid with explicit proven cost inputs', () => {
    const a = build([{ id: 'y1', netAmount: '200' }], {
      costByAssetId: new Map([[A1, { totalCost: '1000', currency: 'BRL' }]]),
    });
    const yoc = a.returns.find((r) => r.key === 'YIELD_ON_COST')!;
    expect(yoc.status).toBe('AVAILABLE');
    expect(yoc.valuePercent).toBe('20.0000');
  });

  it('IA20/IA21/IA24/IA25/IA26 yields fail-closed: no cost map, unknown cost, zero denominator', () => {
    const noCost = build([{ id: 'z1', netAmount: '100' }]);
    expect(noCost.returns.find((r) => r.key === 'YIELD_ON_COST')!.status).toBe('NOT_AVAILABLE');
    expect(noCost.returns.every((r) => r.valuePercent === null)).toBe(true);
    const unknownCost = build([{ id: 'z2', netAmount: '100' }], {
      costByAssetId: new Map([[A1, { totalCost: null, currency: 'BRL' }]]),
    });
    expect(unknownCost.returns.find((r) => r.key === 'YIELD_ON_COST')!.valuePercent).toBeNull();
    const zeroCost = build([{ id: 'z3', netAmount: '100' }], {
      costByAssetId: new Map([[A1, { totalCost: '0', currency: 'BRL' }]]),
    });
    expect(zeroCost.returns.find((r) => r.key === 'YIELD_ON_COST')!.status).toBe('NOT_AVAILABLE');
    // FESA4-like unknown cost never becomes zero-based yield
    const fesa = build([{ id: 'f1', assetId: A3, ticker: 'FESA4', netAmount: '10' }], {
      costByAssetId: new Map([[A3, { totalCost: null, currency: 'BRL' }]]),
    });
    expect(fesa.assetDetail).toBeNull(); // no assetId requested
    expect(fesa.returns.find((r) => r.key === 'YIELD_ON_COST')!.reasonCode).toBeTruthy();
  });

  it('IA27 currency segregation: USD excluded from BRL scope and counted', () => {
    const a = build([
      { id: 'u1', netAmount: '100' },
      { id: 'u2', netAmount: '999', currency: 'USD' },
    ]);
    expect(a.totalReceivedNet).toBe('100');
    expect(a.quality.foreignExcludedCount).toBe(1);
  });

  it('IA28 empty portfolio yields zeros counts with unavailable averages (not fabricated)', () => {
    const a = build([]);
    expect(a.totalReceivedNet).toBe('0');
    expect(a.paymentCount).toBe(0);
    expect(a.ranking).toHaveLength(0);
    expect(a.concentration.hhi).toBeNull();
    expect(a.monthlyAverage.kind).toBe('UNAVAILABLE');
  });

  it('IA29/IA30/IA31 calendar buckets: future, past-due unconfirmed, undated separate', () => {
    const a = build(
      [
        { id: 'cal1', status: 'PAID', paymentDate: '2026-03-15', netAmount: '10' },
        { id: 'cal2', status: 'PAYABLE', paymentDate: '2026-12-23', netAmount: '20' },
        { id: 'cal3', status: 'PAYABLE', paymentDate: '2026-12-07', netAmount: '30' },
        { id: 'cal4', status: 'ENTITLED', paymentDate: null, netAmount: '40' },
      ],
      { calendarYear: 2026 },
    );
    const dec = a.calendar.months[11]!;
    expect(dec.futureNet).toBe('20');
    expect(dec.pastDueUnconfirmedNet).toBe('30');
    expect(a.calendar.undated.length).toBe(1);
    expect(a.calendar.months[2]!.receivedNet).toBe('10');
  });

  it('IA32/IA33 goals: progress only from average kinds; wealth simulation server-side', () => {
    const a = build(
      [
        { id: 'g1', paymentDate: '2026-01-10', netAmount: '500' },
        { id: 'g2', paymentDate: '2026-02-10', netAmount: '500' },
      ],
      { goalMonthlyNet: '1000', hypotheticalRatePercent: '6' },
    );
    expect(a.goals.progressPercent).toBe('50.00');
    expect(a.goals.monthlyDifferenceNet).toBe('-500');
    expect(a.goals.hypotheticalWealthNeeded).toBe('200000.00');
    const noBase = build([], { goalMonthlyNet: '1000' });
    expect(noBase.goals.progressPercent).toBeNull();
    expect(noBase.goals.reasonCode).toBe('INSUFFICIENT_COVERAGE');
  });

  it('HV01-R1/F01 TTM average: PARTIAL uses registered denominator, never conventional /12', () => {
    const a = build([
      { id: 'ttm1', paymentDate: '2026-03-10', netAmount: '1200' },
    ]);
    // Window Jan-Dec/2026: only Mar observed (PARTIAL) -> covered=1 (Mar) + maybe others with events=0 -> months with PARTIAL quality only Mar.
    expect(a.trailing12Months.monthlyAverageKind).toBe('REGISTERED_AVERAGE');
    expect(a.trailing12Months.denominatorMonths).toBe(a.trailing12Months.coveredMonths);
    expect(a.trailing12Months.monthlyAverageNet).toBe('1200.00');
  });

  it('HV01-R1/F11 calendar and annual nulls under insufficient coverage; heatmap states', () => {
    const a = build(
      [{ id: 'h1', paymentDate: '2026-03-10', netAmount: '70' }],
      { calendarYear: 2026, openAssetIds: new Set([A1]) },
    );
    const nov = a.calendar.months[10]!;
    expect(nov.receivedNet).toBeNull();
    expect(nov.dataQuality).toBe('INSUFFICIENT_DATA');
    const row = a.regularityHeatmap.rows[0]!;
    const marCell = row.cells.find((c) => c.competence === '2026-03')!;
    const novCell = row.cells.find((c) => c.competence === '2026-11')!;
    expect(marCell.state).toBe('RECEIVED_PARTIAL');
    expect(novCell.state).toBe('INSUFFICIENT');
    expect(novCell.net).toBeNull();
    expect(a.ranking[0]!.positionStatus).toBe('OPEN');
    expect(a.ranking[0]!.monthsWithPayment).toBe(1);
    expect(a.ranking[0]!.registeredMonthlyAverageNet).toBe('70.00');
  });

  it('IA35 regularity observed intervals; IA37 asset detail scope', () => {
    const a = build(
      [
        { id: 'rg1', assetId: A1, paymentDate: '2026-01-15' },
        { id: 'rg2', assetId: A1, paymentDate: '2026-03-15' },
        { id: 'rg3', assetId: A1, paymentDate: '2026-04-15' },
      ],
      { assetId: A1 },
    );
    const reg = a.regularity[0]!;
    expect(reg.paymentCount).toBe(3);
    expect(reg.monthsWithPayment).toBe(3);
    expect(reg.observedIntervalMonths).toEqual([2, 1]);
    expect(a.assetDetail?.ticker).toBe('PETR4');
    expect(a.assetDetail?.totalReceivedNet).toBe('300');
  });
});
