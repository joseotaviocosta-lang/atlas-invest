import { describe, expect, it } from 'vitest';
import {
  aggregateIncomeHistoryTotals,
  aggregatePortfolioIncome,
  buildIncomeEventIdentityKey,
  filterAndPaginateIncomeHistory,
  projectCanonicalIncomeEvents,
  type CanonicalIncomeEvent,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT = '00000000-0000-4000-8000-000000000005';
const ASSET = '11111111-1111-4111-8111-111111111111';

function rev(over: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
  const id = over.id ?? 'r';
  return {
    id,
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT,
    assetId: over.assetId ?? ASSET,
    ticker: over.ticker ?? 'HYPE3',
    identityKey:
      over.identityKey ??
      buildIncomeEventIdentityKey({
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT,
        assetId: over.assetId ?? ASSET,
        incomeType: over.incomeType ?? 'JCP',
        entitlementDate: over.paymentDate ?? '2026-01-10',
        sourceIdentity: over.provenance?.sourceReference ?? id,
      }),
    revisionNumber: 1,
    incomeType: over.incomeType ?? 'JCP',
    status: over.status ?? 'PAID',
    currency: over.currency ?? 'BRL',
    declaredDate: '2026-01-02',
    recordDate: '2026-01-05',
    exDate: null,
    paymentDate: over.paymentDate !== undefined ? over.paymentDate : '2026-01-15',
    eligibleQuantity: '200',
    amountPerUnit: '0.2925',
    grossAmount: over.grossAmount ?? '58.50',
    withholdingTax: over.withholdingTax !== undefined ? over.withholdingTax : null,
    netAmount: over.netAmount ?? '58.50',
    paidTransactionId: over.status === 'PAID' ? `tx-${id}` : null,
    provenance: over.provenance ?? {
      sourceType: 'XP_FILE',
      sourceName: 'XP',
      sourceReference: `XP_PROV:X:${over.ticker ?? 'HYPE3'}:JCP:T1`,
      observedAt: '2026-01-06T10:00:00Z',
    },
    createdAt: '2026-01-06T10:00:00Z',
  } as IncomeEventRevisionInput;
}

function project(overrides: Array<Partial<IncomeEventRevisionInput>>): CanonicalIncomeEvent[] {
  return [...projectCanonicalIncomeEvents({ revisions: overrides.map(rev) })];
}

describe('APP-26E-HV01-R2 — history totals, range/ticker filters, agenda ordering', () => {
  it('totals segregate received/future/past-due/no-date with undiscriminated gross excluded', () => {
    const events = project([
      { id: 'paid-xp', status: 'PAID', paymentDate: '2026-01-15', grossAmount: '58.50', netAmount: '58.50', withholdingTax: null },
      { id: 'paid-b3', status: 'PAID', paymentDate: '2026-02-15', grossAmount: '100', netAmount: '85', withholdingTax: '15', provenance: { sourceType: 'B3_FILE', sourceName: 'B3', sourceReference: 'B3MOV:1', observedAt: '2026-02-16T10:00:00Z' } },
      { id: 'fut', status: 'PAYABLE', paymentDate: '2027-01-15', netAmount: '10', grossAmount: '10' },
      { id: 'pastdue', status: 'PAYABLE', paymentDate: '2026-12-07', netAmount: '56.68', grossAmount: '56.68', ticker: 'ISAE4' },
      { id: 'nodate', status: 'ENTITLED', paymentDate: null, netAmount: '58.50', grossAmount: '58.50' },
      { id: 'usd', status: 'PAID', paymentDate: '2026-03-15', netAmount: '999', grossAmount: '999', currency: 'USD' },
    ]);
    const totals = aggregateIncomeHistoryTotals(events, { currency: 'BRL' }, '2026-12-19');
    expect(totals.received.netTotal).toBe('143.5'); // 58.50 + 85
    expect(totals.received.grossKnownTotal).toBe('100'); // only B3 discriminated
    expect(totals.received.taxKnownTotal).toBe('15');
    expect(totals.received.undiscriminatedCount).toBe(1);
    expect(totals.received.eventCount).toBe(2);
    expect(totals.provisionedFuture.netTotal).toBe('10');
    expect(totals.provisionedPastDueUnconfirmed.netTotal).toBe('56.68');
    expect(totals.provisionedNoDate.netTotal).toBe('58.5');
    expect(totals.provisionedNoDate.grossKnownTotal).toBeNull(); // unknown never zero
    expect(totals.filteredCount).toBe(5);
    expect(totals.excludedForeignEventsCount).toBe(1);
  });

  it('paymentDate range is inclusive and excludes undated events; ticker search is case-insensitive substring', () => {
    const events = project([
      { id: 'a', paymentDate: '2026-01-15' },
      { id: 'b', paymentDate: '2026-06-15', ticker: 'PETR4' },
      { id: 'c', status: 'ENTITLED', paymentDate: null, ticker: 'hype3' },
    ]);
    const ranged = filterAndPaginateIncomeHistory(events, { currency: 'BRL', from: '2026-01-15', to: '2026-01-15' });
    expect(ranged.data.map((e) => e.identityKey.length)).toHaveLength(1);
    expect(ranged.meta.totalCount).toBe(1);
    const searched = filterAndPaginateIncomeHistory(events, { currency: 'BRL', ticker: 'HYP' });
    expect(searched.meta.totalCount).toBe(2); // HYPE3 + hype3
    const totals = aggregateIncomeHistoryTotals(events, { currency: 'BRL', ticker: 'petr' }, '2026-12-19');
    expect(totals.filteredCount).toBe(1);
    expect(totals.received.eventCount).toBe(1);
  });

  it('agenda order: paymentDate, ticker, then natural tranche T2 before T10', () => {
    const mk = (id: string, ref: string, ticker: string) =>
      rev({
        id,
        identityKey: `INC:${id}`,
        status: 'PAYABLE',
        ticker,
        paymentDate: '2026-12-07',
        provenance: { sourceType: 'XP_FILE', sourceName: 'XP', sourceReference: ref, observedAt: '2026-11-30T10:00:00Z' },
      });
    const events = projectCanonicalIncomeEvents({
      revisions: [
        mk('t10', 'XP_PROV:X:ISAE4:JCP:2026-12-07:56.68:T10', 'ISAE4'),
        mk('aaa1', 'XP_PROV:X:AAAA3:JCP:2026-12-07:1:T1', 'AAAA3'),
        mk('t2', 'XP_PROV:X:ISAE4:JCP:2026-12-07:56.68:T2', 'ISAE4'),
        mk('t1', 'XP_PROV:X:ISAE4:JCP:2026-12-07:56.68:T1', 'ISAE4'),
      ],
    });
    const agg = aggregatePortfolioIncome({ events, referenceDate: '2026-11-30', scopeCurrency: 'BRL' });
    expect(agg.upcoming.futureDated.map((e) => e.identityKey)).toEqual(['INC:aaa1', 'INC:t1', 'INC:t2', 'INC:t10']);
  });
});
