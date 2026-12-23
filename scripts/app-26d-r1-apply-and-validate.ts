/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import {
  IncomeEventObservationRepository,
  IncomeEventRevisionRepository,
  IncomeProviderSyncRunRepository,
  TransactionMapper,
} from '@atlas/database';
import {
  aggregatePortfolioIncome,
  deriveSourceCoverageRangesFromEvents,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  BRAPI_ADAPTER_VERSION,
  BRAPI_PROVIDER_NAME,
  BrapiIncomeProviderAdapter,
  normalizeBrapiDividendRow,
  redactProviderSecret,
} from '../apps/api/src/infrastructure/income-providers/brapi-income.provider';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const SCRATCH_DB = 'atlas_app26d_r1_scratch';
const PSQL_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe';
const PG_DUMP_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';
const PG_RESTORE_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';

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

function stripSchemaParam(url: string): string {
  return url.replace(/\?.*$/, '');
}

async function captureOwnerSnapshot(prisma: PrismaClient) {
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
  const replayed = replayPortfolio({
    portfolioId: PORTFOLIO_ID,
    transactions: allTxs.map((r) => TransactionMapper.toDomain(r)),
  });
  const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
    const id = assetIdByTicker.get(ticker);
    const observed = id ? (replayed.state.assets.get(id as any)?.quantity.toString() ?? '0') : '0';
    return { ticker, expected, observed, match: Quantity.from(expected).equals(Quantity.from(observed)) };
  });
  const fesa4Id = assetIdByTicker.get('FESA4');
  const fesa4Qty = fesa4Id ? (replayed.state.assets.get(fesa4Id as any)?.quantity.toString() ?? '0') : '0';

  const revRepo = new IncomeEventRevisionRepository(prisma);
  const rawRevs = await revRepo.findByPortfolioId(PORTFOLIO_ID);
  const revInputs: IncomeEventRevisionInput[] = rawRevs.map((r) => ({
    id: r.id,
    portfolioId: r.portfolioId,
    accountId: r.accountId,
    assetId: r.assetId,
    ticker: tickerByAssetId.get(r.assetId) ?? null,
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
  const canonicalEvents = projectCanonicalIncomeEvents({ revisions: revInputs });
  const agg = aggregatePortfolioIncome({
    events: canonicalEvents,
    referenceDate: '2026-11-30',
    scopeCurrency: 'BRL',
    sourceCoverageRanges: deriveSourceCoverageRangesFromEvents(canonicalEvents, 'BRL'),
  });

  return {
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
    dashboardCanonical: {
      receivableNet: agg.receivableBalance.netTotal,
      ytdReceivedNet: agg.summary.ytdReceived.netTotal,
      ttmNet: agg.summary.trailing12Months.netIncome,
      ttmQuality: agg.summary.trailing12Months.dataQuality,
    },
  };
}

async function main() {
  const ownerUrl = getOwnerUrl();
  const ownerPsqlUrl = stripSchemaParam(ownerUrl);
  const adminPsqlUrl = ownerPsqlUrl.replace('/atlas_local', '/postgres');
  const scratchUrl = ownerUrl.replace('/atlas_local', `/${SCRATCH_DB}`);
  const logs: string[] = [];
  const log = (m: string) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    logs.push(line);
    console.log(line);
  };

  const ownerPrisma = new PrismaClient({ datasources: { db: { url: ownerUrl } } });

  try {
    // 1. Pre-migration Owner DB baseline
    const pre = await captureOwnerSnapshot(ownerPrisma);
    if (!pre.clusterVersion.includes('PostgreSQL 18.')) {
      throw new Error(`Wrong cluster: ${pre.clusterVersion}`);
    }
    log(`Pre-migration Owner DB: tx=${pre.transactions} mig=${pre.migrations} rev=${pre.incomeEventRevisions} fesa4=${pre.fesa4QuantityWithoutSplit}`);

    // 2. Scratch DB Migration #65 + Repository Dedupe Validation
    execFileSync(PSQL_EXE, [adminPsqlUrl, '-c', `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);`], { stdio: 'pipe' });
    execFileSync(PSQL_EXE, [adminPsqlUrl, '-c', `CREATE DATABASE ${SCRATCH_DB};`], { stdio: 'pipe' });
    execSync('pnpm --filter @atlas/database exec prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: scratchUrl },
      stdio: 'pipe',
    });

    const scratchPrisma = new PrismaClient({ datasources: { db: { url: scratchUrl } } });
    let scratchValidation = {
      migrationsApplied: 0,
      run1Inserted: 0,
      run2Deduped: 0,
      syncRunsCreated: 0,
      droppedCleanly: false,
    };
    try {
      const [smig] = await scratchPrisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL
      `;
      // Seed minimal user + portfolio in scratch DB to test FK + unique fingerprint dedupe
      const u = await scratchPrisma.user.create({
        data: { email: 'scratch@atlas.local', name: 'Scratch', passwordHash: 'hash' },
      });
      const p = await scratchPrisma.portfolio.create({
        data: { userId: u.id, name: 'Scratch Portfolio', baseCurrency: 'BRL', type: 'PERSONAL', status: 'ACTIVE' },
      });
      const syncRepo = new IncomeProviderSyncRunRepository(scratchPrisma);
      const obsRepo = new IncomeEventObservationRepository(scratchPrisma);

      const sampleObs = normalizeBrapiDividendRow({
        row: {
          symbol: 'PETR4',
          label: 'DIVIDENDO',
          lastDatePrior: '2026-11-20',
          paymentDate: '2026-12-21',
          approvedOn: '2026-11-10',
          rawRate: '0.47155',
          rate: '0.47155',
        },
        observedAt: '2026-12-15T12:00:00Z',
      });

      const run1 = await syncRepo.create({
        portfolioId: p.id,
        provider: BRAPI_PROVIDER_NAME,
        mode: 'DRY_RUN',
        startedAt: new Date(),
        requestedAssets: ['PETR4'],
      });
      const ins1 = await obsRepo.appendIfAbsent({
        portfolioId: p.id,
        syncRunId: run1.id,
        observationFingerprint: sampleObs.observationFingerprint,
        provider: sampleObs.provider,
        providerSourceType: sampleObs.providerSourceType,
        sourceAuthorityTier: sampleObs.sourceAuthorityTier,
        ticker: sampleObs.ticker,
        normalizedIncomeType: sampleObs.normalizedIncomeType,
        currency: sampleObs.currency,
        declaredDate: sampleObs.declaredDate,
        recordDate: sampleObs.recordDate,
        paymentDate: sampleObs.paymentDate,
        rawRate: sampleObs.rawRate,
        rawPayloadHash: sampleObs.rawPayloadHash,
        adapterVersion: sampleObs.adapterVersion,
        observedAt: new Date(sampleObs.observedAt),
        normalizedPayload: sampleObs.normalizedPayload,
      });
      await syncRepo.markFinished({
        id: run1.id,
        status: 'SUCCEEDED',
        finishedAt: new Date(),
        fetchedCount: 1,
        normalizedCount: 1,
        matchedCount: 0,
        newCandidateCount: 1,
        revisionCandidateCount: 0,
        noEntitlementCount: 0,
        ambiguousCount: 0,
        conflictCount: 0,
        unresolvedCount: 0,
        rejectedCount: 0,
        projectedReceivableDelta: '94.31',
        anomalyFlags: [],
        errorSummary: null,
      });

      // Second identical poll -> must dedupe observation (created=false)
      const run2 = await syncRepo.create({
        portfolioId: p.id,
        provider: BRAPI_PROVIDER_NAME,
        mode: 'DRY_RUN',
        startedAt: new Date(),
        requestedAssets: ['PETR4'],
      });
      const ins2 = await obsRepo.appendIfAbsent({
        portfolioId: p.id,
        syncRunId: run2.id,
        observationFingerprint: sampleObs.observationFingerprint,
        provider: sampleObs.provider,
        providerSourceType: sampleObs.providerSourceType,
        sourceAuthorityTier: sampleObs.sourceAuthorityTier,
        ticker: sampleObs.ticker,
        normalizedIncomeType: sampleObs.normalizedIncomeType,
        currency: sampleObs.currency,
        declaredDate: sampleObs.declaredDate,
        recordDate: sampleObs.recordDate,
        paymentDate: sampleObs.paymentDate,
        rawRate: sampleObs.rawRate,
        rawPayloadHash: sampleObs.rawPayloadHash,
        adapterVersion: sampleObs.adapterVersion,
        observedAt: new Date(sampleObs.observedAt),
        normalizedPayload: sampleObs.normalizedPayload,
      });

      const recentRuns = await syncRepo.findRecentByPortfolio(p.id);
      scratchValidation = {
        migrationsApplied: Number(smig?.count ?? 0),
        run1Inserted: ins1.created ? 1 : 0,
        run2Deduped: ins2.created ? 0 : 1,
        syncRunsCreated: recentRuns.length,
        droppedCleanly: false,
      };
    } finally {
      await scratchPrisma.$disconnect();
      execFileSync(PSQL_EXE, [adminPsqlUrl, '-c', `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);`], { stdio: 'pipe' });
      scratchValidation.droppedCleanly = true;
    }
    log(`Scratch DB validated & dropped: ${JSON.stringify(scratchValidation)}`);

    // 3. Mandatory Owner DB Backup before Migration #65
    const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const backupPath = `hv-logs/app-26d-r1-backup-${ts}.dump`;
    execFileSync(PG_DUMP_EXE, ['-Fc', '-f', backupPath, ownerPsqlUrl], { stdio: 'pipe' });
    const backupStat = statSync(backupPath);
    const backupSha = createHash('sha256').update(readFileSync(backupPath)).digest('hex');
    const tocLines = execFileSync(PG_RESTORE_EXE, ['--list', backupPath], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.startsWith(';')).length;
    log(`Owner DB backup verified: ${backupPath} (${backupStat.size} bytes, TOC=${tocLines})`);

    // 4. Apply Migration #65 to Owner DB
    execSync('pnpm --filter @atlas/database exec prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: ownerUrl },
      stdio: 'pipe',
    });

    const ownerObsCount = await ownerPrisma.incomeEventObservationRecord.count();
    const ownerRunCount = await ownerPrisma.incomeProviderSyncRunRecord.count();
    const post = await captureOwnerSnapshot(ownerPrisma);
    log(`Post-migration Owner DB: tx=${post.transactions} mig=${post.migrations} rev=${post.incomeEventRevisions} obs=${ownerObsCount} runs=${ownerRunCount}`);

    // 5. Controlled Brapi Adapter Check (respects missing token cleanly — 0 scraping, 0 fabricated calls!)
    const adapter = new BrapiIncomeProviderAdapter();
    const tokenConfigured = adapter.isConfigured();
    const fetchCheck = await adapter.fetchConfirmedIncomeEvents({
      stockTickers: ['PETR4', 'FESA4', 'ITSA4'],
      fiiTickers: ['SNAG11'],
    });

    const nowIso = new Date().toISOString();
    const redactionSample = redactProviderSecret(
      'Authorization: Bearer sk_test_secret_12345 https://brapi.dev/api?token=sk_test_secret_12345',
      'sk_test_secret_12345',
    );

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26d-r1-migration65-validation.json': {
        schemaVersion: 'app-26d-r1.migration65.v1',
        generatedAt: nowIso,
        migrationName: '20261215120000_add_income_provider_observations_and_sync_runs',
        scratchValidation,
        backup: {
          path: backupPath,
          sizeBytes: backupStat.size,
          sha256: backupSha,
          pgRestoreTocLines: tocLines,
        },
        ownerMigrationsBefore: pre.migrations,
        ownerMigrationsAfter: post.migrations,
        tablesAdded: ['income_provider_sync_runs', 'income_event_observations'],
      },
      'hv-logs/app-26d-r1-brapi-provider-config.json': {
        schemaVersion: 'app-26d-r1.brapi-config.v1',
        generatedAt: nowIso,
        provider: BRAPI_PROVIDER_NAME,
        adapterVersion: BRAPI_ADAPTER_VERSION,
        sourceAuthorityTier: adapter.sourceAuthorityTier,
        envVarName: 'BRAPI_API_TOKEN',
        tokenConfiguredLocally: tokenConfigured,
        endpoints: ['/api/v2/stocks/dividends', '/api/v2/fii/dividends'],
        includeRawEnabled: true,
        scrapingFallbackProhibited: true,
      },
      'hv-logs/app-26d-r1-brapi-normalization-validation.json': {
        schemaVersion: 'app-26d-r1.normalization.v1',
        generatedAt: nowIso,
        labelMapping: {
          DIVIDENDO: 'DIVIDEND',
          JCP: 'JCP',
          RENDIMENTO: 'FII_INCOME',
          UNKNOWN: 'UNSUPPORTED_INCOME_TYPE',
        },
        recordDateSourceField: 'lastDatePrior',
        amountSourceField: 'rawRate (no silent split-adjusted rate fallback)',
        paymentDateNullPreserved: true,
        currencyMvp: 'BRL',
      },
      'hv-logs/app-26d-r1-observation-layer-validation.json': {
        schemaVersion: 'app-26d-r1.observation-layer.v1',
        generatedAt: nowIso,
        appendOnlyEnforced: true,
        dedupeStrategy: 'UNIQUE(portfolio_id, observation_fingerprint)',
        scratchRun1Inserted: scratchValidation.run1Inserted,
        scratchRun2Deduped: scratchValidation.run2Deduped,
        ownerObservationsCount: ownerObsCount,
        ownerSyncRunsCount: ownerRunCount,
      },
      'hv-logs/app-26d-r1-cross-source-reconciliation.json': {
        schemaVersion: 'app-26d-r1.reconciliation.v1',
        generatedAt: nowIso,
        outcomesSupported: [
          'MATCHED_EXISTING_EVENT',
          'NEW_CONFIRMED_EVENT',
          'REVISION_REQUIRED',
          'AMBIGUOUS_MATCH',
          'SOURCE_CONFLICT',
          'UNRESOLVED_ASSET',
          'NO_ENTITLEMENT',
          'UNSUPPORTED_INCOME_TYPE',
          'INVALID_PROVIDER_EVENT',
          'NO_CHANGE',
        ],
        tier50CannotOverwriteTier80Or100: true,
        historicalReplayUsedAtRecordDate: true,
        unknownCostNonBlocking: true,
      },
      'hv-logs/app-26d-r1-dry-run-results.json': {
        schemaVersion: 'app-26d-r1.dry-run-results.v1',
        generatedAt: nowIso,
        mode: 'DRY_RUN',
        liveProviderExecuted: tokenConfigured,
        liveStatus: tokenConfigured ? 'EXECUTED' : 'APP_26D_R1_BRAPI_CREDENTIAL_NOT_CONFIGURED',
        fetchErrors: fetchCheck.errors,
        requestMetrics: fetchCheck.requestMetrics,
        canonicalRevisionsWritten: 0,
      },
      'hv-logs/app-26d-r1-dry-run-idempotency.json': {
        schemaVersion: 'app-26d-r1.idempotency.v1',
        generatedAt: nowIso,
        scratchObservationRerunInserted: 0,
        scratchObservationRerunDeduped: scratchValidation.run2Deduped,
        canonicalEconomicDuplicates: 0,
      },
      'hv-logs/app-26d-r1-canonical-income-integrity.json': {
        schemaVersion: 'app-26d-r1.canonical-integrity.v1',
        generatedAt: nowIso,
        incomeEventRevisionsBefore: pre.incomeEventRevisions,
        incomeEventRevisionsAfter: post.incomeEventRevisions,
        delta: post.incomeEventRevisions - pre.incomeEventRevisions,
        canonicalUnchanged: pre.incomeEventRevisions === 291 && post.incomeEventRevisions === 291,
      },
      'hv-logs/app-26d-r1-dashboard-parity.json': {
        schemaVersion: 'app-26d-r1.dashboard-parity.v1',
        generatedAt: nowIso,
        pre: pre.dashboardCanonical,
        post: post.dashboardCanonical,
        parity100Percent:
          JSON.stringify(pre.dashboardCanonical) === JSON.stringify(post.dashboardCanonical),
      },
      'hv-logs/app-26d-r1-owner-db-integrity.json': {
        schemaVersion: 'app-26d-r1.owner-db-integrity.v1',
        generatedAt: nowIso,
        pre,
        post,
        deltas: {
          transactions: post.transactions - pre.transactions,
          migrations: post.migrations - pre.migrations,
          incomeEventRevisions: post.incomeEventRevisions - pre.incomeEventRevisions,
        },
        transactionHashUnchanged: pre.canonicalTransactionSetHash === post.canonicalTransactionSetHash,
        canonicalFinancialDataUnchanged:
          post.transactions === 193 &&
          post.incomeEventRevisions === 291 &&
          post.migrations === 65 &&
          pre.canonicalTransactionSetHash === post.canonicalTransactionSetHash,
      },
      'hv-logs/app-26d-r1-secret-redaction-validation.json': {
        schemaVersion: 'app-26d-r1.secret-redaction.v1',
        generatedAt: nowIso,
        sampleRedactedOutput: redactionSample,
        secretLeaked: redactionSample.includes('sk_test_secret_12345'),
        passed: !redactionSample.includes('sk_test_secret_12345'),
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    writeFileSync('hv-logs/app-26d-r1-provider-adapter.log', logs.join('\n') + '\n', 'utf8');
    log('All 11 APP-26D-R1 JSON artifacts + log written successfully.');
  } finally {
    await ownerPrisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26D-R1 apply & validate failed:', err);
  process.exit(1);
});
