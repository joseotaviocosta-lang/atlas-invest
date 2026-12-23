import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  buildIncomeEventIdentityKey,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';
import {
  reconcileProviderObservation,
  simulateProviderSyncDryRun,
  type ProviderIncomeObservation,
} from '../../scripts/app-26d-income-provider-reference-model';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ASSET_PETR4 = '11111111-1111-4111-8111-111111111111';
const ASSET_FESA4 = '1ee41578-ed67-47f6-8721-53cb44f914fa';
const ASSET_ITSA4 = '22222222-2222-4222-8222-222222222222';
const ASSET_VALE3 = '33333333-3333-4333-8333-333333333333';

const ASSETS_MAP = new Map<string, string>([
  ['PETR4', ASSET_PETR4],
  ['FESA4', ASSET_FESA4],
  ['ITSA4', ASSET_ITSA4],
  ['VALE3', ASSET_VALE3],
]);

const LEDGER_TXS = [
  // PETR4: 200 shares owned since 2025-01-10
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000401',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_PETR4,
    quantity: '200',
    unitPrice: '35',
    currency: 'BRL',
    tradeDate: '2025-01-10',
  }),
  // FESA4: Opening 400 (unknown cost!) on 2019-12-31, SELL 100 on 2021-02-08, BUY 300 on 2025-12-17 -> 300 before Dec/2025, 600 after!
  TransactionFactory.createOpeningPosition({
    id: '00000000-0000-4000-8000-000000000402',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '400',
    totalCost: null,
    currency: 'BRL',
    reconstructionBoundaryDate: '2019-12-31',
  }),
  TransactionFactory.createSell({
    id: '00000000-0000-4000-8000-000000000403',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '100',
    unitPrice: '23',
    currency: 'BRL',
    tradeDate: '2021-02-08',
  }),
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000404',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '300',
    unitPrice: '7',
    currency: 'BRL',
    tradeDate: '2025-12-17',
  }),
  // ITSA4: 1000 shares owned since 2025-05-01
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000405',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_ITSA4,
    quantity: '1000',
    unitPrice: '10',
    currency: 'BRL',
    tradeDate: '2025-05-01',
  }),
];

function makeExisting(overrides: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
  const idKey =
    overrides.identityKey ??
    buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: overrides.assetId ?? ASSET_PETR4,
      incomeType: overrides.incomeType ?? 'DIVIDEND',
      entitlementDate: overrides.recordDate ?? overrides.paymentDate ?? '2026-11-20',
      sourceIdentity: overrides.id ?? 'XP-1',
    });
  return {
    id: overrides.id ?? 'rev-1',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: overrides.assetId ?? ASSET_PETR4,
    ticker: overrides.ticker ?? 'PETR4',
    identityKey: idKey,
    revisionNumber: overrides.revisionNumber ?? 1,
    incomeType: overrides.incomeType ?? 'DIVIDEND',
    status: overrides.status ?? 'PAYABLE',
    currency: 'BRL',
    recordDate: overrides.recordDate ?? '2026-11-20',
    paymentDate: overrides.paymentDate !== undefined ? overrides.paymentDate : '2026-12-21',
    eligibleQuantity: overrides.eligibleQuantity ?? '200',
    amountPerUnit: overrides.amountPerUnit ?? '0.47155',
    grossAmount: overrides.grossAmount ?? '94.31',
    withholdingTax: null,
    netAmount: overrides.netAmount ?? '94.31',
    provenance: overrides.provenance ?? {
      sourceType: 'XP_FILE',
      sourceName: 'XP Posição Consolidada',
      observedAt: '2026-11-30T23:59:59Z',
    },
  };
}

function makeObs(overrides: Partial<ProviderIncomeObservation>): ProviderIncomeObservation {
  return {
    provider: overrides.provider ?? 'B3_OFFICIAL_FEED',
    providerEventId: overrides.providerEventId ?? 'EVT-1',
    sourceClass: overrides.sourceClass ?? 'OFFICIAL_B3_PRIMARY',
    adapterVersion: 'V1',
    observedAt: '2026-12-01T10:00:00Z',
    ticker: overrides.ticker ?? 'PETR4',
    incomeType: overrides.incomeType ?? 'DIVIDEND',
    observationStatus: overrides.observationStatus ?? 'CONFIRMED',
    currency: overrides.currency ?? 'BRL',
    declaredDate: overrides.declaredDate ?? '2026-11-10',
    recordDate: overrides.recordDate !== undefined ? overrides.recordDate : '2026-11-20',
    exDate: overrides.exDate ?? '2026-11-21',
    paymentDate: overrides.paymentDate !== undefined ? overrides.paymentDate : '2026-12-21',
    amountPerUnit: overrides.amountPerUnit !== undefined ? overrides.amountPerUnit : '0.47155',
    grossAmount: overrides.grossAmount,
    withholdingTax: overrides.withholdingTax,
  };
}

describe('APP-26D — Confirmed Income Auto-Provisioning Provider Discovery & Reference Model (Cases A–P)', () => {
  const existingEvents = projectCanonicalIncomeEvents({
    revisions: [
      makeExisting({ id: 'xp-petr4', assetId: ASSET_PETR4, ticker: 'PETR4', recordDate: '2026-11-20', paymentDate: '2026-12-21', grossAmount: '94.31', netAmount: '94.31' }),
      // Two same-asset/same-type events on ITSA4 for Ambiguous Match test (Case F)
      makeExisting({ id: 'itsa-1', assetId: ASSET_ITSA4, ticker: 'ITSA4', recordDate: '2026-11-15', paymentDate: '2026-12-10', amountPerUnit: '0.10', grossAmount: '100', netAmount: '100' }),
      makeExisting({ id: 'itsa-2', assetId: ASSET_ITSA4, ticker: 'ITSA4', recordDate: '2026-11-15', paymentDate: '2026-12-20', amountPerUnit: '0.10', grossAmount: '100', netAmount: '100' }),
    ],
  });

  it('Cases A, B, C, I, J — Existing match (no duplicate), New confirmed, Announced-only (no holding), Duplicate poll, Unknown payment date', () => {
    // Case A & I: Identical existing event -> MATCHED_EXISTING_EVENT (delta = 0)
    const caseA = reconcileProviderObservation({
      observation: makeObs({ grossAmount: '94.31' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseA.decision).toBe('MATCHED_EXISTING_EVENT');
    expect(caseA.receivableDeltaNet).toBe('0');

    // Case B: Brand new confirmed event with proven entitlement
    const caseB = reconcileProviderObservation({
      observation: makeObs({ providerEventId: 'NEW-1', ticker: 'FESA4', recordDate: '2026-11-30', paymentDate: '2027-01-15', amountPerUnit: '0.25' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseB.decision).toBe('NEW_CONFIRMED_EVENT');
    expect(caseB.proposedStatus).toBe('PAYABLE');
    expect(caseB.eligibleQuantity).toBe('600');
    expect(caseB.proposedNetAmount).toBe('150'); // 600 * 0.25

    // Case C: New event, no holding (VALE3 = 0 qty) -> ANNOUNCED_ONLY
    const caseC = reconcileProviderObservation({
      observation: makeObs({ providerEventId: 'VALE-1', ticker: 'VALE3', recordDate: '2026-11-30', paymentDate: '2027-01-20', amountPerUnit: '1.50' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseC.decision).toBe('ANNOUNCED_ONLY');
    expect(caseC.receivableDeltaNet).toBe('0');

    // Case J: Unknown paymentDate (null) preserved without fabricating date
    const caseJ = reconcileProviderObservation({
      observation: makeObs({ providerEventId: 'UNK-1', ticker: 'FESA4', recordDate: '2026-11-30', paymentDate: null, amountPerUnit: '0.10' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseJ.decision).toBe('NEW_CONFIRMED_EVENT');
    expect(caseJ.proposedStatus).toBe('ENTITLED');
    expect(caseJ.proposedNetAmount).toBe('60');
  });

  it('Cases D, E, F, G, H, N — Date/Amount revisions, Ambiguous match, Source conflict, Unresolved asset, Append-only cancellation', () => {
    // Case D: Authoritative paymentDate change -> REVISION_REQUIRED on same identityKey
    const caseD = reconcileProviderObservation({
      observation: makeObs({ paymentDate: '2026-12-28', grossAmount: '94.31' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseD.decision).toBe('REVISION_REQUIRED');
    expect(caseD.matchedIdentityKey).toBe(caseD.proposedIdentityKey);

    // Case E: Authoritative amount correction -> REVISION_REQUIRED with exact delta
    const caseE = reconcileProviderObservation({
      observation: makeObs({ amountPerUnit: '0.50', grossAmount: '100.00' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseE.decision).toBe('REVISION_REQUIRED');
    expect(caseE.receivableDeltaNet).toBe('5.69'); // 100.00 - 94.31

    // Case F: Ambiguous match -> AMBIGUOUS_MATCH (fail-closed)
    const caseF = reconcileProviderObservation({
      observation: makeObs({ ticker: 'ITSA4', recordDate: '2026-11-15', paymentDate: '2026-12-15', amountPerUnit: '0.10' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseF.decision).toBe('AMBIGUOUS_MATCH');
    expect(caseF.receivableDeltaNet).toBe('0');

    // Case G: Lower-authority commercial provider disagrees with XP official -> SOURCE_CONFLICT
    const caseG = reconcileProviderObservation({
      observation: makeObs({ sourceClass: 'COMMERCIAL_MARKET_DATA', amountPerUnit: '0.50', grossAmount: '100.00' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseG.decision).toBe('SOURCE_CONFLICT');
    expect(caseG.receivableDeltaNet).toBe('0');

    // Case H: Unresolved ticker (SNAG13) -> UNRESOLVED_ASSET
    const caseH = reconcileProviderObservation({
      observation: makeObs({ ticker: 'SNAG13', incomeType: 'FII_INCOME', amountPerUnit: '0.10' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseH.decision).toBe('UNRESOLVED_ASSET');

    // Case N: Authoritative cancellation -> append-only CANCELLED revision (reduces receivable)
    const caseN = reconcileProviderObservation({
      observation: makeObs({ observationStatus: 'CANCELLED', grossAmount: '94.31' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseN.decision).toBe('REVISION_REQUIRED');
    expect(caseN.proposedStatus).toBe('CANCELLED');
    expect(caseN.receivableDeltaNet).toBe('-94.31');
  });

  it('Cases K, L, M, O, P — Historical eligibility (not current qty), Unknown cost FESA4, USD excluded, Negative amount rejected, Partial run + Anomaly guard', () => {
    // Cases K & L: FESA4 at 2025-11-30 had 300 shares (400 opening - 100 sell; BEFORE 2025-12-17 buy of 300!), with unknown cost!
    const caseKL = reconcileProviderObservation({
      observation: makeObs({ providerEventId: 'FESA-HIST', ticker: 'FESA4', recordDate: '2025-11-30', paymentDate: '2025-12-10', amountPerUnit: '1.00' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseKL.decision).toBe('NEW_CONFIRMED_EVENT');
    expect(caseKL.eligibleQuantity).toBe('300'); // NOT current 600!
    expect(caseKL.proposedNetAmount).toBe('300');

    // Case M: USD event excluded from BRL MVP
    const caseM = reconcileProviderObservation({
      observation: makeObs({ ticker: 'PETR4', currency: 'USD' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseM.decision).toBe('OUT_OF_SCOPE_CURRENCY');

    // Case O: Negative amount rejected fail-closed
    const caseO = reconcileProviderObservation({
      observation: makeObs({ amountPerUnit: '-0.50' }),
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
    });
    expect(caseO.decision).toBe('REJECTED_INVALID_OBSERVATION');

    // Case P: Partial provider failure + Anomaly spike guard in Dry-Run
    const dryRun = simulateProviderSyncDryRun({
      provider: 'SIM_PROVIDER',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existingEvents,
      fetchResult: {
        observations: [
          makeObs({ providerEventId: 'SPIKE', ticker: 'ITSA4', recordDate: '2026-11-30', paymentDate: '2027-01-10', amountPerUnit: '60.00' }), // 1000 * 60 = R$ 60.000!
        ],
        partialFailure: true,
        errors: [{ code: 'PARTIAL_PAGE_FAILURE', message: 'Page 2 timed out' }],
      },
      anomalySpikeThresholdBrl: '50000',
    });
    expect(dryRun.status).toBe('PARTIAL');
    expect(dryRun.providerCallsExecuted).toBe(0);
    expect(dryRun.projectedReceivableDeltaNet).toBe('60000');
    expect(dryRun.anomalyGuardsTriggered.length).toBeGreaterThan(0);
  });

  it('153, 161-162. Owner DB Integrity & 291-event reconciliation artifact proof (0 mutations, 0 live calls)', () => {
    const owner = JSON.parse(readFileSync('hv-logs/app-26d-owner-db-integrity.json', 'utf8'));
    const rec = JSON.parse(readFileSync('hv-logs/app-26d-provider-reconciliation-reference.json', 'utf8'));

    expect(owner.zeroOwnerDbMutation).toBe(true);
    expect(owner.providerCallsExecuted).toBe(0);
    expect(owner.post.transactions).toBe(193);
    expect(owner.post.migrations).toBe(64);
    expect(owner.post.incomeEventRevisions).toBe(291);
    expect(owner.post.fesa4QuantityWithoutSplit).toBe('600');
    expect(owner.post.allClosedMatch).toBe(true);

    expect(rec.existingCanonicalEventsAudited).toBe(291);
    expect(rec.dryRunReport.metrics.matched).toBe(1);
    expect(rec.dryRunReport.metrics.newEvents).toBe(1);
    expect(rec.dryRunReport.metrics.conflicts).toBe(1);
    expect(rec.dryRunReport.metrics.unresolved).toBe(1);
    expect(rec.dryRunReport.projectedReceivableDeltaNet).toBe('150'); // FESA4 600 * 0.25
  });
});
