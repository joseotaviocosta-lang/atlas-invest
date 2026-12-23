import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  buildIncomeEventIdentityKey,
  projectCanonicalIncomeEvents,
  reconcileProviderObservationAgainstCanonical,
  runProviderReconciliationDryRun,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';
import {
  BrapiIncomeProviderAdapter,
  mapBrapiLabelToIncomeType,
  normalizeBrapiDividendRow,
  redactProviderSecret,
} from '../../apps/api/src/infrastructure/income-providers/brapi-income.provider';
import { RunIncomeProviderDryRunUseCase } from '../../apps/api/src/application/portfolios/run-income-provider-dry-run.use-case';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ASSET_PETR4 = '11111111-1111-4111-8111-111111111111';
const ASSET_FESA4 = '1ee41578-ed67-47f6-8721-53cb44f914fa';
const ASSET_SNAG11 = '49c26b0b-4b89-4019-8d33-ff37ba7a84be';
const ASSET_ITSA4 = '22222222-2222-4222-8222-222222222222';
const ASSET_VALE3 = '33333333-3333-4333-8333-333333333333';

const ASSETS_MAP = new Map<string, string>([
  ['PETR4', ASSET_PETR4],
  ['FESA4', ASSET_FESA4],
  ['SNAG11', ASSET_SNAG11],
  ['ITSA4', ASSET_ITSA4],
  ['VALE3', ASSET_VALE3],
]);

const LEDGER_TXS = [
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000501',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_PETR4,
    quantity: '200',
    unitPrice: '35',
    currency: 'BRL',
    tradeDate: '2025-01-10',
  }),
  TransactionFactory.createOpeningPosition({
    id: '00000000-0000-4000-8000-000000000502',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '400',
    totalCost: null,
    currency: 'BRL',
    reconstructionBoundaryDate: '2019-12-31',
  }),
  TransactionFactory.createSell({
    id: '00000000-0000-4000-8000-000000000503',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '100',
    unitPrice: '23',
    currency: 'BRL',
    tradeDate: '2021-02-08',
  }),
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000504',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_FESA4,
    quantity: '300',
    unitPrice: '7',
    currency: 'BRL',
    tradeDate: '2025-12-17',
  }),
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000505',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_SNAG11,
    quantity: '1000',
    unitPrice: '10',
    currency: 'BRL',
    tradeDate: '2025-02-01',
  }),
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000506',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_ITSA4,
    quantity: '1000',
    unitPrice: '10',
    currency: 'BRL',
    tradeDate: '2025-05-01',
  }),
];

function makeCanonical(overrides: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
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
    revisionNumber: 1,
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
      sourceName: 'XP Official',
      observedAt: '2026-11-30T23:59:59Z',
    },
  };
}

describe('APP-26D-R1 — Confirmed Income Provider Adapter Foundation (brapi.dev + Migration #65 + Dry-Run)', () => {
  it('153-158, 173. Normalizes DIVIDENDO/JCP/RENDIMENTO, lastDatePrior->recordDate, rawRate only, paymentDate=null, and redacts tokens', () => {
    expect(mapBrapiLabelToIncomeType('DIVIDENDO')).toBe('DIVIDEND');
    expect(mapBrapiLabelToIncomeType('JCP')).toBe('JCP');
    expect(mapBrapiLabelToIncomeType('RENDIMENTO')).toBe('FII_INCOME');
    expect(mapBrapiLabelToIncomeType('AMORTIZAÇÃO')).toBe('UNSUPPORTED_INCOME_TYPE');

    const divObs = normalizeBrapiDividendRow({
      row: {
        symbol: 'PETR4',
        label: 'DIVIDENDO',
        lastDatePrior: '2026-11-20',
        paymentDate: '2026-12-21',
        approvedOn: '2026-11-10',
        rawRate: '0.47155',
        rate: '0.11111', // split-adjusted must NOT be used as rawRate!
      },
      observedAt: '2026-12-15T12:00:00Z',
    });
    expect(divObs.normalizedIncomeType).toBe('DIVIDEND');
    expect(divObs.recordDate).toBe('2026-11-20');
    expect(divObs.rawRate).toBe('0.47155');

    // Missing rawRate must NOT silently fall back to adjusted `rate`
    const adjustedOnly = normalizeBrapiDividendRow({
      row: { symbol: 'PETR4', label: 'DIVIDENDO', lastDatePrior: '2026-11-20', rate: '0.50' },
      observedAt: '2026-12-15T12:00:00Z',
    });
    expect(adjustedOnly.rawRate).toBeNull();

    // paymentDate null preserved
    const unknownDate = normalizeBrapiDividendRow({
      row: { symbol: 'SNAG11', label: 'RENDIMENTO', lastDatePrior: '2026-11-25', paymentDate: null, rawRate: '0.12' },
      observedAt: '2026-12-15T12:00:00Z',
    });
    expect(unknownDate.normalizedIncomeType).toBe('FII_INCOME');
    expect(unknownDate.paymentDate).toBeNull();

    // Token redaction
    const redacted = redactProviderSecret('Bearer my_secret_token_999 ?token=my_secret_token_999', 'my_secret_token_999');
    expect(redacted).not.toContain('my_secret_token_999');
    expect(redacted).toContain('[REDACTED]');
  });

  it('159-170. Reconciles existing match, new candidate, revision candidate, SOURCE_CONFLICT, AMBIGUOUS, UNRESOLVED, NO_ENTITLEMENT, FESA4 historical qty + unknown cost, USD, negative rate, and >R$50k anomaly', () => {
    const existing = projectCanonicalIncomeEvents({
      revisions: [
        makeCanonical({ id: 'xp-petr4', assetId: ASSET_PETR4, ticker: 'PETR4', recordDate: '2026-11-20', paymentDate: '2026-12-21', amountPerUnit: '0.47155', grossAmount: '94.31', netAmount: '94.31' }),
        makeCanonical({ id: 'prov-snag', assetId: ASSET_SNAG11, ticker: 'SNAG11', incomeType: 'FII_INCOME', recordDate: '2026-11-25', paymentDate: '2026-12-10', amountPerUnit: '0.10', grossAmount: '100', netAmount: '100', provenance: { sourceType: 'PROVIDER', sourceName: 'brapi.dev', observedAt: '2026-11-26T00:00:00Z' } }),
        makeCanonical({ id: 'amb-1', assetId: ASSET_ITSA4, ticker: 'ITSA4', recordDate: '2026-11-15', paymentDate: '2026-12-10', amountPerUnit: '0.10', grossAmount: '100', netAmount: '100' }),
        makeCanonical({ id: 'amb-2', assetId: ASSET_ITSA4, ticker: 'ITSA4', recordDate: '2026-11-15', paymentDate: '2026-12-20', amountPerUnit: '0.10', grossAmount: '100', netAmount: '100' }),
      ],
    });

    const runOne = (row: Parameters<typeof normalizeBrapiDividendRow>[0]['row']) =>
      reconcileProviderObservationAgainstCanonical({
        observation: normalizeBrapiDividendRow({ row, observedAt: '2026-12-15T12:00:00Z' }),
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        referenceDate: '2026-11-30',
        assetIdByTicker: ASSETS_MAP,
        ledgerTransactions: LEDGER_TXS,
        existingCanonicalEvents: existing,
      });

    // 159: Existing match (PETR4 200 * 0.47155 = 94.31) -> MATCHED_EXISTING_EVENT
    expect(runOne({ symbol: 'PETR4', label: 'DIVIDENDO', lastDatePrior: '2026-11-20', paymentDate: '2026-12-21', rawRate: '0.47155' }).outcome).toBe('MATCHED_EXISTING_EVENT');

    // 160 & 166 & 167: FESA4 historical qty on 2025-11-30 = 300 (NOT current 600!), unknown cost non-blocking
    const fesaHist = runOne({ symbol: 'FESA4', label: 'JCP', lastDatePrior: '2025-11-30', paymentDate: '2025-12-10', rawRate: '1.00' });
    expect(fesaHist.outcome).toBe('NEW_CONFIRMED_EVENT');
    expect(fesaHist.eligibleQuantity).toBe('300');
    expect(fesaHist.proposedNetAmount).toBe('300');

    // 161: Same-tier revision candidate (SNAG11 date shifted) -> REVISION_REQUIRED
    expect(runOne({ symbol: 'SNAG11', label: 'RENDIMENTO', lastDatePrior: '2026-11-25', paymentDate: '2026-12-15', rawRate: '0.10' }).outcome).toBe('REVISION_REQUIRED');

    // 162: Lower-tier brapi (50) disagrees with XP (80) on PETR4 -> SOURCE_CONFLICT fail-closed
    expect(runOne({ symbol: 'PETR4', label: 'DIVIDENDO', lastDatePrior: '2026-11-20', paymentDate: '2026-12-21', rawRate: '0.50' }).outcome).toBe('SOURCE_CONFLICT');

    // 163: Ambiguous match -> AMBIGUOUS_MATCH
    expect(runOne({ symbol: 'ITSA4', label: 'DIVIDENDO', lastDatePrior: '2026-11-15', paymentDate: '2026-12-15', rawRate: '0.10' }).outcome).toBe('AMBIGUOUS_MATCH');

    // 164: Unresolved ticker -> UNRESOLVED_ASSET
    expect(runOne({ symbol: 'SNAG13', label: 'RENDIMENTO', lastDatePrior: '2026-11-20', paymentDate: '2026-12-15', rawRate: '0.10' }).outcome).toBe('UNRESOLVED_ASSET');

    // 165: Zero holding (VALE3) -> NO_ENTITLEMENT
    const noEnt = runOne({ symbol: 'VALE3', label: 'DIVIDENDO', lastDatePrior: '2026-11-20', paymentDate: '2026-12-20', rawRate: '1.50' });
    expect(noEnt.outcome).toBe('NO_ENTITLEMENT');
    expect(noEnt.receivableDeltaNet).toBe('0');

    // 168: USD excluded
    expect(runOne({ symbol: 'PETR4', label: 'DIVIDENDO', currency: 'USD', lastDatePrior: '2026-11-20', paymentDate: '2026-12-21', rawRate: '0.50' }).outcome).toBe('INVALID_PROVIDER_EVENT');

    // 169: Negative rate rejected
    expect(runOne({ symbol: 'PETR4', label: 'DIVIDENDO', lastDatePrior: '2026-11-20', paymentDate: '2026-12-21', rawRate: '-0.50' }).outcome).toBe('INVALID_PROVIDER_EVENT');

    // 170: Anomaly spike > R$ 50.000 triggers ANOMALOUS_RECEIVABLE_DELTA
    const spikeObs = normalizeBrapiDividendRow({
      row: { symbol: 'SNAG11', label: 'RENDIMENTO', lastDatePrior: '2026-11-30', paymentDate: '2027-01-15', rawRate: '60.00' },
      observedAt: '2026-12-15T12:00:00Z',
    });
    const spikeRun = runProviderReconciliationDryRun({
      provider: 'brapi.dev',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      assetIdByTicker: ASSETS_MAP,
      ledgerTransactions: LEDGER_TXS,
      existingCanonicalEvents: existing,
      fetchResult: { observations: [spikeObs, spikeObs], partialFailure: false, errors: [], requestMetrics: [] },
    });
    expect(spikeRun.counts.fetched).toBe(2);
    expect(spikeRun.counts.normalized).toBe(1); // duplicate poll deduped!
    expect(spikeRun.status).toBe('PARTIAL');
    expect(spikeRun.anomalyFlags[0]).toContain('ANOMALOUS_RECEIVABLE_DELTA');
  });

  it('171-174. Dry-Run Use Case persists observations with dedupe, handles provider errors, and writes ZERO canonical revisions', async () => {
    // Missing token fails cleanly without scraping
    const noTokenAdapter = new BrapiIncomeProviderAdapter({ token: null });
    const noTokenRes = await noTokenAdapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(noTokenRes.errors[0]?.code).toBe('BRAPI_CREDENTIAL_NOT_CONFIGURED');

    // Mock HTTP fetch returning 1 stock dividend + 500 on FII -> PARTIAL run
    const mockFetch: typeof fetch = (async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('/stocks/dividends')) {
        return new Response(
          JSON.stringify({
            dividends: [
              { symbol: 'FESA4', label: 'DIVIDENDO', lastDatePrior: '2026-11-30', paymentDate: '2027-01-15', rawRate: '0.25' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('Upstream error', { status: 500 });
    }) as typeof fetch;

    const adapter = new BrapiIncomeProviderAdapter({ token: 'fake-test-token', maxRetries: 0, fetchImpl: mockFetch });
    const persistedObs = new Map<string, unknown>();
    let revisionWrites = 0;

    const useCase = new RunIncomeProviderDryRunUseCase(
      adapter,
      {
        create: async (inp) => ({ id: 'run-1', ...inp, startedAt: inp.startedAt.toISOString(), status: 'STARTED', finishedAt: null, fetchedCount: 0, normalizedCount: 0, matchedCount: 0, newCandidateCount: 0, revisionCandidateCount: 0, noEntitlementCount: 0, ambiguousCount: 0, conflictCount: 0, unresolvedCount: 0, rejectedCount: 0, projectedReceivableDelta: '0', anomalyFlags: [], errorSummary: null, createdAt: new Date().toISOString() }),
        markFinished: async (inp) => ({ id: inp.id, portfolioId: PORTFOLIO_ID, provider: 'brapi.dev', mode: 'DRY_RUN', status: inp.status, startedAt: new Date().toISOString(), finishedAt: inp.finishedAt.toISOString(), requestedAssets: [], ...inp, createdAt: new Date().toISOString() }),
        findById: async () => null,
        findRecentByPortfolio: async () => [],
      },
      {
        appendIfAbsent: async (inp) => {
          const exists = persistedObs.has(inp.observationFingerprint);
          if (!exists) persistedObs.set(inp.observationFingerprint, inp);
          return { created: !exists, record: {} as any };
        },
        findByPortfolioId: async () => [],
        findBySyncRunId: async () => [],
        countByPortfolioId: async () => persistedObs.size,
      },
      {
        findByPortfolioId: async () => [],
        append: async () => {
          revisionWrites += 1;
          throw new Error('FORBIDDEN in DRY_RUN');
        },
      } as any,
      { findByPortfolioId: async () => LEDGER_TXS } as any,
      { findByIds: async () => [{ id: ASSET_FESA4, ticker: 'FESA4' }] } as any,
    );

    const out1 = await useCase.execute({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      stockTickers: ['FESA4'],
      fiiTickers: ['SNAG11'],
    });
    expect(out1.canonicalRevisionsWritten).toBe(0);
    expect(revisionWrites).toBe(0);
    expect(out1.dryRun.status).toBe('PARTIAL'); // stocks succeeded, FII returned 500
    expect(out1.observationsInserted).toBe(1);
    expect(out1.dryRun.projectedReceivableDeltaNet).toBe('150'); // FESA4 600 * 0.25

    // Rerun same dry-run -> 0 new observations (deduped!)
    const out2 = await useCase.execute({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      referenceDate: '2026-11-30',
      stockTickers: ['FESA4'],
      fiiTickers: ['SNAG11'],
    });
    expect(out2.observationsInserted).toBe(0);
    expect(out2.observationsDeduped).toBe(1);
    expect(revisionWrites).toBe(0);
  });

  it('149-152, 174-175. Migration #65, Owner DB Integrity (193 tx / 291 rev / 65 mig) & Dashboard Canonical Parity', () => {
    const mig = JSON.parse(readFileSync('hv-logs/app-26d-r1-migration65-validation.json', 'utf8'));
    const owner = JSON.parse(readFileSync('hv-logs/app-26d-r1-owner-db-integrity.json', 'utf8'));
    const dash = JSON.parse(readFileSync('hv-logs/app-26d-r1-dashboard-parity.json', 'utf8'));
    const sec = JSON.parse(readFileSync('hv-logs/app-26d-r1-secret-redaction-validation.json', 'utf8'));

    expect(mig.scratchValidation.migrationsApplied).toBe(65);
    expect(mig.scratchValidation.run1Inserted).toBe(1);
    expect(mig.scratchValidation.run2Deduped).toBe(1);
    expect(mig.scratchValidation.droppedCleanly).toBe(true);
    expect(mig.ownerMigrationsBefore).toBe(64);
    expect(mig.ownerMigrationsAfter).toBe(65);

    expect(owner.canonicalFinancialDataUnchanged).toBe(true);
    expect(owner.post.transactions).toBe(193);
    expect(owner.post.incomeEventRevisions).toBe(291);
    expect(owner.post.migrations).toBe(65);
    expect(owner.post.fesa4QuantityWithoutSplit).toBe('600');
    expect(owner.post.allClosedMatch).toBe(true);

    expect(dash.parity100Percent).toBe(true);
    expect(dash.post.receivableNet).toBe('1609.01');
    expect(dash.post.ttmNet).toBe('20259.73');
    expect(dash.post.ttmQuality).toBe('PARTIAL');

    expect(sec.passed).toBe(true);
    expect(sec.secretLeaked).toBe(false);
  });
});
