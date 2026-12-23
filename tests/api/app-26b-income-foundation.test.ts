import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  aggregatePortfolioIncome,
  buildIncomeEventIdentityKey,
  computeIncomeAmounts,
  computeReceivableBalance,
  filterAndPaginateIncomeHistory,
  projectCanonicalIncomeEvents,
  resolveHistoricalEligibleQuantity,
  type IncomeEventRevisionInput,
  type LegacyPaidIncomeTransactionInput,
} from '@atlas/income-engine';
import { GetCanonicalIncomeUseCase } from '../../apps/api/src/application/portfolios/get-canonical-income.use-case';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ACCOUNT_USD = '73c72bd0-8e77-4e59-803d-930a6fc69b09';
const ASSET_ITSA4 = '11111111-1111-4111-8111-111111111111';
const ASSET_BBAS3 = '22222222-2222-4222-8222-222222222222';
const ASSET_HGLG11 = '33333333-3333-4333-8333-333333333333';
const ASSET_FESA4 = '1ee41578-ed67-47f6-8721-53cb44f914fa';
const ASSET_CRM = '2c8e60fc-95e1-4b6f-a1e3-add5cda21c8b';

function makeRev(overrides: Partial<IncomeEventRevisionInput> = {}): IncomeEventRevisionInput {
  const idKey =
    overrides.identityKey ??
    buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: overrides.accountId ?? ACCOUNT_BRL,
      assetId: overrides.assetId ?? ASSET_ITSA4,
      incomeType: overrides.incomeType ?? 'DIVIDEND',
      entitlementDate: overrides.recordDate ?? overrides.paymentDate ?? '2026-04-02',
      sourceIdentity: overrides.provenance?.sourceReference ?? overrides.id ?? 'B3-REF-1',
    });
  return {
    id: overrides.id ?? 'rev-1',
    portfolioId: PORTFOLIO_ID,
    accountId: overrides.accountId ?? ACCOUNT_BRL,
    assetId: overrides.assetId ?? ASSET_ITSA4,
    ticker: overrides.ticker ?? 'ITSA4',
    identityKey: idKey,
    revisionNumber: overrides.revisionNumber ?? 1,
    incomeType: overrides.incomeType ?? 'DIVIDEND',
    status: overrides.status ?? 'PAYABLE',
    currency: overrides.currency ?? 'BRL',
    declaredDate: overrides.declaredDate ?? '2026-03-25',
    recordDate: overrides.recordDate ?? '2026-04-02',
    exDate: overrides.exDate ?? '2026-04-03',
    paymentDate: overrides.paymentDate !== undefined ? overrides.paymentDate : '2026-04-20',
    eligibleQuantity: overrides.eligibleQuantity !== undefined ? overrides.eligibleQuantity : '100',
    amountPerUnit: overrides.amountPerUnit !== undefined ? overrides.amountPerUnit : '0.50',
    grossAmount: overrides.grossAmount ?? '50',
    withholdingTax: overrides.withholdingTax !== undefined ? overrides.withholdingTax : null,
    netAmount: overrides.netAmount ?? '50',
    paidTransactionId: overrides.paidTransactionId ?? null,
    provenance: overrides.provenance ?? {
      sourceType: 'B3_FILE',
      sourceName: 'B3 Proventos a Receber',
      sourceReference: 'B3-REF-1',
      observedAt: '2026-04-03T10:00:00Z',
    },
  };
}

describe('APP-26B — Income Domain & Aggregation Foundation (Scenarios A–P + API + Integrity)', () => {
  it('Scenarios A & B — Provisioned dividend (50) transitions to PAID linked to paidTransactionId with ZERO double count', () => {
    const idKey = buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      incomeType: 'DIVIDEND',
      entitlementDate: '2026-04-02',
      sourceIdentity: 'B3-ITSA4-APR',
    });

    // Scenario A: PAYABLE (100 * 0.50 = 50)
    const rev1 = makeRev({
      id: 'rev-a-1',
      identityKey: idKey,
      revisionNumber: 1,
      status: 'PAYABLE',
      eligibleQuantity: '100',
      amountPerUnit: '0.50',
      grossAmount: '50',
      netAmount: '50',
    });

    const beforeEvents = projectCanonicalIncomeEvents({ revisions: [rev1] });
    const beforeAgg = aggregatePortfolioIncome({
      events: beforeEvents,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });
    expect(beforeAgg.receivableBalance.netTotal).toBe('50');
    expect(beforeAgg.summary.monthProvisioned.netTotal).toBe('50');
    expect(beforeAgg.summary.monthReceived.netTotal).toBe('0');

    // Scenario B: Transitions to PAID with paidTransactionId + matching legacy ledger row
    const rev2 = makeRev({
      id: 'rev-a-2',
      identityKey: idKey,
      revisionNumber: 2,
      status: 'PAID',
      paidTransactionId: 'tx-paid-50',
      eligibleQuantity: '100',
      amountPerUnit: '0.50',
      grossAmount: '50',
      netAmount: '50',
    });
    const legacyPaid: LegacyPaidIncomeTransactionInput = {
      transactionId: 'tx-paid-50',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      ticker: 'ITSA4',
      type: 'DIVIDEND',
      tradeDate: '2026-04-20',
      grossAmount: '50',
      withholdingTax: null,
      currency: 'BRL',
      source: 'B3',
      createdAt: '2026-04-20T12:00:00Z',
    };

    const afterEvents = projectCanonicalIncomeEvents({
      revisions: [rev1, rev2],
      legacyPaidTransactions: [legacyPaid],
    });
    const afterAgg = aggregatePortfolioIncome({
      events: afterEvents,
      referenceDate: '2026-04-25',
      scopeCurrency: 'BRL',
    });
    expect(afterEvents).toHaveLength(1); // ZERO double count!
    expect(afterAgg.receivableBalance.netTotal).toBe('0');
    expect(afterAgg.summary.monthProvisioned.netTotal).toBe('0');
    expect(afterAgg.summary.monthReceived.netTotal).toBe('50');
    expect(afterAgg.summary.ytdReceived.netTotal).toBe('50');
  });

  it('Scenarios C & D — JCP (200 gross / 30 IR / 170 net) and FII income exact; ANNOUNCED fail-closed', () => {
    const jcpAmounts = computeIncomeAmounts({
      eligibleQuantity: '200',
      amountPerUnit: '1.00',
      withholdingTax: '30',
      currency: 'BRL',
    });
    expect(jcpAmounts).toEqual({ grossAmount: '200', withholdingTax: '30', netAmount: '170' });

    // No implied withholding when null
    const noTax = computeIncomeAmounts({ grossAmount: '200', withholdingTax: null, currency: 'BRL' });
    expect(noTax).toEqual({ grossAmount: '200', withholdingTax: null, netAmount: '200' });

    const revs = [
      makeRev({
        id: 'rev-jcp',
        assetId: ASSET_BBAS3,
        ticker: 'BBAS3',
        incomeType: 'JCP',
        status: 'PAID',
        paymentDate: '2026-02-20',
        eligibleQuantity: '200',
        amountPerUnit: '1.00',
        grossAmount: '200',
        withholdingTax: '30',
        netAmount: '170',
      }),
      makeRev({
        id: 'rev-fii',
        assetId: ASSET_HGLG11,
        ticker: 'HGLG11',
        incomeType: 'FII_INCOME',
        status: 'PAID',
        paymentDate: '2026-03-14',
        eligibleQuantity: '100',
        amountPerUnit: '1.20',
        grossAmount: '120',
        withholdingTax: null,
        netAmount: '120',
      }),
      makeRev({
        id: 'rev-announced',
        status: 'ANNOUNCED',
        paymentDate: '2026-05-10',
        grossAmount: '999',
        netAmount: '999',
      }),
    ];

    const events = projectCanonicalIncomeEvents({ revisions: revs });
    const agg = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-03-31',
      scopeCurrency: 'BRL',
    });
    expect(agg.byIncomeType.jcpGross).toBe('200');
    expect(agg.byIncomeType.jcpTax).toBe('30');
    expect(agg.byIncomeType.jcpNet).toBe('170');
    expect(agg.byIncomeType.fiiIncome).toBe('120');
    expect(agg.summary.ytdReceived.netTotal).toBe('290');
    expect(agg.receivableBalance.netTotal).toBe('0'); // ANNOUNCED fail-closed!
  });

  it('Scenarios E, F, G, H — Unknown paymentDate, paymentDate revision, amount revision, duplicate import idempotency', () => {
    const idKey = buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      incomeType: 'DIVIDEND',
      entitlementDate: '2026-04-02',
      sourceIdentity: 'CORP-EVENT-REV',
    });

    // Scenario F + G: paymentDate changes 2026-04-20 -> 2026-05-05, amount revised 50 -> 55
    const r1 = makeRev({
      id: 'r1',
      identityKey: idKey,
      revisionNumber: 1,
      paymentDate: '2026-04-20',
      eligibleQuantity: '100',
      amountPerUnit: '0.50',
      grossAmount: '50',
      netAmount: '50',
    });
    const r2 = makeRev({
      id: 'r2',
      identityKey: idKey,
      revisionNumber: 2,
      paymentDate: '2026-05-05',
      eligibleQuantity: '100',
      amountPerUnit: '0.55',
      grossAmount: '55',
      netAmount: '55',
    });
    // Scenario E: confirmed entitlement with paymentDate = null
    const rUnknown = makeRev({
      id: 'r-unk',
      assetId: ASSET_BBAS3,
      ticker: 'BBAS3',
      status: 'ENTITLED',
      paymentDate: null,
      eligibleQuantity: '200',
      amountPerUnit: '0.25',
      grossAmount: '50',
      netAmount: '50',
    });

    // Scenario H: duplicate of r2 passed again
    const projected = projectCanonicalIncomeEvents({ revisions: [r1, r2, r2, rUnknown] });
    expect(projected).toHaveLength(2);

    const agg = aggregatePortfolioIncome({
      events: projected,
      referenceDate: '2026-04-15',
      scopeCurrency: 'BRL',
    });
    // Revised event moved from April to May with net=55
    expect(agg.monthlySeries[3]!.provisionedNet).toBe('0'); // April = 0
    expect(agg.monthlySeries[4]!.provisionedNet).toBe('55'); // May = 55
    // Unknown payment date NOT forced into any month; lives in upcoming.paymentDateUnknown
    expect(agg.upcoming.paymentDateUnknown).toHaveLength(1);
    expect(agg.upcoming.paymentDateUnknown[0]!.paymentDateClassification).toBe(
      'CONFIRMED_PAYMENT_DATE_UNKNOWN',
    );
    expect(agg.receivableBalance.netTotal).toBe('105'); // 55 + 50
    expect(computeReceivableBalance(projected, 'BRL').unknownPaymentDateNet).toBe('50');
  });

  it('APP-26E-HV01-R1 — upcoming temporal partition: future (>= ref) vs past-due unconfirmed (< ref), server nets, today inclusive', () => {
    const past = makeRev({
      id: 'r-past',
      identityKey: 'INC:pastdue1',
      status: 'PAYABLE',
      paymentDate: '2026-12-07',
      grossAmount: '56.68',
      netAmount: '56.68',
      provenance: { sourceType: 'XP_FILE', sourceName: 'XP PDF', sourceReference: 'XP_PROV:X:ISAE4:JCP:2026-12-07:56.68:T1', observedAt: '2026-11-30T10:00:00Z' },
    });
    const today = makeRev({
      id: 'r-today',
      identityKey: 'INC:today1',
      status: 'PAYABLE',
      paymentDate: '2026-12-19',
      grossAmount: '10.00',
      netAmount: '10.00',
      provenance: { sourceType: 'XP_FILE', sourceName: 'XP PDF', sourceReference: 'XP_PROV:X:AAA:DIVIDEND:2026-12-19:10.00:T1', observedAt: '2026-11-30T10:00:00Z' },
    });
    const future = makeRev({
      id: 'r-future',
      identityKey: 'INC:future1',
      status: 'PAYABLE',
      paymentDate: '2026-12-21',
      grossAmount: '94.31',
      netAmount: '94.31',
      provenance: { sourceType: 'XP_FILE', sourceName: 'XP PDF', sourceReference: 'XP_PROV:X:PETR4:DIVIDEND:2026-12-21:94.31:T1', observedAt: '2026-11-30T10:00:00Z' },
    });
    const noDate = makeRev({
      id: 'r-nodate',
      identityKey: 'INC:nodate1',
      status: 'ENTITLED',
      paymentDate: null,
      grossAmount: '58.50',
      netAmount: '58.50',
    });
    const projected = projectCanonicalIncomeEvents({ revisions: [future, past, today, noDate] });
    const agg = aggregatePortfolioIncome({ events: projected, referenceDate: '2026-12-19', scopeCurrency: 'BRL' });

    // Legacy `dated` contract preserved (all PAYABLE dated, 3 events).
    expect(agg.upcoming.dated).toHaveLength(3);
    expect(agg.upcoming.paymentDateUnknown).toHaveLength(1);
    // Partition: today counts as future-dated (paymentDate >= referenceDate).
    expect(agg.upcoming.futureDated.map((e) => e.identityKey)).toEqual(['INC:today1', 'INC:future1']);
    expect(agg.upcoming.pastDueUnconfirmed.map((e) => e.identityKey)).toEqual(['INC:pastdue1']);
    // Past-due event is NOT reclassified as paid/received.
    expect(agg.upcoming.pastDueUnconfirmed[0]!.status).toBe('PAYABLE');
    // Server-side exact decimal nets; partition reconciles with receivable balance.
    expect(agg.upcoming.futureDatedNetTotal).toBe('104.31');
    expect(agg.upcoming.pastDueUnconfirmedNetTotal).toBe('56.68');
    expect(agg.receivableBalance.netTotal).toBe('219.49'); // 104.31 + 56.68 + 58.50
    expect(agg.receivableBalance.unknownPaymentDateNet).toBe('58.5');
  });

  it('Scenarios I, J, K — Historical recordDate qty (NOT current qty), SPLIT, and unknown-cost OPENING_POSITION (FESA4)', () => {
    const txs = [
      TransactionFactory.createOpeningPosition({
        id: '00000000-0000-4000-8000-000000000201',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '400',
        totalCost: null, // unknown cost!
        currency: 'BRL',
        reconstructionBoundaryDate: '2019-12-31',
      }),
      TransactionFactory.createSell({
        id: '00000000-0000-4000-8000-000000000202',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '100',
        unitPrice: '23',
        currency: 'BRL',
        tradeDate: '2021-02-08',
      }),
      TransactionFactory.createSplit({
        id: '00000000-0000-4000-8000-000000000203',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        type: 'SPLIT',
        factor: '4',
        currency: 'BRL',
        tradeDate: '2024-01-24',
      }),
      TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000204',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '300',
        unitPrice: '7',
        currency: 'BRL',
        tradeDate: '2025-12-17',
      }),
    ];

    // Pre-split record date: 300 (NOT current 1500!)
    const preSplit = resolveHistoricalEligibleQuantity({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2024-01-23',
    });
    expect(preSplit.eligibleQuantity).toBe('300');
    expect(preSplit.hasEntitlement).toBe(true);
    expect(preSplit.costBasisStatus).toBe('INCOMPLETE');

    // Post-split, pre-2025-buy: 1200 (NOT current 1500!)
    const postSplit = resolveHistoricalEligibleQuantity({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2024-06-15',
    });
    expect(postSplit.eligibleQuantity).toBe('1200');
    expect(postSplit.costBasisStatus).toBe('INCOMPLETE');

    // Post-2025-buy: 1500
    const current = resolveHistoricalEligibleQuantity({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2026-01-15',
    });
    expect(current.eligibleQuantity).toBe('1500');
  });

  it('Scenarios L, M, N, O, P + Decimal — BRL/USD isolation, PARTIAL/INSUFFICIENT_DATA, TTM, YoY, zero denominator, zero float drift', () => {
    const revs = [
      // Outside TTM for 2026-04 (2025-02 -> outside 2025-05..2026-04, inside 2025 YTD)
      makeRev({
        id: 'r-2025-02',
        status: 'PAID',
        paymentDate: '2025-02-15',
        eligibleQuantity: '100',
        amountPerUnit: '1.00',
        grossAmount: '100',
        netAmount: '100',
      }),
      // Inside TTM (2025-06)
      makeRev({
        id: 'r-2025-06',
        status: 'PAID',
        paymentDate: '2025-06-15',
        eligibleQuantity: '100',
        amountPerUnit: '1.20',
        grossAmount: '120',
        netAmount: '120',
      }),
      // 2026-01 (0.1) + 2026-02 (0.2) -> Decimal exact 0.3, plus 119.7 -> exact 120
      makeRev({
        id: 'r-2026-01a',
        status: 'PAID',
        paymentDate: '2026-01-10',
        eligibleQuantity: null,
        amountPerUnit: null,
        grossAmount: '0.1',
        netAmount: '0.1',
      }),
      makeRev({
        id: 'r-2026-01b',
        status: 'PAID',
        paymentDate: '2026-01-20',
        eligibleQuantity: null,
        amountPerUnit: null,
        grossAmount: '0.2',
        netAmount: '0.2',
      }),
      makeRev({
        id: 'r-2026-02',
        status: 'PAID',
        paymentDate: '2026-02-20',
        eligibleQuantity: null,
        amountPerUnit: null,
        grossAmount: '119.7',
        netAmount: '119.7',
      }),
      // USD event (MUST be excluded from BRL)
      makeRev({
        id: 'r-usd',
        accountId: ACCOUNT_USD,
        assetId: ASSET_CRM,
        ticker: 'CRM',
        status: 'PAID',
        currency: 'USD',
        paymentDate: '2026-02-15',
        eligibleQuantity: null,
        amountPerUnit: null,
        grossAmount: '500',
        withholdingTax: '150',
        netAmount: '350',
      }),
    ];

    const events = projectCanonicalIncomeEvents({ revisions: revs });

    // Complete years: TTM = 120 (2025-06) + 0.3 (2026-01) + 119.7 (2026-02) = 240 exact!
    const aggComplete = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'COMPLETE', 2026: 'COMPLETE' },
    });
    expect(aggComplete.excludedForeignEventsCount).toBe(1);
    expect(aggComplete.excludedCurrencies).toEqual(['USD']);
    expect(aggComplete.monthlySeries[0]!.receivedNet).toBe('0.3'); // exact Decimal (no 0.30000000000000004)
    expect(aggComplete.summary.ytdReceived.netTotal).toBe('120');
    expect(aggComplete.summary.trailing12Months.netIncome).toBe('240');
    expect(aggComplete.summary.trailing12Months.monthlyAverageNet).toBe('20.00');
    // YTD YoY: 2026 YTD (120) vs 2025 YTD (100) => +20.00%
    expect(aggComplete.comparatives.ytdYoY.comparable).toBe(true);
    expect(aggComplete.comparatives.ytdYoY.deltaPercent).toBe('20.00');
    // Zero denominator guard on MoM (2026-04=0 vs 2026-03=0)
    expect(aggComplete.comparatives.monthOverMonth.comparable).toBe(false);
    expect(aggComplete.comparatives.monthOverMonth.deltaPercent).toBeNull();

    // Scenario M: PARTIAL prior year suppresses YoY percentage
    const aggPartial = aggregatePortfolioIncome({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'PARTIAL', 2026: 'COMPLETE' },
    });
    expect(aggPartial.comparatives.ytdYoY.dataQuality).toBe('PARTIAL');
    expect(aggPartial.comparatives.ytdYoY.comparable).toBe(false);
    expect(aggPartial.comparatives.ytdYoY.deltaPercent).toBeNull();

    // Empty BRL history -> INSUFFICIENT_DATA, monthlyAverage12m = null
    const aggEmpty = aggregatePortfolioIncome({
      events: [],
      referenceDate: '2026-12-14',
      scopeCurrency: 'BRL',
    });
    expect(aggEmpty.summary.dataQuality).toBe('INSUFFICIENT_DATA');
    expect(aggEmpty.summary.monthlyAverage12m).toBeNull();
  });

  it('API Read Models — GetCanonicalIncomeUseCase serves summary, monthly, upcoming, and paginated history', async () => {
    const rev = makeRev({
      id: 'api-rev-1',
      status: 'PAYABLE',
      paymentDate: '2026-05-15',
      eligibleQuantity: '100',
      amountPerUnit: '0.50',
      grossAmount: '50',
      netAmount: '50',
    });
    const useCase = new GetCanonicalIncomeUseCase(
      { findByIdAndUserId: async () => ({ id: PORTFOLIO_ID, userId: 'u1' }) } as never,
      { findByPortfolioId: async () => [] } as never,
      {
        findByPortfolioId: async () => [
          {
            ...rev,
            declaredDate: rev.declaredDate ?? null,
            recordDate: rev.recordDate ?? null,
            exDate: rev.exDate ?? null,
            paymentDate: rev.paymentDate ?? null,
            eligibleQuantity: rev.eligibleQuantity ?? null,
            amountPerUnit: rev.amountPerUnit ?? null,
            withholdingTax: rev.withholdingTax ?? null,
            paidTransactionId: rev.paidTransactionId ?? null,
            sourceType: rev.provenance.sourceType,
            sourceName: rev.provenance.sourceName,
            sourceReference: rev.provenance.sourceReference ?? null,
            externalId: rev.provenance.externalId ?? null,
            observedAt: rev.provenance.observedAt,
            metadata: rev.provenance.metadata ?? null,
            createdAt: '2026-04-03T10:00:00Z',
          },
        ],
      } as never,
      { findByIds: async () => [{ id: ASSET_ITSA4, ticker: 'ITSA4' }] } as never,
    );

    const agg = await useCase.getAggregation({
      portfolioId: PORTFOLIO_ID,
      userId: 'u1',
      currency: 'BRL',
      referenceDate: '2026-05-01',
    });
    expect(agg.summary.monthProvisioned.netTotal).toBe('50');
    expect(agg.upcoming.dated).toHaveLength(1);
    expect(agg.monthlySeries[4]!.provisionedNet).toBe('50');

    const history = await useCase.getHistory({
      portfolioId: PORTFOLIO_ID,
      userId: 'u1',
      filter: { currency: 'BRL', status: 'PROVISIONED', limit: 10 },
    });
    expect(history.data).toHaveLength(1);
    expect(history.meta.hasMore).toBe(false);
    expect(filterAndPaginateIncomeHistory(agg.history, { status: 'RECEIVED' }).data).toHaveLength(0);
  });

  it('Persistence, Migration #64, Bundle Provenance & Owner DB Integrity Artifacts Validated', () => {
    const mig = JSON.parse(readFileSync('hv-logs/app-26b-income-foundation-migration.json', 'utf8'));
    const pers = JSON.parse(
      readFileSync('hv-logs/app-26b-income-persistence-validation.json', 'utf8'),
    );
    const owner = JSON.parse(readFileSync('hv-logs/app-26b-owner-db-integrity.json', 'utf8'));
    const api = JSON.parse(readFileSync('hv-logs/app-26b-income-api-validation.json', 'utf8'));

    expect(mig.migrationsBefore).toBe(63);
    expect(mig.migrationsAfter).toBe(64);
    expect(mig.additiveOnly).toBe(true);
    expect(mig.pilotBundleProvenance.app25aOverlayGuardPass).toBe(true);
    expect(mig.pilotBundleProvenance.incomeEngineMarkersPresent).toBe(true);

    expect(pers.appendOnlyRevisionsPersisted).toBe(3);
    expect(pers.afterPaidTransitionWithLegacyLedgerRow.doubleCountDetected).toBe(false);
    expect(pers.constraintsVerified.uniqueIdentityRevisionRejectedDuplicate).toBe(true);
    expect(pers.constraintsVerified.partialUniquePaidTxIdRejectedDuplicate).toBe(true);

    expect(owner.postBaseline.transactions).toBe(193);
    expect(owner.postBaseline.migrations).toBe(64);
    expect(owner.postBaseline.incomeEventRevisions).toBe(0);
    expect(owner.deltas.transactions).toBe(0);
    expect(owner.preR1aHashUnchanged).toBe(true);
    expect(owner.fesa4QuantityWithoutSplit).toBe('600');
    expect(owner.allClosedMatch).toBe(true);
    expect(owner.crmUsdDividendIntact).toBe(true);
    expect(owner.providerCalls).toBe(0);

    expect(api.ownerPortfolioBrlPreview.dataQuality).toBe('INSUFFICIENT_DATA');
    expect(api.ownerPortfolioBrlPreview.excludedForeignEventsCount).toBe(1);
    expect(api.ownerPortfolioUsdPreview.ytdReceivedNet).toBe('0.28');
  });
});
