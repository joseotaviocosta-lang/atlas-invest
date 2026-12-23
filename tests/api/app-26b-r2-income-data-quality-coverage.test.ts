import { describe, expect, it } from 'vitest';
import {
  aggregatePortfolioIncome,
  buildIncomeEventIdentityKey,
  deriveSourceCoverageRangesFromEvents,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
  type IncomeSourceCoverageRange,
} from '@atlas/income-engine';
import { GetCanonicalIncomeUseCase } from '../../apps/api/src/application/portfolios/get-canonical-income.use-case';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ACCOUNT_USD = '73c72bd0-8e77-4e59-803d-930a6fc69b09';
const ASSET_SNAG11 = '49c26b0b-4b89-4019-8d33-ff37ba7a84be';
const ASSET_EGIE3 = '22222222-2222-4222-8222-222222222222';
const ASSET_CRM = '2c8e60fc-95e1-4b6f-a1e3-add5cda21c8b';

function makeRev(overrides: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
  const idKey =
    overrides.identityKey ??
    buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: overrides.accountId ?? ACCOUNT_BRL,
      assetId: overrides.assetId ?? ASSET_SNAG11,
      incomeType: overrides.incomeType ?? 'FII_INCOME',
      entitlementDate: overrides.paymentDate ?? '2026-01-15',
      sourceIdentity: overrides.id ?? 'REF-1',
    });
  return {
    id: overrides.id ?? 'rev-1',
    portfolioId: PORTFOLIO_ID,
    accountId: overrides.accountId ?? ACCOUNT_BRL,
    assetId: overrides.assetId ?? ASSET_SNAG11,
    ticker: overrides.ticker ?? 'SNAG11',
    identityKey: idKey,
    revisionNumber: overrides.revisionNumber ?? 1,
    incomeType: overrides.incomeType ?? 'FII_INCOME',
    status: overrides.status ?? 'PAID',
    currency: overrides.currency ?? 'BRL',
    paymentDate: overrides.paymentDate !== undefined ? overrides.paymentDate : '2026-01-15',
    eligibleQuantity: overrides.eligibleQuantity ?? '100',
    amountPerUnit: overrides.amountPerUnit ?? '1.00',
    grossAmount: overrides.grossAmount ?? '100',
    withholdingTax: overrides.withholdingTax !== undefined ? overrides.withholdingTax : null,
    netAmount: overrides.netAmount ?? '100',
    provenance: overrides.provenance ?? {
      sourceType: 'B3_FILE',
      sourceName: 'B3 Movimentação',
      sourceReference: overrides.id ?? 'REF-1',
      observedAt: '2026-10-29T11:47:54Z',
    },
  };
}

describe('APP-26B-R2 — Fail-Closed Income DataQuality Coverage Derivation', () => {
  it('Test A & B — Distinguishes NO DATA (INSUFFICIENT_DATA) from real covered ZERO (COMPLETE + 0)', () => {
    // Test A: No events / no coverage -> INSUFFICIENT_DATA
    const noData = aggregatePortfolioIncome({
      events: [],
      referenceDate: '2026-06-30',
      scopeCurrency: 'BRL',
    });
    expect(noData.summary.dataQuality).toBe('INSUFFICIENT_DATA');
    expect(noData.summary.trailing12Months.dataQuality).toBe('INSUFFICIENT_DATA');
    expect(noData.monthlySeries.every((m) => m.dataQuality === 'INSUFFICIENT_DATA')).toBe(true);

    // Test B: Zero events / COMPLETE coverage -> COMPLETE + 0
    const completeZeroRange: IncomeSourceCoverageRange[] = [
      {
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        currency: 'BRL',
        sourceType: 'B3_FILE',
        completeness: 'COMPLETE',
        dimensions: ['RECEIVED'],
      },
    ];
    const coveredZero = aggregatePortfolioIncome({
      events: [],
      referenceDate: '2026-06-30',
      scopeCurrency: 'BRL',
      sourceCoverageRanges: completeZeroRange,
    });
    expect(coveredZero.summary.dataQuality).toBe('COMPLETE');
    expect(coveredZero.monthlySeries[0]!.dataQuality).toBe('COMPLETE');
    expect(coveredZero.monthlySeries[0]!.receivedNet).toBe('0');
    expect(coveredZero.monthlySeries[5]!.dataQuality).toBe('COMPLETE');
    // Uncovered future month (2026-07) still fails closed as INSUFFICIENT_DATA
    expect(coveredZero.monthlySeries[6]!.dataQuality).toBe('INSUFFICIENT_DATA');
  });

  it('Test C, D, E, F, G — Partial vs Full Year & TTM coverage semantics', () => {
    const events = projectCanonicalIncomeEvents({
      revisions: [
        makeRev({ id: 'r-2025-12', paymentDate: '2025-12-15', grossAmount: '200', netAmount: '200' }),
        makeRev({ id: 'r-2026-01', paymentDate: '2026-01-15', grossAmount: '100', netAmount: '100' }),
      ],
    });

    // Without explicit COMPLETE source coverage, observed months are PARTIAL and unobserved are INSUFFICIENT_DATA
    const partial = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-02-28',
      scopeCurrency: 'BRL',
    });
    expect(partial.monthlySeries[0]!.dataQuality).toBe('PARTIAL'); // 2026-01 has event
    expect(partial.monthlySeries[1]!.dataQuality).toBe('INSUFFICIENT_DATA'); // 2026-02 has no event & no coverage
    expect(partial.annualSummary.dataQuality).toBe('PARTIAL');
    expect(partial.summary.trailing12Months.netIncome).toBe('300');
    expect(partial.summary.trailing12Months.dataQuality).toBe('PARTIAL');

    // Full 12-month COMPLETE source coverage -> TTM COMPLETE & YTD COMPLETE
    const full12mRange: IncomeSourceCoverageRange[] = [
      {
        startDate: '2025-03-01',
        endDate: '2026-02-28',
        currency: 'BRL',
        sourceType: 'B3_FILE',
        completeness: 'COMPLETE',
        dimensions: ['RECEIVED'],
      },
    ];
    const complete = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-02-28',
      scopeCurrency: 'BRL',
      sourceCoverageRanges: full12mRange,
    });
    expect(complete.annualSummary.dataQuality).toBe('COMPLETE');
    expect(complete.summary.trailing12Months.netIncome).toBe('300');
    expect(complete.summary.trailing12Months.dataQuality).toBe('COMPLETE');
    expect(complete.monthlySeries[1]!.dataQuality).toBe('COMPLETE'); // real covered zero!
    expect(complete.monthlySeries[1]!.receivedNet).toBe('0');
  });

  it('Test H, I, J, K, L — YoY, MoM, and Same-Month YoY comparability & real-zero handling', () => {
    const events = projectCanonicalIncomeEvents({
      revisions: [
        makeRev({ id: 'r-2025-01', paymentDate: '2025-01-15', grossAmount: '100', netAmount: '100' }),
        makeRev({ id: 'r-2025-02', paymentDate: '2025-02-15', grossAmount: '100', netAmount: '100' }),
        makeRev({ id: 'r-2026-01', paymentDate: '2026-01-15', grossAmount: '150', netAmount: '150' }),
      ],
    });

    // Test K & I & L: Both 2025-01..02 and 2026-01..02 COMPLETE -> 2026-02 is COMPLETE zero!
    const bothCompleteRanges: IncomeSourceCoverageRange[] = [
      {
        startDate: '2025-01-01',
        endDate: '2026-02-28',
        currency: 'BRL',
        sourceType: 'B3_FILE',
        completeness: 'COMPLETE',
        dimensions: ['RECEIVED'],
      },
    ];
    const valid = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-02-28',
      scopeCurrency: 'BRL',
      sourceCoverageRanges: bothCompleteRanges,
    });
    // MoM: 2026-02 (COMPLETE 0) vs 2026-01 (COMPLETE 150) -> valid -100.00%
    expect(valid.comparatives.monthOverMonth.comparable).toBe(true);
    expect(valid.comparatives.monthOverMonth.deltaPercent).toBe('-100.00');
    expect(valid.comparatives.monthOverMonth.reason).toBeNull();
    // Same-month YoY: 2026-02 (COMPLETE 0) vs 2025-02 (COMPLETE 100) -> valid -100.00%
    expect(valid.comparatives.sameMonthYoY.comparable).toBe(true);
    expect(valid.comparatives.sameMonthYoY.deltaPercent).toBe('-100.00');
    // YTD YoY: 2026 YTD (150) vs 2025 YTD (200) -> valid -25.00%
    expect(valid.comparatives.ytdYoY.comparable).toBe(true);
    expect(valid.comparatives.ytdYoY.deltaPercent).toBe('-25.00');

    // Test J: Missing 2026-02 coverage -> MoM MUST be suppressed with MISSING_CURRENT_PERIOD_COVERAGE
    const missingCurrentRanges: IncomeSourceCoverageRange[] = [
      {
        startDate: '2025-01-01',
        endDate: '2026-01-31',
        currency: 'BRL',
        sourceType: 'B3_FILE',
        completeness: 'COMPLETE',
        dimensions: ['RECEIVED'],
      },
    ];
    const suppressed = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-02-28',
      scopeCurrency: 'BRL',
      sourceCoverageRanges: missingCurrentRanges,
    });
    expect(suppressed.comparatives.monthOverMonth.comparable).toBe(false);
    expect(suppressed.comparatives.monthOverMonth.deltaPercent).toBeNull();
    expect(suppressed.comparatives.monthOverMonth.reason).toBe('MISSING_CURRENT_PERIOD_COVERAGE');
  });

  it('Required Regressions 1–5 & Tests M–P — Reproduces HV01 Owner DB profile via GetCanonicalIncomeUseCase with ZERO fake COMPLETE/YoY/MoM', async () => {
    // Reproduces exact HV01 coverage profile: Nov-Dec 2025 (6093.91), Jan-Oct 2026 (15944.35),
    // TTM (20259.73), Provisioned (1609.01 including 1 unknown date), CRM USD excluded.
    const revisions: any[] = [
      makeRev({ id: 'nov25', paymentDate: '2025-11-15', grossAmount: '1778.53', netAmount: '1778.53' }),
      makeRev({ id: 'dec25', paymentDate: '2025-12-15', grossAmount: '4315.38', netAmount: '4315.38' }),
      makeRev({ id: 'jan26', paymentDate: '2026-01-15', grossAmount: '14545.49', netAmount: '14545.49' }),
      makeRev({ id: 'oct26', paymentDate: '2026-10-15', grossAmount: '1398.86', netAmount: '1398.86' }),
      makeRev({
        id: 'prov-dated',
        status: 'PAYABLE',
        paymentDate: '2026-12-21',
        grossAmount: '1222.64',
        netAmount: '1222.64',
      }),
      makeRev({
        id: 'prov-unknown',
        assetId: ASSET_EGIE3,
        ticker: 'EGIE3',
        incomeType: 'DIVIDEND',
        status: 'ENTITLED',
        paymentDate: null,
        grossAmount: '386.37',
        netAmount: '386.37',
      }),
      makeRev({
        id: 'crm-usd',
        accountId: ACCOUNT_USD,
        assetId: ASSET_CRM,
        ticker: 'CRM',
        incomeType: 'DIVIDEND',
        status: 'PAID',
        currency: 'USD',
        paymentDate: '2026-09-10',
        grossAmount: '0.40',
        withholdingTax: '0.12',
        netAmount: '0.28',
      }),
    ].map((r) => ({
      ...r,
      declaredDate: null,
      recordDate: null,
      exDate: null,
      paidTransactionId: null,
      sourceType: r.provenance.sourceType,
      sourceName: r.provenance.sourceName,
      sourceReference: r.provenance.sourceReference ?? null,
      externalId: null,
      observedAt: r.provenance.observedAt,
      metadata: null,
      createdAt: r.provenance.observedAt,
    }));

    const useCase = new GetCanonicalIncomeUseCase(
      { findByIdAndUserId: async () => ({ id: PORTFOLIO_ID }), findById: async () => ({ id: PORTFOLIO_ID }) } as any,
      { findByPortfolioId: async () => [] } as any,
      { findByPortfolioId: async () => revisions } as any,
      {
        findByIds: async () => [
          { id: ASSET_SNAG11, ticker: 'SNAG11' },
          { id: ASSET_EGIE3, ticker: 'EGIE3' },
          { id: ASSET_CRM, ticker: 'CRM' },
        ],
      } as any,
    );

    const agg2025 = await useCase.getAggregation({
      portfolioId: PORTFOLIO_ID,
      userId: 'user-1',
      year: 2025,
      currency: 'BRL',
      referenceDate: '2026-11-30',
    });
    const agg2026 = await useCase.getAggregation({
      portfolioId: PORTFOLIO_ID,
      userId: 'user-1',
      year: 2026,
      currency: 'BRL',
      referenceDate: '2026-11-30',
    });

    // Regression 1: 2025-01..2025-10 must NOT be COMPLETE zero
    for (let i = 0; i < 10; i++) {
      expect(agg2025.monthlySeries[i]!.dataQuality).toBe('INSUFFICIENT_DATA');
    }
    expect(agg2025.monthlySeries[10]!.receivedNet).toBe('1778.53');
    expect(agg2025.monthlySeries[10]!.dataQuality).toBe('PARTIAL');
    expect(agg2025.monthlySeries[11]!.receivedNet).toBe('4315.38');
    expect(agg2025.monthlySeries[11]!.dataQuality).toBe('PARTIAL');

    // Regression 2: 2026-11 must NOT be COMPLETE zero
    expect(agg2026.monthlySeries[10]!.competence).toBe('2026-11');
    expect(agg2026.monthlySeries[10]!.dataQuality).toBe('INSUFFICIENT_DATA');

    // Regression 3: TTM = 20259.73 and quality = PARTIAL
    expect(agg2026.summary.trailing12Months.netIncome).toBe('20259.73');
    expect(agg2026.summary.trailing12Months.dataQuality).toBe('PARTIAL');

    // Regression 4: YoY must NOT be +796.49% comparable=true
    expect(agg2026.annualSummary.yoy.comparable).toBe(false);
    expect(agg2026.annualSummary.yoy.deltaPercent).toBeNull();
    expect(agg2026.annualSummary.yoy.reason).toBe('PARTIAL_BASE');

    // Regression 5: MoM must NOT be -100% comparable=true
    expect(agg2026.comparatives.monthOverMonth.comparable).toBe(false);
    expect(agg2026.comparatives.monthOverMonth.deltaPercent).toBeNull();
    expect(agg2026.comparatives.monthOverMonth.reason).toBe('MISSING_CURRENT_PERIOD_COVERAGE');

    // Tests M-P: Financial amounts, receivable 1609.01, unknown date, and BRL/USD isolation unchanged
    expect(agg2026.summary.ytdReceived.netTotal).toBe('15944.35');
    expect(agg2026.receivableBalance.netTotal).toBe('1609.01');
    expect(agg2026.upcoming.paymentDateUnknown).toHaveLength(1);
    expect(agg2026.upcoming.paymentDateUnknown[0]!.paymentDate).toBeNull();
    expect(agg2026.excludedForeignEventsCount).toBe(1);
    expect(agg2026.excludedCurrencies).toEqual(['USD']);

    // Verify deriveSourceCoverageRangesFromEvents does not fabricate COMPLETE from raw min/max
    expect(deriveSourceCoverageRangesFromEvents(agg2026.history, 'BRL')).toHaveLength(0);
  });
});
