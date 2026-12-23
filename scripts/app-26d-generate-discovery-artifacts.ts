/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import { IncomeEventRevisionRepository, TransactionMapper } from '@atlas/database';
import { projectCanonicalIncomeEvents, type IncomeEventRevisionInput } from '@atlas/income-engine';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  simulateProviderSyncDryRun,
  SOURCE_AUTHORITY_TIER,
  type ProviderIncomeObservation,
} from './app-26d-income-provider-reference-model';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const BRL_ACCOUNT_ID = '00000000-0000-4000-8000-000000000005';
const REFERENCE_DATE = '2026-11-30';

const CLOSED_ASSETS: Readonly<Record<string, string>> = {
  IRBR3: '29',
  SNAG11: '1846',
  WIZC3: '1200',
  SNID11: '310',
  EGIE3: '280',
  COGN3: '330',
  FLRY3: '315',
  EZTC3: '1471',
  SOJA3: '943',
  ITSA4: '1000.54',
  JHSF3: '400',
  SAPR4: '2500',
};

function getOwnerUrl(): string {
  const line = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
  return line.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
}

async function captureOwnerDb(prisma: PrismaClient) {
  const [srv] = await prisma.$queryRaw<Array<{ version: string; data_directory: string }>>`
    SELECT version(), current_setting('data_directory') AS data_directory
  `;
  const [mig] = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL
  `;
  const txCount = await prisma.transaction.count();
  const revCount = await prisma.incomeEventRevisionRecord.count();
  const allTxs = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID },
    orderBy: [{ id: 'asc' }],
  });
  const txHash = createHash('sha256')
    .update(
      allTxs
        .map((t) =>
          [
            t.id,
            t.type,
            t.assetId,
            t.accountId,
            t.tradeDate.toISOString().slice(0, 10),
            t.quantity?.toString() ?? '',
            t.unitPrice?.toString() ?? '',
            (t as any).grossAmount?.toString() ?? '',
            (t as any).netAmount?.toString() ?? '',
            t.currency,
          ].join('|'),
        )
        .join('\n'),
    )
    .digest('hex');

  const assets = await prisma.asset.findMany({ select: { id: true, ticker: true } });
  const assetIdByTicker = new Map(assets.map((a) => [a.ticker, a.id]));
  const tickerByAssetId = new Map(assets.map((a) => [a.id, a.ticker]));
  const domainTxs = allTxs.map((r) => TransactionMapper.toDomain(r));
  const replayed = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: domainTxs });

  const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
    const id = assetIdByTicker.get(ticker);
    const observed = id ? (replayed.state.assets.get(id as any)?.quantity.toString() ?? '0') : '0';
    return { ticker, expected, observed, match: Quantity.from(expected).equals(Quantity.from(observed)) };
  });
  const fesa4Id = assetIdByTicker.get('FESA4');
  const fesa4Qty = fesa4Id ? (replayed.state.assets.get(fesa4Id as any)?.quantity.toString() ?? '0') : '0';

  return {
    snapshot: {
      capturedAt: new Date().toISOString(),
      clusterVersion: srv?.version ?? 'UNKNOWN',
      dataDirectory: srv?.data_directory ?? 'UNKNOWN',
      transactions: txCount,
      migrations: Number(mig?.count ?? 0),
      incomeEventRevisions: revCount,
      canonicalTransactionSetHash: txHash,
      fesa4QuantityWithoutSplit: fesa4Qty,
      closedAssetsSmoke,
      allClosedMatch: closedAssetsSmoke.every((c) => c.match),
    },
    assetIdByTicker,
    tickerByAssetId,
    domainTxs,
  };
}

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  const logs: string[] = [];
  const log = (m: string) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    logs.push(line);
    console.log(line);
  };

  try {
    const pre = await captureOwnerDb(prisma);

    // Load existing 291 canonical revisions read-only for reference dry-run reconciliation
    const revRepo = new IncomeEventRevisionRepository(prisma);
    const rawRevs = await revRepo.findByPortfolioId(PORTFOLIO_ID);
    const revInputs: IncomeEventRevisionInput[] = rawRevs.map((r) => ({
      id: r.id,
      portfolioId: r.portfolioId,
      accountId: r.accountId,
      assetId: r.assetId,
      ticker: pre.tickerByAssetId.get(r.assetId) ?? null,
      identityKey: r.identityKey,
      revisionNumber: r.revisionNumber,
      incomeType: r.incomeType,
      status: r.status,
      currency: r.currency,
      declaredDate: r.declaredDate,
      recordDate: r.recordDate,
      exDate: r.exDate,
      paymentDate: r.paymentDate,
      eligibleQuantity: r.eligibleQuantity,
      amountPerUnit: r.amountPerUnit,
      grossAmount: r.grossAmount,
      withholdingTax: r.withholdingTax,
      netAmount: r.netAmount,
      paidTransactionId: r.paidTransactionId,
      provenance: {
        sourceType: r.sourceType,
        sourceName: r.sourceName,
        sourceReference: r.sourceReference,
        externalId: r.externalId,
        observedAt: r.observedAt,
        metadata: r.metadata,
      },
      createdAt: r.createdAt,
    }));
    const existingCanonical = projectCanonicalIncomeEvents({ revisions: revInputs });

    // Synthetic provider feed tested read-only against the REAL 291 canonical events
    const simulatedObservations: ProviderIncomeObservation[] = [
      // 1. Existing event already in DB (PETR4 Dividend 2026-12-21 = R$ 94.31) -> MATCHED_EXISTING_EVENT
      {
        provider: 'SIMULATED_B3_CORP_FEED',
        providerEventId: 'B3-EVT-PETR4-20261221',
        sourceClass: 'OFFICIAL_B3_PRIMARY',
        adapterVersion: 'REF-V1',
        observedAt: '2026-12-01T10:00:00Z',
        ticker: 'PETR4',
        incomeType: 'DIVIDEND',
        observationStatus: 'CONFIRMED',
        currency: 'BRL',
        declaredDate: '2026-11-10',
        recordDate: '2026-11-20',
        exDate: '2026-11-21',
        paymentDate: '2026-12-21',
        amountPerUnit: '0.47155',
        grossAmount: '94.31',
      },
      // 2. Brand new confirmed event for FESA4 (unknown cost, 600 qty at 2026-11-30) -> NEW_CONFIRMED_EVENT
      {
        provider: 'SIMULATED_B3_CORP_FEED',
        providerEventId: 'B3-EVT-FESA4-NEW-20270115',
        sourceClass: 'OFFICIAL_B3_PRIMARY',
        adapterVersion: 'REF-V1',
        observedAt: '2026-12-01T10:00:00Z',
        ticker: 'FESA4',
        incomeType: 'DIVIDEND',
        observationStatus: 'CONFIRMED',
        currency: 'BRL',
        declaredDate: '2026-11-25',
        recordDate: '2026-11-30',
        exDate: '2026-12-01',
        paymentDate: '2027-01-15',
        amountPerUnit: '0.25',
      },
      // 3. Lower-tier commercial provider disagrees with XP official PETR4 2026-12-21 -> SOURCE_CONFLICT
      {
        provider: 'SIMULATED_COMMERCIAL_FEED',
        providerEventId: 'COMM-PETR4-CONFLICT',
        sourceClass: 'COMMERCIAL_MARKET_DATA',
        adapterVersion: 'REF-V1',
        observedAt: '2026-12-01T10:00:00Z',
        ticker: 'PETR4',
        incomeType: 'DIVIDEND',
        observationStatus: 'CONFIRMED',
        currency: 'BRL',
        declaredDate: '2026-11-10',
        recordDate: '2026-11-20',
        exDate: '2026-11-21',
        paymentDate: '2026-12-21',
        amountPerUnit: '0.50',
        grossAmount: '100.00',
      },
      // 4. Unresolved receipt SNAG13 -> UNRESOLVED_ASSET
      {
        provider: 'SIMULATED_B3_CORP_FEED',
        providerEventId: 'B3-EVT-SNAG13',
        sourceClass: 'OFFICIAL_B3_PRIMARY',
        adapterVersion: 'REF-V1',
        observedAt: '2026-12-01T10:00:00Z',
        ticker: 'SNAG13',
        incomeType: 'FII_INCOME',
        observationStatus: 'CONFIRMED',
        currency: 'BRL',
        declaredDate: '2026-11-20',
        recordDate: '2026-11-25',
        exDate: '2026-11-26',
        paymentDate: '2026-12-15',
        amountPerUnit: '0.10',
      },
    ];

    const dryRunRef = simulateProviderSyncDryRun({
      provider: 'SIMULATED_REFERENCE_FEED',
      portfolioId: PORTFOLIO_ID,
      accountId: BRL_ACCOUNT_ID,
      referenceDate: REFERENCE_DATE,
      assetIdByTicker: pre.assetIdByTicker,
      ledgerTransactions: pre.domainTxs,
      existingCanonicalEvents: existingCanonical,
      fetchResult: { observations: simulatedObservations, partialFailure: false, errors: [] },
    });

    const post = await captureOwnerDb(prisma);
    const nowIso = new Date().toISOString();

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26d-provider-options.json': {
        schemaVersion: 'app-26d.provider-options.v1',
        generatedAt: nowIso,
        providerCallsExecuted: 0,
        sourceClassesEvaluated: [
          {
            sourceClass: 'OFFICIAL_B3_PRIMARY',
            authorityTier: SOURCE_AUTHORITY_TIER.OFFICIAL_B3_PRIMARY,
            examples: ['B3 API / Área do Investidor / Arquivos Oficiais B3'],
            strengths: ['Primary legal clearing authority for Brazilian equities/FIIs', 'Exact Data COM, ex-date, payment date, unit amount, and revisions'],
            limitations: ['Commercial API licensing & institutional onboarding required — REQUIRES_EXTERNAL_VERIFICATION'],
            verificationStatus: 'REQUIRES_EXTERNAL_VERIFICATION',
          },
          {
            sourceClass: 'OFFICIAL_ISSUER_CVM',
            authorityTier: SOURCE_AUTHORITY_TIER.OFFICIAL_ISSUER_CVM,
            examples: ['CVM IPE / Fato Relevante / Aviso aos Acionistas (pattern similar to cvm-news.provider.ts)'],
            strengths: ['Official legal issuer announcements', 'Publicly accessible filings'],
            limitations: ['Unstructured/semi-structured PDFs & notices; structured corporate-action fields require verification — REQUIRES_EXTERNAL_VERIFICATION'],
            verificationStatus: 'REQUIRES_EXTERNAL_VERIFICATION',
          },
          {
            sourceClass: 'OFFICIAL_BROKER_ACCOUNT',
            authorityTier: SOURCE_AUTHORITY_TIER.OFFICIAL_BROKER_ACCOUNT,
            examples: ['XP Posição Consolidada / Open Finance / Brokerage API'],
            strengths: ['Account-specific receivable totals (e.g. R$ 1.609,01)', 'Includes custody-level reconciliation'],
            limitations: ['Broker-specific; cannot serve as universal multi-broker corporate event feed; requires explicit OAuth/user consent — REQUIRES_EXTERNAL_VERIFICATION'],
            verificationStatus: 'REQUIRES_EXTERNAL_VERIFICATION',
          },
          {
            sourceClass: 'COMMERCIAL_MARKET_DATA',
            authorityTier: SOURCE_AUTHORITY_TIER.COMMERCIAL_MARKET_DATA,
            examples: ['Brapi / Refinitiv / Bloomberg / StatusInvest commercial feeds'],
            strengths: ['Structured JSON APIs, fast integration, universal ticker coverage'],
            limitations: ['Secondary authority; rate limits, licensing, SLA, and corporate-action revision coverage require verification — REQUIRES_EXTERNAL_VERIFICATION'],
            verificationStatus: 'REQUIRES_EXTERNAL_VERIFICATION',
          },
          {
            sourceClass: 'USER_MANUAL',
            authorityTier: SOURCE_AUTHORITY_TIER.USER_MANUAL,
            examples: ['User-imported official B3/XP files (already implemented in APP-26B-R1)'],
            strengths: ['Zero external API dependency, already proven with 291 real events & R$ 1.609,01 exact XP reconciliation'],
            limitations: ['Manual user upload cadence'],
            verificationStatus: 'VERIFIED_IN_PRODUCTION',
          },
        ],
        recommendedStrategy:
          'TWO_LAYER_UNIVERSAL_FEED_PLUS_CANONICAL_REPLAY: Universal confirmed corporate-event feed (B3/CVM primary or vetted commercial secondary) + Atlas historical portfolio entitlement replay, reconciled with broker/manual official files.',
        externalResearchRequiredBeforeSelection: true,
      },
      'hv-logs/app-26d-provider-contract.json': {
        schemaVersion: 'app-26d.provider-contract.v1',
        generatedAt: nowIso,
        selectedArchitecture: 'Option B — Provider Observations -> Cross-Source Reconciliation Layer -> Append-Only income_event_revisions',
        adapterInterface: 'IConfirmedIncomeProviderAdapter.fetchConfirmedIncomeEvents',
        errorCodes: [
          'AUTHENTICATION_ERROR',
          'RATE_LIMIT',
          'TIMEOUT',
          'PROVIDER_UNAVAILABLE',
          'MALFORMED_PAYLOAD',
          'UNSUPPORTED_EVENT',
          'PARTIAL_PAGE_FAILURE',
        ],
        proposedFutureTablesMigration65: ['income_event_observations', 'income_provider_sync_runs'],
        migrationCreatedInApp26D: false,
        recommendedMvpCadence: 'MANUAL_REFRESH_PLUS_DAILY_BACKGROUND_SYNC_AFTER_DRY_RUN_GATE',
      },
      'hv-logs/app-26d-cross-source-identity-contract.json': {
        schemaVersion: 'app-26d.cross-source-identity.v1',
        generatedAt: nowIso,
        sourceAuthorityHierarchy: SOURCE_AUTHORITY_TIER,
        matchingKeys: ['assetId', 'incomeType', 'currency', 'recordDate|paymentDate|amountPerUnit|grossAmount'],
        paymentDateNotSoleKey: true,
        vendorIdStoredInProvenanceNotCanonicalKey: true,
        decisions: [
          'MATCHED_EXISTING_EVENT',
          'NEW_CONFIRMED_EVENT',
          'ANNOUNCED_ONLY',
          'REVISION_REQUIRED',
          'AMBIGUOUS_MATCH',
          'SOURCE_CONFLICT',
          'UNRESOLVED_ASSET',
          'OUT_OF_SCOPE_CURRENCY',
          'REJECTED_INVALID_OBSERVATION',
        ],
      },
      'hv-logs/app-26d-provider-reconciliation-reference.json': {
        schemaVersion: 'app-26d.reconciliation-reference.v1',
        generatedAt: nowIso,
        existingCanonicalEventsAudited: existingCanonical.length,
        dryRunReport: dryRunRef,
      },
      'hv-logs/app-26d-sync-run-contract.json': {
        schemaVersion: 'app-26d.sync-run-contract.v1',
        generatedAt: nowIso,
        lifecycleStates: ['STARTED', 'SUCCEEDED', 'PARTIAL', 'FAILED'],
        metricsFields: [
          'fetched',
          'matched',
          'newEvents',
          'revised',
          'announcedOnly',
          'ambiguous',
          'conflicts',
          'unresolved',
          'skipped',
          'rejected',
          'errors',
        ],
        freshnessFields: ['lastSuccessfulSyncAt', 'lastAttemptAt', 'providerFreshness', 'syncStatus'],
        dryRunMandatoryBeforeFirstWrite: true,
      },
      'hv-logs/app-26d-auto-provision-safety-guards.json': {
        schemaVersion: 'app-26d.safety-guards.v1',
        generatedAt: nowIso,
        guards: [
          'BRL_MVP_ONLY_NO_FX',
          'NO_ESTIMATED_OR_HISTORICAL_EXTRAPOLATION',
          'HISTORICAL_ENTITLEMENT_REPLAY_ONLY_NEVER_CURRENT_QTY',
          'UNKNOWN_COST_DOES_NOT_BLOCK_ENTITLEMENT',
          'REJECT_NEGATIVE_OR_ZERO_AMOUNT',
          'REJECT_PAYMENT_DATE_BEFORE_RECORD_DATE',
          'REJECT_UNREASONABLE_FUTURE_DATE_GT_5Y',
          'REJECT_UNRESOLVED_ASSETS_AND_SUBSCRIPTION_RECEIPTS',
          'REJECT_LENDING_REIMBURSEMENTS',
          'FAIL_CLOSED_ON_AMBIGUOUS_MATCH',
          'FAIL_CLOSED_ON_LOWER_AUTHORITY_SOURCE_CONFLICT',
          'ANOMALY_RECEIVABLE_SPIKE_GUARD_DEFAULT_50000_BRL',
          'APPEND_ONLY_CANCELLATION_REVISION_NEVER_DELETE',
          'PROVIDER_OUTAGE_NEVER_ERASES_EXISTING_RECEIVABLES',
        ],
      },
      'hv-logs/app-26d-owner-db-integrity.json': {
        schemaVersion: 'app-26d.owner-db-integrity.v1',
        generatedAt: nowIso,
        pre: pre.snapshot,
        post: post.snapshot,
        deltas: {
          transactions: post.snapshot.transactions - pre.snapshot.transactions,
          migrations: post.snapshot.migrations - pre.snapshot.migrations,
          incomeEventRevisions: post.snapshot.incomeEventRevisions - pre.snapshot.incomeEventRevisions,
        },
        transactionHashUnchanged:
          pre.snapshot.canonicalTransactionSetHash === post.snapshot.canonicalTransactionSetHash,
        zeroOwnerDbMutation:
          post.snapshot.transactions === 193 &&
          post.snapshot.migrations === 64 &&
          post.snapshot.incomeEventRevisions === 291 &&
          pre.snapshot.canonicalTransactionSetHash === post.snapshot.canonicalTransactionSetHash,
        providerCallsExecuted: 0,
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    log(
      `APP-26D discovery artifacts written. existing=${existingCanonical.length} dryRun=${JSON.stringify(dryRunRef.metrics)} delta=${dryRunRef.projectedReceivableDeltaNet} tx=${post.snapshot.transactions} rev=${post.snapshot.incomeEventRevisions}`,
    );
    writeFileSync('hv-logs/app-26d-provider-discovery.log', logs.join('\n') + '\n', 'utf8');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26D artifact generation failed:', err);
  process.exit(1);
});
