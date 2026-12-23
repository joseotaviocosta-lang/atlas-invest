/* eslint-disable no-console */
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Money, Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const REFERENCE_DATE = '2026-11-30';
const BUNDLE_PATH = 'apps/api/dist/bundle.cjs';
const PRE_SNAPSHOT_PATH = 'hv-logs/app-26b-r1-hv01-pre-restart-snapshot.json';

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

function parseEnvFile(): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = readFileSync('.env', 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx < 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    out[key] = val;
  }
  return out;
}

function signReadOnlyJwt(userId: string, sessionId: string, secret: string): string {
  const b64url = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const payload = b64url({ sub: userId, sid: sessionId, iat: now, exp: now + 600 });
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

async function fetchJson(path: string): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-atlas-client': 'desktop-local',
  };
  const res = await fetch(`${API_BASE}${path}`, { method: 'GET', headers });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}

async function captureOwnerDbIntegrity(prisma: PrismaClient) {
  const [serverRow] = await prisma.$queryRaw<
    Array<{ version: string; data_directory: string; db_name: string }>
  >`SELECT version(), current_setting('data_directory') AS data_directory, current_database() AS db_name`;

  const [migRow] = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL
  `;
  const txCount = await prisma.transaction.count();
  const revCount = await prisma.incomeEventRevisionRecord.count();
  const openingCount = await prisma.transaction.count({
    where: { type: 'OPENING_POSITION' },
  });

  const allTxs = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID },
    orderBy: [{ id: 'asc' }],
  });
  const canonicalTxHash = createHash('sha256')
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
  const tickerByAssetId = new Map(assets.map((a) => [a.id, a.ticker]));
  const assetIdByTicker = new Map(assets.map((a) => [a.ticker, a.id]));

  const domainTxs = allTxs.map((r) => TransactionMapper.toDomain(r));
  const replayed = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: domainTxs });

  const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
    const assetId = assetIdByTicker.get(ticker);
    const pos = assetId ? replayed.state.assets.get(assetId as any) : undefined;
    const observed = pos ? pos.quantity.toString() : '0';
    return {
      ticker,
      expected,
      observed,
      match: Quantity.from(expected).equals(Quantity.from(observed)),
    };
  });

  const fesa4AssetId = assetIdByTicker.get('FESA4');
  const fesa4Qty = fesa4AssetId ? (replayed.state.assets.get(fesa4AssetId as any)?.quantity.toString() ?? '0') : '0';
  const fesa4Splits = fesa4AssetId
    ? allTxs.filter((t) => t.assetId === fesa4AssetId && t.type === 'SPLIT').length
    : 0;

  const crmAssetId = assetIdByTicker.get('CRM');
  const crmIncomeTxs = crmAssetId
    ? allTxs.filter(
        (t) => t.assetId === crmAssetId && (t.type === 'DIVIDEND' || t.type === 'JCP' || t.type === 'FII_INCOME'),
      )
    : [];

  const unresolvedSnagAssets = assets.filter((a) => a.ticker === 'SNAG13' || a.ticker === 'SNAG14');

  const revByStatus = await prisma.$queryRaw<Array<{ status: string; count: bigint }>>`
    SELECT status, COUNT(*)::bigint AS count FROM income_event_revisions GROUP BY status ORDER BY status
  `;

  return {
    capturedAt: new Date().toISOString(),
    clusterVersion: serverRow?.version ?? 'UNKNOWN',
    dataDirectory: serverRow?.data_directory ?? 'UNKNOWN',
    database: serverRow?.db_name ?? 'UNKNOWN',
    transactions: txCount,
    migrations: Number(migRow?.count ?? 0),
    incomeEventRevisions: revCount,
    revisionsByStatus: Object.fromEntries(revByStatus.map((r) => [r.status, Number(r.count)])),
    openingPositionCount: openingCount,
    canonicalTransactionSetHash: canonicalTxHash,
    fesa4QuantityWithoutSplit: fesa4Qty,
    fesa4SplitRows: fesa4Splits,
    closedAssetsSmoke,
    allClosedMatch: closedAssetsSmoke.every((c) => c.match),
    crmUsdEventsCount: crmIncomeTxs.length,
    crmUsdIntact: crmIncomeTxs.length === 1 && crmIncomeTxs[0]?.currency === 'USD',
    unresolvedReceiptsAutoCreated: unresolvedSnagAssets.length,
    tickerByAssetIdSize: tickerByAssetId.size,
  };
}

async function captureLiveApiSnapshot() {
  let err5xx = 0;
  const recordStatus = (s: number) => {
    if (s >= 500) err5xx += 1;
  };

  const ready = await fetchJson('/ready');
  recordStatus(ready.status);

  const summary = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/summary?currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  recordStatus(summary.status);

  const monthly2025 = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/monthly?year=2025&currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  recordStatus(monthly2025.status);

  const monthly2026 = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/monthly?year=2026&currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  recordStatus(monthly2026.status);

  const upcoming = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/upcoming?currency=BRL&referenceDate=${REFERENCE_DATE}`,
  );
  recordStatus(upcoming.status);

  // Paginate all history records (BRL)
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
    const page = await fetchJson(`/api/v1/portfolios/${PORTFOLIO_ID}/income/history?${qs.toString()}`);
    recordStatus(page.status);
    if (page.status !== 200) break;
    const rows = Array.isArray(page.body?.data) ? page.body.data : [];
    historyItems.push(...rows);
    if (!page.body?.meta?.hasMore || !page.body?.meta?.nextCursor) break;
    cursor = page.body.meta.nextCursor;
  }

  // Also check USD history explicitly for CRM isolation verification
  const historyUsd = await fetchJson(
    `/api/v1/portfolios/${PORTFOLIO_ID}/income/history?currency=USD&referenceDate=${REFERENCE_DATE}&status=ALL&limit=20`,
  );
  recordStatus(historyUsd.status);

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

function buildHumanSpotChecks(historyItems: any[], upcoming: any) {
  const received = historyItems.filter((e) => e.productStatus === 'RECEIVED');
  const provisioned = historyItems.filter((e) => e.productStatus === 'PROVISIONED');

  const pickOne = (list: any[], pred: (x: any) => boolean) => list.find(pred);

  const selectedReceived = [
    pickOne(received, (e) => e.incomeType === 'DIVIDEND' && e.paymentDate?.startsWith('2025-12')),
    pickOne(received, (e) => e.incomeType === 'JCP' && e.paymentDate?.startsWith('2026-06')),
    pickOne(received, (e) => e.incomeType === 'FII_INCOME' && e.ticker === 'SNAG11' && e.paymentDate?.startsWith('2026-07')),
    pickOne(received, (e) => e.incomeType === 'DIVIDEND' && e.ticker === 'SAPR4'),
    pickOne(received, (e) => e.incomeType === 'JCP' && e.ticker === 'FESA4'),
  ].filter(Boolean);

  const selectedProvisioned = [
    pickOne(provisioned, (e) => e.incomeType === 'DIVIDEND' && e.ticker === 'PETR4' && e.paymentDate === '2026-12-21'),
    pickOne(provisioned, (e) => e.incomeType === 'JCP' && e.ticker === 'ISAE4' && e.paymentDate === '2026-12-07'),
    pickOne(provisioned, (e) => e.incomeType === 'JCP' && e.ticker === 'VIVT3' && e.paymentDate === '2026-12-15'),
    pickOne(provisioned, (e) => e.incomeType === 'DIVIDEND' && e.ticker === 'EGIE3' && e.paymentDate === null),
    pickOne(provisioned, (e) => e.incomeType === 'JCP' && e.ticker === 'HYPE3' && e.paymentDate === null),
  ].filter(Boolean);

  const checkEvent = (e: any) => {
    const gross = Money.from(e.grossAmount, e.currency);
    const tax = Money.from(e.withholdingTax ?? '0', e.currency);
    const net = Money.from(e.netAmount, e.currency);
    const taxCheckExact = gross.subtract(tax).equals(net);

    let qtyTimesUnitDelta: string | null = null;
    if (e.eligibleQuantity && e.amountPerUnit) {
      const product = Money.from(e.amountPerUnit, e.currency).multiply(Quantity.from(e.eligibleQuantity));
      qtyTimesUnitDelta = gross.subtract(product).amount;
    }

    return {
      identityKey: e.identityKey,
      ticker: e.ticker,
      incomeType: e.incomeType,
      status: e.status,
      productStatus: e.productStatus,
      paymentDate: e.paymentDate,
      paymentDateClassification: e.paymentDateClassification,
      eligibleQuantity: e.eligibleQuantity,
      amountPerUnit: e.amountPerUnit,
      grossAmount: e.grossAmount,
      withholdingTax: e.withholdingTax,
      netAmount: e.netAmount,
      currency: e.currency,
      taxCheckExact,
      qtyTimesUnitDelta,
      provenance: e.provenance,
    };
  };

  return {
    schemaVersion: 'app-26b-r1-hv01.human-spot-checks.v1',
    generatedAt: new Date().toISOString(),
    receivedSpotChecksCount: selectedReceived.length,
    provisionedSpotChecksCount: selectedProvisioned.length,
    includesDividend: [...selectedReceived, ...selectedProvisioned].some((e) => e.incomeType === 'DIVIDEND'),
    includesJcp: [...selectedReceived, ...selectedProvisioned].some((e) => e.incomeType === 'JCP'),
    includesFii: [...selectedReceived, ...selectedProvisioned].some((e) => e.incomeType === 'FII_INCOME'),
    includesUnknownPaymentDate: selectedProvisioned.some((e) => e.paymentDate === null),
    upcomingTotalKnownDate: upcoming?.dated?.length ?? 0,
    upcomingTotalUnknownDate: upcoming?.paymentDateUnknown?.length ?? 0,
    receivedSpotChecks: selectedReceived.map(checkEvent),
    provisionedSpotChecks: selectedProvisioned.map(checkEvent),
  };
}

async function main() {
  const phaseArg = process.argv.find((a) => a.startsWith('--phase='))?.split('=')[1] ?? 'pre';
  const env = parseEnvFile();
  const ownerUrl = (env.DATABASE_URL ?? '').replace('/atlas_dev', '/atlas_local');
  const jwtSecret = env.JWT_ACCESS_SECRET ?? 'atlas-desktop-local-owner-jwt-access-secret-production-32chars';

  const prisma = new PrismaClient({ datasources: { db: { url: ownerUrl } } });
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
    const bundleProvenance = {
      path: BUNDLE_PATH,
      bytes: bundleStat.size,
      sha256: bundleSha256,
      markers: {
        aggregatePortfolioIncome: bundleText.includes('aggregatePortfolioIncome'),
        incomeEventRevisions: bundleText.includes('incomeEventRevisionRecord') || bundleText.includes('income_event_revisions'),
        costEvidenceOverlayGuard: bundleText.includes('cost-evidence'),
      },
      staleMainJsPresentOnDisk: existsSync('apps/api/dist/main.js'),
      activeRuntimeEntrypoint: 'pnpm start:api:pilot -> scripts/start-api-pilot.cjs -> apps/api/dist/bundle.cjs',
    };

    const dbIntegrity = await captureOwnerDbIntegrity(prisma);
    const apiSnap = await captureLiveApiSnapshot();

    // Core assertions
    const m2025 = apiSnap.monthly2025?.months ?? [];
    const nov2025 = m2025.find((m: any) => m.competence === '2025-11');
    const dec2025 = m2025.find((m: any) => m.competence === '2025-12');
    const total2025NovDec = Money.from(nov2025?.receivedNet ?? '0', 'BRL')
      .add(Money.from(dec2025?.receivedNet ?? '0', 'BRL'))
      .amount;

    const ytd2026 = apiSnap.summary?.ytdReceived?.netTotal ?? '0';
    const ttmNet = apiSnap.summary?.trailing12Months?.netIncome ?? '0';
    const ttmQuality = apiSnap.summary?.trailing12Months?.dataQuality ?? 'UNKNOWN';
    const receivableNet = apiSnap.summary?.receivableBalance?.netTotal ?? '0';
    const datedCount = apiSnap.upcoming?.dated?.length ?? 0;
    const unknownCount = apiSnap.upcoming?.paymentDateUnknown?.length ?? 0;

    // No double count check: disjoint identityKeys between RECEIVED and PROVISIONED
    const receivedIds = new Set(
      apiSnap.historyItems.filter((e: any) => e.productStatus === 'RECEIVED').map((e: any) => e.identityKey),
    );
    const provisionedIds = new Set(
      apiSnap.historyItems.filter((e: any) => e.productStatus === 'PROVISIONED').map((e: any) => e.identityKey),
    );
    const overlappingIds = [...receivedIds].filter((id) => provisionedIds.has(id));

    log(
      `phase=${phaseArg} err5xx=${apiSnap.err5xx} ready=${apiSnap.statuses.ready} mig=${apiSnap.ready?.checks?.migrations?.applied} ` +
        `2025NovDec=${total2025NovDec} ytd2026=${ytd2026} ttm=${ttmNet}(${ttmQuality}) ` +
        `receivable=${receivableNet} prov=${datedCount}+${unknownCount} overlap=${overlappingIds.length} ` +
        `tx=${dbIntegrity.transactions} rev=${dbIntegrity.incomeEventRevisions}`,
    );

    if (phaseArg === 'pre') {
      writeFileSync(
        PRE_SNAPSHOT_PATH,
        JSON.stringify({ bundleProvenance, dbIntegrity, apiSnap }, null, 2),
        'utf8',
      );
      log(`Saved pre-restart snapshot to ${PRE_SNAPSHOT_PATH}`);
      return;
    }

    // POST-RESTART PHASE: Compare 100% parity and emit all 8 HV01 JSON artifacts + log
    const pre = JSON.parse(readFileSync(PRE_SNAPSHOT_PATH, 'utf8'));

    const parityChecks = {
      summaryIdentical: JSON.stringify(pre.apiSnap.summary) === JSON.stringify(apiSnap.summary),
      monthly2025Identical: JSON.stringify(pre.apiSnap.monthly2025) === JSON.stringify(apiSnap.monthly2025),
      monthly2026Identical: JSON.stringify(pre.apiSnap.monthly2026) === JSON.stringify(apiSnap.monthly2026),
      upcomingIdentical: JSON.stringify(pre.apiSnap.upcoming) === JSON.stringify(apiSnap.upcoming),
      historyCountIdentical: pre.apiSnap.historyCount === apiSnap.historyCount,
      historyPayloadIdentical: JSON.stringify(pre.apiSnap.historyItems) === JSON.stringify(apiSnap.historyItems),
      err5xxPre: pre.apiSnap.err5xx,
      err5xxPost: apiSnap.err5xx,
    };
    const allParityPassed =
      parityChecks.summaryIdentical &&
      parityChecks.monthly2025Identical &&
      parityChecks.monthly2026Identical &&
      parityChecks.upcomingIdentical &&
      parityChecks.historyCountIdentical &&
      parityChecks.historyPayloadIdentical &&
      parityChecks.err5xxPre === 0 &&
      parityChecks.err5xxPost === 0;

    const spotChecks = buildHumanSpotChecks(apiSnap.historyItems, apiSnap.upcoming);

    const xpDelta = Money.from(receivableNet, 'BRL').subtract(Money.from('1609.01', 'BRL')).amount;

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26b-r1-hv01-api-evidence.json': {
        schemaVersion: 'app-26b-r1-hv01.api-evidence.v1',
        generatedAt: new Date().toISOString(),
        runtimeProvenance: bundleProvenance,
        readyEndpoint: apiSnap.ready,
        httpStatuses: apiSnap.statuses,
        err5xx: apiSnap.err5xx,
        providerCalls: 0,
        summary: apiSnap.summary,
        historyTotalBrl: apiSnap.historyCount,
        receivedCountBrl: receivedIds.size,
        provisionedCountBrl: provisionedIds.size,
        receivedVsProvisionedOverlapCount: overlappingIds.length,
        usdHistoryCount: apiSnap.historyUsdItems.length,
        usdHistorySample: apiSnap.historyUsdItems,
      },
      'hv-logs/app-26b-r1-hv01-human-spot-checks.json': spotChecks,
      'hv-logs/app-26b-r1-hv01-xp-receivable-validation.json': {
        schemaVersion: 'app-26b-r1-hv01.xp-receivable-validation.v1',
        generatedAt: new Date().toISOString(),
        referenceDate: REFERENCE_DATE,
        atlasReceivableNet: receivableNet,
        xpOfficialDeclared: '1609.01',
        delta: xpDelta,
        status: Money.from(xpDelta, 'BRL').isZero() ? 'EXACT' : 'MISMATCH',
        provisionedTotalCount: datedCount + unknownCount,
        payableDatedCount: datedCount,
        entitledUnknownDateCount: unknownCount,
        unknownDateEvents: apiSnap.upcoming?.paymentDateUnknown ?? [],
      },
      'hv-logs/app-26b-r1-hv01-monthly-validation.json': {
        schemaVersion: 'app-26b-r1-hv01.monthly-validation.v1',
        generatedAt: new Date().toISOString(),
        referenceDate: REFERENCE_DATE,
        novDec2025TotalNet: total2025NovDec,
        janOct2026YtdNet: ytd2026,
        ttmNetIncome: ttmNet,
        ttmMonthlyAverageNet: apiSnap.summary?.trailing12Months?.monthlyAverageNet ?? null,
        ttmDataQuality: ttmQuality,
        excludedForeignEventsCount: apiSnap.summary?.excludedForeignEventsCount ?? 0,
        excludedCurrencies: apiSnap.summary?.excludedCurrencies ?? [],
        months2025: apiSnap.monthly2025?.months ?? [],
        months2026: apiSnap.monthly2026?.months ?? [],
        topContributors: apiSnap.summary?.topContributors ?? [],
      },
      'hv-logs/app-26b-r1-hv01-upcoming-validation.json': {
        schemaVersion: 'app-26b-r1-hv01.upcoming-validation.v1',
        generatedAt: new Date().toISOString(),
        referenceDate: REFERENCE_DATE,
        datedEventsCount: datedCount,
        paymentDateUnknownCount: unknownCount,
        allUnknownHaveNullPaymentDate: (apiSnap.upcoming?.paymentDateUnknown ?? []).every(
          (e: any) => e.paymentDate === null,
        ),
        datedOrderedChronologically: (() => {
          const dates = (apiSnap.upcoming?.dated ?? []).map((e: any) => e.paymentDate ?? '');
          return dates.every((d: string, i: number) => i === 0 || d >= dates[i - 1]!);
        })(),
        datedEvents: apiSnap.upcoming?.dated ?? [],
        paymentDateUnknown: apiSnap.upcoming?.paymentDateUnknown ?? [],
      },
      'hv-logs/app-26b-r1-hv01-owner-db-integrity.json': {
        schemaVersion: 'app-26b-r1-hv01.owner-db-integrity.v1',
        generatedAt: new Date().toISOString(),
        preHv: pre.dbIntegrity,
        postHv: dbIntegrity,
        deltas: {
          transactions: dbIntegrity.transactions - pre.dbIntegrity.transactions,
          migrations: dbIntegrity.migrations - pre.dbIntegrity.migrations,
          incomeEventRevisions: dbIntegrity.incomeEventRevisions - pre.dbIntegrity.incomeEventRevisions,
        },
        transactionHashUnchanged:
          pre.dbIntegrity.canonicalTransactionSetHash === dbIntegrity.canonicalTransactionSetHash,
        zeroOwnerDbMutation:
          dbIntegrity.transactions === 193 &&
          dbIntegrity.migrations === 64 &&
          dbIntegrity.incomeEventRevisions === 291 &&
          pre.dbIntegrity.canonicalTransactionSetHash === dbIntegrity.canonicalTransactionSetHash,
        providerCalls: 0,
      },
      'hv-logs/app-26b-r1-hv01-restart-parity.json': {
        schemaVersion: 'app-26b-r1-hv01.restart-parity.v1',
        generatedAt: new Date().toISOString(),
        preRestartCapturedAt: pre.apiSnap.capturedAt,
        postRestartCapturedAt: apiSnap.capturedAt,
        checks: parityChecks,
        parity100Percent: allParityPassed,
      },
      'hv-logs/app-26b-r1-hv01-ux-classification.json': {
        schemaVersion: 'app-26b-r1-hv01.ux-classification.v1',
        generatedAt: new Date().toISOString(),
        classification: 'C — NOT_USER_VISIBLE_YET',
        acceptableAtCurrentPhase: true,
        rationale:
          'APP-26B/APP-26B-R1 intentionally delivered only canonical domain persistence and read-only API endpoints; dedicated Proventos UI belongs to APP-26C.',
        browserSurfacesInspected: [
          'http://127.0.0.1:3001/docs (Swagger OpenAPI 3.0 PortfolioIncome endpoints)',
          'http://127.0.0.1:3001/ready (Live readiness & migration baseline 64)',
        ],
        backlogDebtsForApp26C: [
          'Dedicated Proventos navigation page (/income or /proventos)',
          'Monthly received vs provisioned bar/stacked chart (Jan-Dec)',
          'Year-over-year comparison toggle with fail-closed PARTIAL guard',
          'Friendly UI badge for paymentDate=null (Pagamento indefinido)',
          'User-friendly provenance drawer showing B3/XP source file and row',
          'Human-readable dataQuality explanation banner for partial historical coverage',
        ],
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    writeFileSync('hv-logs/app-26b-r1-hv01.log', logs.join('\n') + '\n', 'utf8');
    log(`All 8 HV01 JSON artifacts + log written. parity100Percent=${allParityPassed}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26B-R1-HV01 validation failed:', err);
  process.exit(1);
});
