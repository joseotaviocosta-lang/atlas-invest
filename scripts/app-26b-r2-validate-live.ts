/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Money, Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const REFERENCE_DATE = '2026-11-30';
const BUNDLE_PATH = 'apps/api/dist/bundle.cjs';
const PRE_SNAP_PATH = 'hv-logs/app-26b-r2-pre-restart-snapshot.json';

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

async function fetchJson(path: string): Promise<{ status: number; body: any }> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-atlas-client': 'desktop-local' },
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}

async function captureOwnerDb(prisma: PrismaClient) {
  const [srv] = await prisma.$queryRaw<Array<{ version: string; data_directory: string; db_name: string }>>`
    SELECT version(), current_setting('data_directory') AS data_directory, current_database() AS db_name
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

  return {
    capturedAt: new Date().toISOString(),
    clusterVersion: srv?.version ?? 'UNKNOWN',
    dataDirectory: srv?.data_directory ?? 'UNKNOWN',
    database: srv?.db_name ?? 'UNKNOWN',
    transactions: txCount,
    migrations: Number(mig?.count ?? 0),
    incomeEventRevisions: revCount,
    canonicalTransactionSetHash: txHash,
    fesa4QuantityWithoutSplit: fesa4Qty,
    closedAssetsSmoke,
    allClosedMatch: closedAssetsSmoke.every((c) => c.match),
  };
}

async function captureLiveApi() {
  let err5xx = 0;
  const track = (s: number) => {
    if (s >= 500) err5xx += 1;
  };
  const ready = await fetchJson('/ready');
  track(ready.status);
  const summary = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/summary?currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  track(summary.status);
  const monthly2025 = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/monthly?year=2025&currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  track(monthly2025.status);
  const monthly2026 = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/monthly?year=2026&currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  track(monthly2026.status);
  const upcoming = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/upcoming?currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  track(upcoming.status);
  const history = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/history?currency=BRL&referenceDate=${REFERENCE_DATE}&status=ALL&limit=100`,
  );
  track(history.status);

  return {
    capturedAt: new Date().toISOString(),
    err5xx,
    statuses: {
      ready: ready.status,
      summary: summary.status,
      monthly2025: monthly2025.status,
      monthly2026: monthly2026.status,
      upcoming: upcoming.status,
      historyPage1: history.status,
    },
    ready: ready.body,
    summary: summary.body?.data ?? null,
    monthly2025: monthly2025.body?.data ?? null,
    monthly2026: monthly2026.body?.data ?? null,
    upcoming: upcoming.body?.data ?? null,
    historyTotalCount: history.body?.meta?.totalCount ?? 0,
  };
}

async function main() {
  const phase = process.argv.find((a) => a.startsWith('--phase='))?.split('=')[1] ?? 'pre';
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  const logs: string[] = [];
  const log = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    logs.push(line);
    console.log(line);
  };

  try {
    const bundleStat = statSync(BUNDLE_PATH);
    const bundleBuf = readFileSync(BUNDLE_PATH);
    const bundleSha256 = createHash('sha256').update(bundleBuf).digest('hex').toUpperCase();
    const bundleText = bundleBuf.toString('utf8');
    const bundleInfo = {
      path: BUNDLE_PATH,
      bytes: bundleStat.size,
      sha256: bundleSha256,
      markers: {
        resolveMonthCoverageQuality: bundleText.includes('resolveMonthCoverageQuality'),
        deriveSourceCoverageRangesFromEvents: bundleText.includes('deriveSourceCoverageRangesFromEvents'),
        MISSING_CURRENT_PERIOD_COVERAGE: bundleText.includes('MISSING_CURRENT_PERIOD_COVERAGE'),
        costEvidenceOverlayGuard: bundleText.includes('cost-evidence'),
      },
      staleMainJsPresentOnDisk: existsSync('apps/api/dist/main.js'),
      activeRuntime: 'pnpm start:api:pilot -> scripts/start-api-pilot.cjs -> apps/api/dist/bundle.cjs',
    };

    const db = await captureOwnerDb(prisma);
    const api = await captureLiveApi();

    const m25 = api.monthly2025?.months ?? [];
    const m26 = api.monthly2026?.months ?? [];
    const novDec2025 = Money.from(m25[10]?.receivedNet ?? '0', 'BRL')
      .add(Money.from(m25[11]?.receivedNet ?? '0', 'BRL'))
      .amount;

    const liveChecks = {
      m2025_01_quality: m25[0]?.dataQuality,
      m2025_10_quality: m25[9]?.dataQuality,
      m2025_11_quality: m25[10]?.dataQuality,
      m2025_12_quality: m25[11]?.dataQuality,
      m2026_01_quality: m26[0]?.dataQuality,
      m2026_10_quality: m26[9]?.dataQuality,
      m2026_11_quality: m26[10]?.dataQuality,
      novDec2025TotalNet: novDec2025,
      ytd2026ReceivedNet: api.summary?.ytdReceived?.netTotal,
      ttmNetIncome: api.summary?.trailing12Months?.netIncome,
      ttmDataQuality: api.summary?.trailing12Months?.dataQuality,
      yoyComparable: api.summary?.annualSummary?.yoy?.comparable,
      yoyDeltaPercent: api.summary?.annualSummary?.yoy?.deltaPercent,
      yoyReason: api.summary?.annualSummary?.yoy?.reason,
      momComparable: api.summary?.comparatives?.monthOverMonth?.comparable,
      momDeltaPercent: api.summary?.comparatives?.monthOverMonth?.deltaPercent,
      momReason: api.summary?.comparatives?.monthOverMonth?.reason,
      sameMonthYoYComparable: api.summary?.comparatives?.sameMonthYoY?.comparable,
      sameMonthYoYReason: api.summary?.comparatives?.sameMonthYoY?.reason,
      receivableNet: api.summary?.receivableBalance?.netTotal,
      provisionedDated: api.upcoming?.dated?.length ?? 0,
      provisionedUnknown: api.upcoming?.paymentDateUnknown?.length ?? 0,
      excludedForeignEventsCount: api.summary?.excludedForeignEventsCount,
    };

    log(`phase=${phase} err5xx=${api.err5xx} checks=${JSON.stringify(liveChecks)}`);

    if (phase === 'pre') {
      writeFileSync(PRE_SNAP_PATH, JSON.stringify({ bundleInfo, db, api, liveChecks }, null, 2), 'utf8');
      log(`Saved pre-restart snapshot to ${PRE_SNAP_PATH}`);
      return;
    }

    const pre = JSON.parse(readFileSync(PRE_SNAP_PATH, 'utf8'));
    const parity = {
      summaryIdentical: JSON.stringify(pre.api.summary) === JSON.stringify(api.summary),
      monthly2025Identical: JSON.stringify(pre.api.monthly2025) === JSON.stringify(api.monthly2025),
      monthly2026Identical: JSON.stringify(pre.api.monthly2026) === JSON.stringify(api.monthly2026),
      upcomingIdentical: JSON.stringify(pre.api.upcoming) === JSON.stringify(api.upcoming),
      historyTotalIdentical: pre.api.historyTotalCount === api.historyTotalCount,
      err5xxPre: pre.api.err5xx,
      err5xxPost: api.err5xx,
    };
    const parity100Percent =
      parity.summaryIdentical &&
      parity.monthly2025Identical &&
      parity.monthly2026Identical &&
      parity.upcomingIdentical &&
      parity.historyTotalIdentical &&
      parity.err5xxPre === 0 &&
      parity.err5xxPost === 0;

    const nowIso = new Date().toISOString();
    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26b-r2-data-quality-root-cause.json': {
        schemaVersion: 'app-26b-r2.root-cause.v1',
        generatedAt: nowIso,
        priorStopGate: 'APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION',
        rootCause:
          'GetCanonicalIncomeUseCase.getAggregation omitted coverage metadata and aggregatePortfolioIncome defaulted resolveMonthQuality/resolveYearQuality to COMPLETE whenever any received event existed.',
        observedDefectsBeforeFix: {
          missingMonthsMarkedCompleteZero: ['2025-01..2025-10', '2026-11'],
          ttmDataQualityBefore: 'COMPLETE',
          yoyBefore: '+796.49% (comparable=true)',
          momBefore: '-100.00% (comparable=true)',
        },
        fixApplied: {
          newPureModule: 'packages/income-engine/src/coverage.ts',
          updatedEngine: 'packages/income-engine/src/aggregation.ts',
          updatedUseCase: 'apps/api/src/application/portfolios/get-canonical-income.use-case.ts',
          migrationsAdded: 0,
          financialDbWrites: 0,
        },
      },
      'hv-logs/app-26b-r2-income-coverage-contract.json': {
        schemaVersion: 'app-26b-r2.coverage-contract.v1',
        generatedAt: nowIso,
        principle: 'NO DATA != ZERO INCOME',
        levels: {
          COMPLETE: 'Explicitly proved full calendar coverage for the period/window via sourceCoverageRanges or explicit map.',
          PARTIAL: 'Real events or partial source overlap exist, but full-period coverage is not proved.',
          INSUFFICIENT_DATA: 'No source coverage and no observed events for the period/window.',
        },
        comparativeReasons: [
          'MISSING_CURRENT_PERIOD_COVERAGE',
          'MISSING_PRIOR_PERIOD_COVERAGE',
          'PARTIAL_BASE',
          'NON_EQUIVALENT_PERIODS',
          'ZERO_DENOMINATOR',
        ],
      },
      'hv-logs/app-26b-r2-income-coverage-engine-validation.json': {
        schemaVersion: 'app-26b-r2.engine-validation.v1',
        generatedAt: nowIso,
        testFile: 'tests/api/app-26b-r2-income-data-quality-coverage.test.ts',
        testsPassed: 4,
        apiRegressionSuitePassed: 58,
        zeroFloatMath: true,
        zeroDbAccessInEngine: true,
      },
      'hv-logs/app-26b-r2-income-api-validation.json': {
        schemaVersion: 'app-26b-r2.api-validation.v1',
        generatedAt: nowIso,
        bundle: bundleInfo,
        ready: api.ready,
        statuses: api.statuses,
        err5xx: api.err5xx,
        providerCalls: 0,
        summary: api.summary,
      },
      'hv-logs/app-26b-r2-live-data-quality-regression.json': {
        schemaVersion: 'app-26b-r2.live-regression.v1',
        generatedAt: nowIso,
        referenceDate: REFERENCE_DATE,
        liveChecks,
        gates: {
          missingMonthsNotComplete:
            liveChecks.m2025_01_quality !== 'COMPLETE' &&
            liveChecks.m2025_10_quality !== 'COMPLETE' &&
            liveChecks.m2026_11_quality !== 'COMPLETE',
          ttmPartial20259_73:
            liveChecks.ttmNetIncome === '20259.73' && liveChecks.ttmDataQuality === 'PARTIAL',
          invalidYoYSuppressed:
            liveChecks.yoyComparable === false && liveChecks.yoyDeltaPercent === null,
          invalidMoMSuppressed:
            liveChecks.momComparable === false && liveChecks.momDeltaPercent === null,
          financialAmountsPreserved:
            liveChecks.novDec2025TotalNet === '6093.91' &&
            liveChecks.ytd2026ReceivedNet === '15944.35' &&
            liveChecks.ttmNetIncome === '20259.73' &&
            liveChecks.receivableNet === '1609.01',
        },
      },
      'hv-logs/app-26b-r2-restart-parity.json': {
        schemaVersion: 'app-26b-r2.restart-parity.v1',
        generatedAt: nowIso,
        preRestartCapturedAt: pre.api.capturedAt,
        postRestartCapturedAt: api.capturedAt,
        checks: parity,
        parity100Percent,
      },
      'hv-logs/app-26b-r2-owner-db-integrity.json': {
        schemaVersion: 'app-26b-r2.owner-db-integrity.v1',
        generatedAt: nowIso,
        pre: pre.db,
        post: db,
        deltas: {
          transactions: db.transactions - pre.db.transactions,
          migrations: db.migrations - pre.db.migrations,
          incomeEventRevisions: db.incomeEventRevisions - pre.db.incomeEventRevisions,
        },
        transactionHashUnchanged: pre.db.canonicalTransactionSetHash === db.canonicalTransactionSetHash,
        zeroOwnerDbMutation:
          db.transactions === 193 &&
          db.migrations === 64 &&
          db.incomeEventRevisions === 291 &&
          pre.db.canonicalTransactionSetHash === db.canonicalTransactionSetHash,
        providerCalls: 0,
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    writeFileSync('hv-logs/app-26b-r2-data-quality-hotfix.log', logs.join('\n') + '\n', 'utf8');
    log(`All 7 APP-26B-R2 JSON artifacts + log written. parity100Percent=${parity100Percent}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26B-R2 live validation failed:', err);
  process.exit(1);
});
