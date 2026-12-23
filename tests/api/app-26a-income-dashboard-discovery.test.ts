import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  buildIncomeDashboardReference,
  buildIncomeEventIdentityKey,
  computeExactIncomeAmounts,
  resolveEligibleQuantityAtDate,
  type ReferenceIncomeEventInput,
} from '../../scripts/app-26a-income-dashboard-reference-model';

const currentStateArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-current-state.json', 'utf8'),
);
const dataCoverageArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-data-coverage.json', 'utf8'),
);
const domainContractArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-domain-contract.json', 'utf8'),
);
const referenceModelArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-reference-model.json', 'utf8'),
);
const uxContractArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-dashboard-ux-contract.json', 'utf8'),
);
const architectureOptionsArtifact = JSON.parse(
  readFileSync('hv-logs/app-26a-income-architecture-options.json', 'utf8'),
);

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ACCOUNT_USD = '73c72bd0-8e77-4e59-803d-930a6fc69b09';
const ASSET_ITSA4 = '11111111-1111-4111-8111-111111111111';
const ASSET_BBAS3 = '22222222-2222-4222-8222-222222222222';
const ASSET_HGLG11 = '33333333-3333-4333-8333-333333333333';
const ASSET_TAEE11 = '44444444-4444-4444-8444-444444444444';
const ASSET_FESA4 = '1ee41578-ed67-47f6-8721-53cb44f914fa';
const ASSET_CRM = '2c8e60fc-95e1-4b6f-a1e3-add5cda21c8b';

function makeReferenceFixture(): {
  events: ReferenceIncomeEventInput[];
  aprIdentityKey: string;
} {
  const aprIdentityKey = buildIncomeEventIdentityKey({
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_TAEE11,
    incomeType: 'DIVIDEND',
    entitlementDate: '2026-04-02',
    sourceIdentity: 'B3-TAEE11-2026-04',
  });

  const events: ReferenceIncomeEventInput[] = [
    // Prior year 2025 for YoY & TTM
    {
      eventId: 'evt-2025-01-div',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      ticker: 'ITSA4',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      recordDate: '2025-01-05',
      exDate: '2025-01-06',
      paymentDate: '2025-01-20',
      eligibleQuantity: '1000',
      amountPerShare: '0.08', // R$ 80
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2025-01-20T12:00:00Z',
        sourceIdentity: 'B3-ITSA4-2025-01',
      },
      paidTransactionId: 'tx-2025-01',
    },
    {
      eventId: 'evt-2025-03-fii',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_HGLG11,
      ticker: 'HGLG11',
      incomeType: 'FII_INCOME',
      status: 'PAID',
      recordDate: '2025-02-28',
      exDate: '2025-03-03',
      paymentDate: '2025-03-14',
      eligibleQuantity: '100',
      amountPerShare: '1.10', // R$ 110
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2025-03-14T12:00:00Z',
        sourceIdentity: 'B3-HGLG11-2025-03',
      },
      paidTransactionId: 'tx-2025-03',
    },
    {
      eventId: 'evt-2025-06-div',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      ticker: 'ITSA4',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      recordDate: '2025-06-02',
      exDate: '2025-06-03',
      paymentDate: '2025-06-20',
      eligibleQuantity: '1000',
      amountPerShare: '0.15', // R$ 150 (inside TTM for 2026-04)
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2025-06-20T12:00:00Z',
        sourceIdentity: 'B3-ITSA4-2025-06',
      },
      paidTransactionId: 'tx-2025-06',
    },
    // 2026 JAN: Dividend R$ 100 received
    {
      eventId: 'evt-2026-01-div',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      ticker: 'ITSA4',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      recordDate: '2026-01-05',
      exDate: '2026-01-06',
      paymentDate: '2026-01-20',
      eligibleQuantity: '1000',
      amountPerShare: '0.10',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-01-20T12:00:00Z',
        sourceIdentity: 'B3-ITSA4-2026-01',
      },
      paidTransactionId: 'tx-2026-01',
    },
    // 2026 FEB: JCP gross R$ 100, IR R$ 15, net R$ 85 received
    {
      eventId: 'evt-2026-02-jcp',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_BBAS3,
      ticker: 'BBAS3',
      incomeType: 'JCP',
      status: 'PAID',
      recordDate: '2026-02-02',
      exDate: '2026-02-03',
      paymentDate: '2026-02-20',
      eligibleQuantity: '200',
      amountPerShare: '0.50',
      withholdingTax: '15.00',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-02-20T12:00:00Z',
        sourceIdentity: 'B3-BBAS3-2026-02',
      },
      paidTransactionId: 'tx-2026-02',
    },
    // 2026 MAR: FII income R$ 120 received
    {
      eventId: 'evt-2026-03-fii',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_HGLG11,
      ticker: 'HGLG11',
      incomeType: 'FII_INCOME',
      status: 'PAID',
      recordDate: '2026-02-27',
      exDate: '2026-03-02',
      paymentDate: '2026-03-13',
      eligibleQuantity: '100',
      amountPerShare: '1.20',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-03-13T12:00:00Z',
        sourceIdentity: 'B3-HGLG11-2026-03',
      },
      paidTransactionId: 'tx-2026-03',
    },
    // 2026 APR: Provisioned dividend R$ 150
    {
      eventId: 'evt-2026-04-prov',
      identityKey: aprIdentityKey,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_TAEE11,
      ticker: 'TAEE11',
      incomeType: 'DIVIDEND',
      status: 'PAYABLE',
      declaredDate: '2026-03-25',
      recordDate: '2026-04-02',
      exDate: '2026-04-03',
      paymentDate: '2026-04-24',
      eligibleQuantity: '200',
      amountPerShare: '0.75',
      currency: 'BRL',
      source: 'B3_PROVENTOS',
      provenance: {
        sourceType: 'B3_PROVENTOS_IMPORT',
        sourceName: 'B3 Proventos a Receber',
        observedAt: '2026-04-03T09:00:00Z',
        officialEventRef: 'B3-TAEE11-2026-04',
        sourceIdentity: 'B3-TAEE11-2026-04',
      },
      revision: 1,
    },
  ];

  return { events, aprIdentityKey };
}

describe('APP-26A — Proventos Foundation & Monthly Income Dashboard Discovery', () => {
  it('160. RECEIVED — paid events are included in received totals and series', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    const jan = out.monthlySeries[0]!;
    expect(jan.competence).toBe('2026-01');
    expect(jan.received.dividendsGross).toBe('100');
    expect(jan.received.netTotal).toBe('100');
    expect(jan.provisioned.netTotal).toBe('0');
  });

  it('161. PROVISIONED — confirmed unpaid event included ONLY in provisioned; ANNOUNCED fail-closed; unknown paymentDate not forced into a month', () => {
    const { events } = makeReferenceFixture();
    const extraEvents: ReferenceIncomeEventInput[] = [
      ...events,
      // ANNOUNCED without entitlement must NOT be provisioned (fail-closed)
      {
        eventId: 'evt-announced-no-right',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_ITSA4,
        ticker: 'ITSA4',
        incomeType: 'DIVIDEND',
        status: 'ANNOUNCED',
        declaredDate: '2026-04-05',
        recordDate: '2026-04-20',
        paymentDate: '2026-05-15',
        grossAmount: '500',
        currency: 'BRL',
        source: 'NEWS',
        provenance: {
          sourceType: 'FUTURE_CORPORATE_PROVIDER',
          sourceName: 'RI Notice',
          observedAt: '2026-04-05T10:00:00Z',
          sourceIdentity: 'RI-ITSA4-ANNOUNCED',
        },
      },
      // Confirmed provisioned event with UNKNOWN payment date (like XP Indefinido)
      {
        eventId: 'evt-unknown-paydate',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_BBAS3,
        ticker: 'BBAS3',
        incomeType: 'DIVIDEND',
        status: 'ENTITLED',
        recordDate: '2026-03-30',
        paymentDate: null,
        eligibleQuantity: '200',
        amountPerShare: '0.25', // R$ 50
        currency: 'BRL',
        source: 'XP_STATEMENT',
        provenance: {
          sourceType: 'BROKER_STATEMENT',
          sourceName: 'XP PDF',
          observedAt: '2026-04-01T10:00:00Z',
          sourceIdentity: 'XP-BBAS3-INDEF',
        },
      },
    ];

    const out = buildIncomeDashboardReference({
      events: extraEvents,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    // APR provisioned = 150, NOT in received
    expect(out.summary.monthReceived.netTotal).toBe('0');
    expect(out.summary.monthProvisioned.netTotal).toBe('150');
    // YTD received = 100 + 85 + 120 = 305 (150 and 50 NOT included in received!)
    expect(out.summary.ytdReceived.netTotal).toBe('305');
    // Receivable balance = 150 (dated) + 50 (unknown paymentDate) = 200; ANNOUNCED 500 excluded!
    expect(out.receivableBalance.netTotal).toBe('200');
    expect(out.receivableBalance.datedCount).toBe(1);
    expect(out.receivableBalance.unknownPaymentDateCount).toBe(1);
    expect(out.receivableBalance.unknownPaymentDateNet).toBe('50');
    // Unknown payment date event is in upcomingCalendar.unknownPaymentDate, NOT forced into April
    expect(out.upcomingCalendar.unknownPaymentDate).toHaveLength(1);
    expect(out.upcomingCalendar.unknownPaymentDate[0]!.paymentDateClassification).toBe(
      'CONFIRMED_PAYMENT_DATE_UNKNOWN',
    );
  });

  it('162. NO DOUBLE COUNT — Provisioned -> Paid transition collapses via stable identityKey and re-import is idempotent', () => {
    const { events, aprIdentityKey } = makeReferenceFixture();

    const before = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });
    expect(before.receivableBalance.netTotal).toBe('150');
    expect(before.summary.ytdReceived.netTotal).toBe('305');

    const paidTransition: ReferenceIncomeEventInput = {
      eventId: 'evt-2026-04-paid',
      identityKey: aprIdentityKey,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_TAEE11,
      ticker: 'TAEE11',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      declaredDate: '2026-03-25',
      recordDate: '2026-04-02',
      exDate: '2026-04-03',
      paymentDate: '2026-04-24',
      eligibleQuantity: '200',
      amountPerShare: '0.75',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-04-24T12:00:00Z',
        officialEventRef: 'B3-TAEE11-2026-04',
        sourceIdentity: 'B3-TAEE11-2026-04',
      },
      revision: 2,
      paidTransactionId: 'tx-2026-04',
    };

    // Include duplicate of paidTransition to also verify idempotency
    const after = buildIncomeDashboardReference({
      events: [...events, paidTransition, paidTransition],
      referenceDate: '2026-04-25',
      scopeCurrency: 'BRL',
    });

    expect(after.receivableBalance.netTotal).toBe('0');
    expect(after.summary.monthProvisioned.netTotal).toBe('0');
    expect(after.summary.monthReceived.netTotal).toBe('150');
    expect(after.summary.ytdReceived.netTotal).toBe('455'); // 305 + 150, zero double count
    expect(after.canonicalEventsCount).toBe(before.canonicalEventsCount);
  });

  it('163. JCP — gross, withholding tax, and net are exact; no implied withholding when absent', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    const feb = out.monthlySeries[1]!;
    expect(feb.competence).toBe('2026-02');
    expect(feb.received.jcpGross).toBe('100');
    expect(feb.received.jcpTax).toBe('15');
    expect(feb.received.jcpNet).toBe('85');
    expect(feb.received.netTotal).toBe('85');

    // No implied withholding when withholdingTax is null
    const noTax = computeExactIncomeAmounts({
      grossAmount: '100.00',
      withholdingTax: null,
      currency: 'BRL',
    });
    expect(noTax.grossAmount).toBe('100');
    expect(noTax.withholdingTax).toBeNull();
    expect(noTax.netAmount).toBe('100');
  });

  it('164. FII — FII income exact', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    const mar = out.monthlySeries[2]!;
    expect(mar.competence).toBe('2026-03');
    expect(mar.received.fiiIncome).toBe('120');
    expect(mar.received.taxTotal).toBe('0');
    expect(mar.received.netTotal).toBe('120');
  });

  it('165. MONTHLY — 12-month Jan..Dec aggregation exact', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    expect(out.monthlySeries).toHaveLength(12);
    expect(out.monthlySeries[0]!.received.netTotal).toBe('100');
    expect(out.monthlySeries[1]!.received.netTotal).toBe('85');
    expect(out.monthlySeries[2]!.received.netTotal).toBe('120');
    expect(out.monthlySeries[3]!.received.netTotal).toBe('0');
    expect(out.monthlySeries[3]!.provisioned.netTotal).toBe('150');
    expect(out.monthlySeries[3]!.confirmedTotalNet).toBe('150');
  });

  it('166. ANNUAL — YTD received exact (100 + 85 + 120 = 305 net, 320 gross, 15 tax)', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    expect(out.summary.ytdReceived.grossTotal).toBe('320');
    expect(out.summary.ytdReceived.taxTotal).toBe('15');
    expect(out.summary.ytdReceived.netTotal).toBe('305');
    expect(out.annualSummary.totalReceivedNet).toBe('305');
    expect(out.annualSummary.highestMonth).toEqual({ competence: '2026-03', netTotal: '120' });
    expect(out.annualSummary.lowestMonth).toEqual({ competence: '2026-02', netTotal: '85' });
  });

  it('167. TTM — Trailing 12 Months window exact (2025-05..2026-04)', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'COMPLETE', 2026: 'COMPLETE' },
    });

    // Inside 2025-05..2026-04: 2025-06 (150) + 2026-01 (100) + 2026-02 (85 net / 100 gross) + 2026-03 (120)
    // 2025-01 (80) and 2025-03 (110) are OUTSIDE the 12-month window!
    // Provisioned 2026-04 (150) is NOT received!
    expect(out.summary.trailing12Months.windowStart).toBe('2025-05');
    expect(out.summary.trailing12Months.windowEnd).toBe('2026-04');
    expect(out.summary.trailing12Months.grossIncome).toBe('470');
    expect(out.summary.trailing12Months.taxTotal).toBe('15');
    expect(out.summary.trailing12Months.netIncome).toBe('455');
    expect(out.summary.trailing12Months.monthlyAverageNet).toBe('37.92'); // 455 / 12 = 37.91666... -> 37.92
    expect(out.summary.trailing12Months.payingAssetsCount).toBe(3); // ITSA4, HGLG11, BBAS3
    expect(out.summary.trailing12Months.contributionByAsset[0]!.ticker).toBe('ITSA4'); // 250 / 455
  });

  it('168. YoY — YTD YoY and Same-Month YoY comparisons exact (received only)', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-03-31',
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'COMPLETE', 2026: 'COMPLETE' },
    });

    // YTD 2026 through Mar 31 = 305; YTD 2025 through Mar 31 = 80 + 110 = 190
    expect(out.comparatives.ytdYoY.comparable).toBe(true);
    expect(out.comparatives.ytdYoY.currentNet).toBe('305');
    expect(out.comparatives.ytdYoY.priorNet).toBe('190');
    expect(out.comparatives.ytdYoY.deltaNet).toBe('115');
    expect(out.comparatives.ytdYoY.deltaPercent).toBe('60.53'); // 115/190*100 = 60.5263...

    // Same month YoY: 2026-03 (120) vs 2025-03 (110)
    expect(out.comparatives.sameMonthYoY.comparable).toBe(true);
    expect(out.comparatives.sameMonthYoY.deltaNet).toBe('10');
    expect(out.comparatives.sameMonthYoY.deltaPercent).toBe('9.09'); // 10/110*100 = 9.0909...

    // MoM: 2026-03 (120) vs 2026-02 (85)
    expect(out.comparatives.monthOverMonth.comparable).toBe(true);
    expect(out.comparatives.monthOverMonth.deltaNet).toBe('35');
  });

  it('169. MISSING HISTORY — quality becomes PARTIAL and suppresses misleading growth percentage', () => {
    const { events } = makeReferenceFixture();
    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-03-31',
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'PARTIAL', 2026: 'COMPLETE' },
    });

    expect(out.comparatives.ytdYoY.dataQuality).toBe('PARTIAL');
    expect(out.comparatives.ytdYoY.comparable).toBe(false);
    expect(out.comparatives.ytdYoY.deltaPercent).toBeNull();
    expect(out.summary.trailing12Months.dataQuality).toBe('PARTIAL');
  });

  it('170. ELIGIBLE QTY — uses entitlement-date quantity (NOT current quantity), including SPLIT and unknown-cost OPENING_POSITION (FESA4)', () => {
    // FESA4 scenario: OPENING_POSITION 100 (unknown cost) at 2019-12-31,
    // BUY 200 on 2024-01-10 -> qty 300,
    // SPLIT 4:1 on 2024-05-01 -> qty 1200,
    // BUY 300 on 2025-02-01 -> current qty 1500.
    const txs = [
      TransactionFactory.createOpeningPosition({
        id: '00000000-0000-4000-8000-000000000101',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '100',
        totalCost: null, // unknown cost!
        currency: 'BRL',
        reconstructionBoundaryDate: '2019-12-31',
      }),
      TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000102',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '200',
        unitPrice: '40.00',
        currency: 'BRL',
        tradeDate: '2024-01-10',
      }),
      TransactionFactory.createSplit({
        id: '00000000-0000-4000-8000-000000000103',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        type: 'SPLIT',
        factor: '4',
        currency: 'BRL',
        tradeDate: '2024-05-01',
      }),
      TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000104',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '300',
        unitPrice: '5.50',
        currency: 'BRL',
        tradeDate: '2025-02-01',
      }),
    ];

    // Pre-split record date: 2024-03-15 -> MUST be 300 (not current 1500!)
    const preSplit = resolveEligibleQuantityAtDate({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2024-03-15',
    });
    expect(preSplit.quantity).toBe('300');
    expect(preSplit.costBasisStatus).toBe('INCOMPLETE'); // unknown cost does NOT block entitlement!

    // Post-split, pre-2025-buy record date: 2024-06-15 -> MUST be 1200 (not current 1500!)
    const postSplit = resolveEligibleQuantityAtDate({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2024-06-15',
    });
    expect(postSplit.quantity).toBe('1200');
    expect(postSplit.costBasisStatus).toBe('INCOMPLETE');

    // Current date: 2026-01-01 -> 1500
    const current = resolveEligibleQuantityAtDate({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2026-01-01',
    });
    expect(current.quantity).toBe('1500');
  });

  it('171. DECIMAL — zero floating-point drift across fractional amounts and sums', () => {
    const events: ReferenceIncomeEventInput[] = [
      {
        eventId: 'evt-dec-1',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_ITSA4,
        ticker: 'ITSA4',
        incomeType: 'DIVIDEND',
        status: 'PAID',
        paymentDate: '2026-01-10',
        eligibleQuantity: '3',
        amountPerShare: '0.1', // 0.3
        currency: 'BRL',
        source: 'B3',
        provenance: {
          sourceType: 'LEDGER_TRANSACTION',
          sourceName: 'Ledger',
          observedAt: '2026-01-10T12:00:00Z',
          sourceIdentity: 'DEC-1',
        },
      },
      {
        eventId: 'evt-dec-2',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_ITSA4,
        ticker: 'ITSA4',
        incomeType: 'DIVIDEND',
        status: 'PAID',
        paymentDate: '2026-01-15',
        grossAmount: '0.1',
        currency: 'BRL',
        source: 'B3',
        provenance: {
          sourceType: 'LEDGER_TRANSACTION',
          sourceName: 'Ledger',
          observedAt: '2026-01-15T12:00:00Z',
          sourceIdentity: 'DEC-2',
        },
      },
      {
        eventId: 'evt-dec-3',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_ITSA4,
        ticker: 'ITSA4',
        incomeType: 'DIVIDEND',
        status: 'PAID',
        paymentDate: '2026-01-20',
        grossAmount: '0.2',
        currency: 'BRL',
        source: 'B3',
        provenance: {
          sourceType: 'LEDGER_TRANSACTION',
          sourceName: 'Ledger',
          observedAt: '2026-01-20T12:00:00Z',
          sourceIdentity: 'DEC-3',
        },
      },
    ];

    const out = buildIncomeDashboardReference({
      events,
      referenceDate: '2026-01-31',
      scopeCurrency: 'BRL',
    });

    // JS float would produce 0.6000000000000001; Decimal.js produces exact '0.6'
    expect(out.summary.monthReceived.netTotal).toBe('0.6');
  });

  it('172. INTERNATIONAL — USD events strictly excluded from BRL domestic aggregate', () => {
    const { events } = makeReferenceFixture();
    const withUsd: ReferenceIncomeEventInput[] = [
      ...events,
      {
        eventId: 'evt-usd-crm',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_USD,
        assetId: ASSET_CRM,
        ticker: 'CRM',
        incomeType: 'DIVIDEND',
        status: 'PAID',
        paymentDate: '2026-01-25',
        grossAmount: '1000.00',
        withholdingTax: '300.00',
        currency: 'USD',
        source: 'CSV',
        provenance: {
          sourceType: 'BROKER_STATEMENT',
          sourceName: 'Avenue',
          observedAt: '2026-01-25T12:00:00Z',
          sourceIdentity: 'AVENUE-CRM-USD',
        },
      },
    ];

    const brlOut = buildIncomeDashboardReference({
      events: withUsd,
      referenceDate: '2026-04-10',
      scopeCurrency: 'BRL',
    });

    expect(brlOut.excludedForeignEventsCount).toBe(1);
    expect(brlOut.excludedCurrencies).toEqual(['USD']);
    // BRL totals completely unaffected by USD 1000 dividend
    expect(brlOut.summary.ytdReceived.netTotal).toBe('305');
  });

  it('173. OWNER DB & ARTIFACTS — zero mutation baseline validated and all 6 JSON artifacts conform', () => {
    expect(currentStateArtifact.providerCalls).toBe(0);
    expect(dataCoverageArtifact.providerCalls).toBe(0);
    expect(dataCoverageArtifact.readOnlyAudit).toBe(true);
    expect(dataCoverageArtifact.baseline.totalTransactions).toBe(172);
    expect(dataCoverageArtifact.baseline.totalIncomeEvents).toBe(1);
    expect(dataCoverageArtifact.coverageAssessment.brlIncomeEventsCount).toBe(0);
    expect(dataCoverageArtifact.coverageAssessment.usdIncomeEventsCount).toBe(1);
    expect(dataCoverageArtifact.coverageAssessment.canAutoProvisionWithoutExternalProvider).toBe(
      false,
    );
    expect(domainContractArtifact.mvpScope.currency).toBe('BRL');
    expect(referenceModelArtifact.afterTransition.doubleCountDetected).toBe(false);
    expect(uxContractArtifact.yieldMetricsPolicy.yocIncludedInMvp).toBe(false);
    expect(architectureOptionsArtifact.selectedOption).toBe('OPTION_C');
  });
});
