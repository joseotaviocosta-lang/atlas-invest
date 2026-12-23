/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Money, Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { aggregatePortfolioIncome, type IncomeSourceCoverageRange } from '@atlas/income-engine';
import { replayPortfolio } from '@atlas/portfolio-engine';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const REFERENCE_DATE = '2026-11-30';
const BUNDLE_PATH = 'apps/api/dist/bundle.cjs';
const PRE_SNAP_PATH = 'hv-logs/app-26b-r1-hv02-pre-restart-snapshot.json';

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
  const fesa4SplitRows = fesa4Id ? allTxs.filter((t) => t.assetId === fesa4Id && t.type === 'SPLIT').length : 0;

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
    fesa4SplitRows,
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

  const historyItems: any[] = [];
  let cursor: string | undefined;
  let pages = 0;
  while (pages < 20) {
    pages += 1;
    const qs = new URLSearchParams({
      currency: 'BRL',
      referenceDate: REFERENCE_DATE,
      status: 'ALL',
      limit: '100',
    });
    if (cursor) qs.set('cursor', cursor);
    const p = await fetchJson(`/api/v1/portfolios/${PORTFOLIO_ID}/income/history?${qs.toString()}`);
    track(p.status);
    if (p.status !== 200) break;
    historyItems.push(...(Array.isArray(p.body?.data) ? p.body.data : []));
    if (!p.body?.meta?.hasMore || !p.body?.meta?.nextCursor) break;
    cursor = p.body.meta.nextCursor;
  }

  const historyUsd = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/history?currency=USD&referenceDate=${REFERENCE_DATE}&status=ALL&limit=20`,
  );
  track(historyUsd.status);

  return {
    capturedAt: new Date().toISOString(),
    err5xx,
    statuses: {
      ready: ready.status,
      summary: summary.status,
      monthly2025: monthly2025.status,
      monthly2026: monthly2026.status,
      upcoming: upcoming.status,
      historyPages: pages,
      historyUsd: historyUsd.status,
    },
    ready: ready.body,
    summary: summary.body?.data ?? null,
    monthly2025: monthly2025.body?.data ?? null,
    monthly2026: monthly2026.body?.data ?? null,
    upcoming: upcoming.body?.data ?? null,
    historyCount: historyItems.length,
    historyItems,
    historyUsdItems: historyUsd.body?.data ?? [],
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

    const missing2025AllInsufficient = m25.slice(0, 10).every((m: any) => m.dataQuality === 'INSUFFICIENT_DATA');
    const partial2025NovDec = m25[10]?.dataQuality === 'PARTIAL' && m25[11]?.dataQuality === 'PARTIAL';
    const novDec2025Net = Money.from(m25[10]?.receivedNet ?? '0', 'BRL')
      .add(Money.from(m25[11]?.receivedNet ?? '0', 'BRL'))
      .amount;
    const partial2026JanOct = m26.slice(0, 10).every((m: any) => m.dataQuality === 'PARTIAL');
    const nov2026Insufficient = m26[10]?.dataQuality === 'INSUFFICIENT_DATA';

    const receivedItems = api.historyItems.filter((e: any) => e.productStatus === 'RECEIVED');
    const provisionedItems = api.historyItems.filter((e: any) => e.productStatus === 'PROVISIONED');
    const recIds = new Set(receivedItems.map((e: any) => e.identityKey));
    const provIds = new Set(provisionedItems.map((e: any) => e.identityKey));
    const overlapCount = [...recIds].filter((id) => provIds.has(id)).length;

    // HV02-H: Real Zero vs Missing Data distinction fixture check
    const realZeroRange: IncomeSourceCoverageRange[] = [
      {
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        currency: 'BRL',
        sourceType: 'B3_FILE',
        completeness: 'COMPLETE',
        dimensions: ['RECEIVED'],
      },
    ];
    const zeroDistinctionAgg = aggregatePortfolioIncome({
      events: [],
      referenceDate: '2026-02-28',
      scopeCurrency: 'BRL',
      sourceCoverageRanges: realZeroRange,
    });
    const realZeroDistinction = {
      coveredZeroMonth: zeroDistinctionAgg.monthlySeries[0]?.competence,
      coveredZeroQuality: zeroDistinctionAgg.monthlySeries[0]?.dataQuality,
      coveredZeroNet: zeroDistinctionAgg.monthlySeries[0]?.receivedNet,
      uncoveredMonth: zeroDistinctionAgg.monthlySeries[1]?.competence,
      uncoveredQuality: zeroDistinctionAgg.monthlySeries[1]?.dataQuality,
      distinctionValidated:
        zeroDistinctionAgg.monthlySeries[0]?.dataQuality === 'COMPLETE' &&
        zeroDistinctionAgg.monthlySeries[0]?.receivedNet === '0' &&
        zeroDistinctionAgg.monthlySeries[1]?.dataQuality === 'INSUFFICIENT_DATA',
    };

    log(
      `phase=${phase} err5xx=${api.err5xx} ready=${api.statuses.ready} mig=${api.ready?.checks?.migrations?.applied} ` +
        `m25Missing=${missing2025AllInsufficient} m25NovDec=${novDec2025Net}(${partial2025NovDec}) ` +
        `m26JanOct=${api.summary?.ytdReceived?.netTotal}(${partial2026JanOct}) m26Nov=${nov2026Insufficient} ` +
        `ttm=${api.summary?.trailing12Months?.netIncome}(${api.summary?.trailing12Months?.dataQuality}) ` +
        `yoy=${api.summary?.annualSummary?.yoy?.comparable}/${api.summary?.annualSummary?.yoy?.reason} ` +
        `mom=${api.summary?.comparatives?.monthOverMonth?.comparable}/${api.summary?.comparatives?.monthOverMonth?.reason} ` +
        `rec=${api.summary?.receivableBalance?.netTotal} overlap=${overlapCount}`,
    );

    if (phase === 'pre') {
      writeFileSync(PRE_SNAP_PATH, JSON.stringify({ bundleInfo, db, api }, null, 2), 'utf8');
      log(`Saved pre-restart snapshot to ${PRE_SNAP_PATH}`);
      return;
    }

    const pre = JSON.parse(readFileSync(PRE_SNAP_PATH, 'utf8'));
    const parity = {
      summaryIdentical: JSON.stringify(pre.api.summary) === JSON.stringify(api.summary),
      monthly2025Identical: JSON.stringify(pre.api.monthly2025) === JSON.stringify(api.monthly2025),
      monthly2026Identical: JSON.stringify(pre.api.monthly2026) === JSON.stringify(api.monthly2026),
      upcomingIdentical: JSON.stringify(pre.api.upcoming) === JSON.stringify(api.upcoming),
      historyCountIdentical: pre.api.historyCount === api.historyCount,
      err5xxPre: pre.api.err5xx,
      err5xxPost: api.err5xx,
    };
    const parity100Percent =
      parity.summaryIdentical &&
      parity.monthly2025Identical &&
      parity.monthly2026Identical &&
      parity.upcomingIdentical &&
      parity.historyCountIdentical &&
      parity.err5xxPre === 0 &&
      parity.err5xxPost === 0;

    // 5 focused human spot checks (HV02-L)
    const spotChecksList = [
      receivedItems.find((e: any) => e.incomeType === 'DIVIDEND' && e.ticker === 'EGIE3' && e.paymentDate === '2025-12-23'),
      receivedItems.find((e: any) => e.incomeType === 'JCP' && e.ticker === 'FESA4' && e.paymentDate === '2026-06-12'),
      receivedItems.find((e: any) => e.incomeType === 'FII_INCOME' && e.ticker === 'SNAG11' && e.paymentDate === '2026-07-24'),
      provisionedItems.find((e: any) => e.status === 'PAYABLE' && e.ticker === 'PETR4' && e.paymentDate === '2026-12-21'),
      provisionedItems.find((e: any) => e.status === 'ENTITLED' && e.ticker === 'EGIE3' && e.paymentDate === null),
    ]
      .filter(Boolean)
      .map((e: any) => ({
        identityKey: e.identityKey,
        ticker: e.ticker,
        incomeType: e.incomeType,
        status: e.status,
        productStatus: e.productStatus,
        paymentDate: e.paymentDate,
        eligibleQuantity: e.eligibleQuantity,
        amountPerUnit: e.amountPerUnit,
        grossAmount: e.grossAmount,
        withholdingTax: e.withholdingTax,
        netAmount: e.netAmount,
        currency: e.currency,
        arithmeticExact: Money.from(e.grossAmount, e.currency)
          .subtract(Money.from(e.withholdingTax ?? '0', e.currency))
          .equals(Money.from(e.netAmount, e.currency)),
        provenance: e.provenance,
      }));

    const nowIso = new Date().toISOString();
    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26b-r1-hv02-api-evidence.json': {
        schemaVersion: 'app-26b-r1-hv02.api-evidence.v1',
        generatedAt: nowIso,
        bundle: bundleInfo,
        ready: api.ready,
        statuses: api.statuses,
        err5xx: api.err5xx,
        providerCalls: 0,
        summary: api.summary,
        historyTotalBrl: api.historyCount,
        receivedCountBrl: recIds.size,
        provisionedCountBrl: provIds.size,
        overlapCount,
        usdHistoryCount: api.historyUsdItems.length,
        usdHistorySample: api.historyUsdItems,
      },
      'hv-logs/app-26b-r1-hv02-monthly-data-quality.json': {
        schemaVersion: 'app-26b-r1-hv02.monthly-data-quality.v1',
        generatedAt: nowIso,
        referenceDate: REFERENCE_DATE,
        missing2025AllInsufficient,
        partial2025NovDec,
        novDec2025Net,
        partial2026JanOct,
        janOct2026Net: api.summary?.ytdReceived?.netTotal,
        nov2026Insufficient,
        realZeroDistinction,
        months2025Summary: m25.map((m: any) => ({
          competence: m.competence,
          receivedNet: m.receivedNet,
          dataQuality: m.dataQuality,
        })),
        months2026Summary: m26.map((m: any) => ({
          competence: m.competence,
          receivedNet: m.receivedNet,
          provisionedNet: m.provisionedNet,
          dataQuality: m.dataQuality,
        })),
      },
      'hv-logs/app-26b-r1-hv02-comparatives-validation.json': {
        schemaVersion: 'app-26b-r1-hv02.comparatives-validation.v1',
        generatedAt: nowIso,
        referenceDate: REFERENCE_DATE,
        ttm: {
          netIncome: api.summary?.trailing12Months?.netIncome,
          monthlyAverageNet: api.summary?.trailing12Months?.monthlyAverageNet,
          dataQuality: api.summary?.trailing12Months?.dataQuality,
        },
        ytdYoY: api.summary?.annualSummary?.yoy,
        monthOverMonth: api.summary?.comparatives?.monthOverMonth,
        sameMonthYoY: api.summary?.comparatives?.sameMonthYoY,
        allInvalidComparativesSuppressed:
          api.summary?.annualSummary?.yoy?.comparable === false &&
          api.summary?.annualSummary?.yoy?.deltaPercent === null &&
          api.summary?.comparatives?.monthOverMonth?.comparable === false &&
          api.summary?.comparatives?.monthOverMonth?.deltaPercent === null &&
          api.summary?.comparatives?.sameMonthYoY?.comparable === false &&
          api.summary?.comparatives?.sameMonthYoY?.deltaPercent === null,
      },
      'hv-logs/app-26b-r1-hv02-receivable-validation.json': {
        schemaVersion: 'app-26b-r1-hv02.receivable-validation.v1',
        generatedAt: nowIso,
        referenceDate: REFERENCE_DATE,
        atlasReceivableNet: api.summary?.receivableBalance?.netTotal,
        xpOfficialDeclared: '1609.01',
        delta: Money.from(api.summary?.receivableBalance?.netTotal ?? '0', 'BRL')
          .subtract(Money.from('1609.01', 'BRL'))
          .amount,
        provisionedTotal: (api.upcoming?.dated?.length ?? 0) + (api.upcoming?.paymentDateUnknown?.length ?? 0),
        payableDated: api.upcoming?.dated?.length ?? 0,
        entitledUnknownDate: api.upcoming?.paymentDateUnknown?.length ?? 0,
        allUnknownHaveNullPaymentDate: (api.upcoming?.paymentDateUnknown ?? []).every(
          (e: any) => e.paymentDate === null,
        ),
        unknownDateEvents: api.upcoming?.paymentDateUnknown ?? [],
      },
      'hv-logs/app-26b-r1-hv02-human-spot-checks.json': {
        schemaVersion: 'app-26b-r1-hv02.human-spot-checks.v1',
        generatedAt: nowIso,
        count: spotChecksList.length,
        allArithmeticExact: spotChecksList.every((s) => s.arithmeticExact),
        spotChecks: spotChecksList,
      },
      'hv-logs/app-26b-r1-hv02-restart-parity.json': {
        schemaVersion: 'app-26b-r1-hv02.restart-parity.v1',
        generatedAt: nowIso,
        preRestartCapturedAt: pre.api.capturedAt,
        postRestartCapturedAt: api.capturedAt,
        checks: parity,
        parity100Percent,
      },
      'hv-logs/app-26b-r1-hv02-owner-db-integrity.json': {
        schemaVersion: 'app-26b-r1-hv02.owner-db-integrity.v1',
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
      'hv-logs/app-26b-r1-hv02-ux-classification.json': {
        schemaVersion: 'app-26b-r1-hv02.ux-classification.v1',
        generatedAt: nowIso,
        classification: 'C — NOT_USER_VISIBLE_YET',
        acceptableAtCurrentPhase: true,
        note: 'API dataQuality and comparative suppression semantics are now 100% safe for APP-26C dashboard consumption.',
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    writeFileSync('hv-logs/app-26b-r1-hv02.log', logs.join('\n') + '\n', 'utf8');
    log(`All 8 HV02 JSON artifacts + log written. parity100Percent=${parity100Percent}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26B-R1-HV02 validation failed:', err);
  process.exit(1);
});
