/* eslint-disable no-console */
// APP-26D-R1-HV01 RESUME driver (human validation). DRY-RUN ONLY.
// Modes:
//   baseline              -> capture canonical + provider-table baseline, write hv-logs/app-26d-r1-hv01-baseline-resume.json
//   scan                    -> secret literal scan (count only), print secretLeakMatches=N
//   dryrun <label> <stocksCsv> <fiisCsv> <startDate?>  -> one RunIncomeProviderDryRunUseCase.execute, write hv-logs/app-26d-r1-hv01-<label>.json
//   mockfail                -> mock timeout/malformed/429 adapter tests (zero real calls)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import {
  AssetRepository,
  IncomeEventObservationRepository,
  IncomeEventRevisionRepository,
  IncomeProviderSyncRunRepository,
  TransactionMapper,
  TransactionRepository,
} from '@atlas/database';
import {
  aggregatePortfolioIncome,
  deriveSourceCoverageRangesFromEvents,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
} from '@atlas/income-engine';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  BrapiIncomeProviderAdapter,
  redactProviderSecret,
} from '../apps/api/src/infrastructure/income-providers/brapi-income.provider';
import { RunIncomeProviderDryRunUseCase } from '../apps/api/src/application/portfolios/run-income-provider-dry-run.use-case';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

function getOwnerUrl(): string {
  const line = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
  return line.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
}

function sha(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

async function canonicalEvents(prisma: PrismaClient) {
  const revRepo = new IncomeEventRevisionRepository(prisma);
  const rawRevs = await revRepo.findByPortfolioId(PORTFOLIO_ID);
  const assets = await prisma.asset.findMany({ select: { id: true, ticker: true, type: true } });
  const tickerByAssetId = new Map(assets.map((a) => [a.id, a.ticker]));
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
  return { rawRevs, assets, tickerByAssetId, events: projectCanonicalIncomeEvents({ revisions: revInputs }) };
}

async function snapshot(prisma: PrismaClient, label: string) {
  const [srv] = await prisma.$queryRaw<Array<{ version: string; data_directory: string }>>`
    SELECT version(), current_setting('data_directory') AS data_directory`;
  const [mig] = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
  const url = getOwnerUrl();
  const u = new URL(url.replace(/\?.*$/, ''));
  const txCount = await prisma.transaction.count();
  const revCount = await prisma.incomeEventRevisionRecord.count();
  const obsCount = await prisma.incomeEventObservationRecord.count();
  const runCount = await prisma.incomeProviderSyncRunRecord.count();
  const allTxs = await prisma.transaction.findMany({ where: { portfolioId: PORTFOLIO_ID }, orderBy: [{ id: 'asc' }] });
  const txHash = sha(allTxs.map((t) => [t.id, t.type, t.assetId, t.accountId, t.tradeDate.toISOString().slice(0, 10), t.quantity?.toString() ?? '', t.unitPrice?.toString() ?? '', (t as any).grossAmount?.toString() ?? '', (t as any).netAmount?.toString() ?? '', t.currency].join('|')).join('\n'));
  const rawRevsAll = await prisma.incomeEventRevisionRecord.findMany({ orderBy: [{ id: 'asc' }] });
  const revHash = sha(rawRevsAll.map((r) => [r.id, r.portfolioId, r.accountId, r.assetId, r.incomeType, r.status, r.currency, r.recordDate ?? '', r.paymentDate ?? '', r.eligibleQuantity ?? '', r.amountPerUnit ?? '', r.grossAmount, r.netAmount, r.identityKey, String(r.revisionNumber)].join('|')).join('\n'));
  const { events, assets, tickerByAssetId } = await canonicalEvents(prisma);
  const replayed = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: allTxs.map((r) => TransactionMapper.toDomain(r)) });
  const qtyByTicker: Record<string, string> = {};
  for (const a of assets) qtyByTicker[a.ticker] = replayed.state.assets.get(a.id as any)?.quantity.toString() ?? '0';
  const dashboards: Record<string, unknown> = {};
  for (const ref of ['2026-11-30', '2026-12-18']) {
    const agg = aggregatePortfolioIncome({ events, referenceDate: ref, scopeCurrency: 'BRL', sourceCoverageRanges: deriveSourceCoverageRangesFromEvents(events, 'BRL') });
    dashboards[ref] = { receivableNet: agg.receivableBalance.netTotal, ytdReceivedNet: agg.summary.ytdReceived.netTotal, ttmNet: agg.summary.trailing12Months.netIncome, ttmQuality: agg.summary.trailing12Months.dataQuality };
  }
  // income inventory by ticker
  const byTicker = new Map<string, { count: number; types: Record<string, number>; statuses: Record<string, number>; sources: Record<string, number>; latestPaymentDate: string | null; upcoming: number }>();
  for (const e of events) {
    const tk = tickerByAssetId.get(e.assetId) ?? 'UNKNOWN';
    const cur = byTicker.get(tk) ?? { count: 0, types: {}, statuses: {}, sources: {}, latestPaymentDate: null, upcoming: 0 };
    cur.count += 1;
    cur.types[e.incomeType] = (cur.types[e.incomeType] ?? 0) + 1;
    cur.statuses[e.status] = (cur.statuses[e.status] ?? 0) + 1;
    cur.sources[e.provenance.sourceType] = (cur.sources[e.provenance.sourceType] ?? 0) + 1;
    if (e.paymentDate && (!cur.latestPaymentDate || e.paymentDate > cur.latestPaymentDate)) cur.latestPaymentDate = e.paymentDate;
    if ((e.status === 'PAYABLE' || e.status === 'ENTITLED' || e.status === 'ANNOUNCED') && e.paymentDate && e.paymentDate >= '2026-12-01') cur.upcoming += 1;
    byTicker.set(tk, cur);
  }
  const accounts = await prisma.account.findMany({ where: { portfolioId: PORTFOLIO_ID }, select: { id: true, institutionId: true, currency: true } });
  return {
    label,
    capturedAt: new Date().toISOString(),
    cluster: { host: u.hostname, port: u.port, db: u.pathname.replace('/', ''), version: (srv?.version ?? '').slice(0, 60), dataDirectory: srv?.data_directory ?? '' },
    counts: { transactions: txCount, migrations: Number(mig?.count ?? 0), incomeEventRevisions: revCount, observations: obsCount, syncRuns: runCount },
    hashes: { transactions: txHash, incomeEventRevisions: revHash },
    fesa4Quantity: qtyByTicker['FESA4'] ?? null,
    qtyByTicker,
    dashboards,
    accounts: accounts.map((a) => ({ id: a.id, institutionId: a.institutionId ?? null, currency: a.currency })),
    assetsWithIncome: [...byTicker.entries()].map(([ticker, v]) => ({ ticker, ...v, type: assets.find((a) => a.ticker === ticker)?.type ?? null, currentQty: qtyByTicker[ticker] ?? '0' })).sort((a, b) => b.count - a.count),
    canonicalEventCount: events.length,
  };
}

function scanSecrets(): number {
  const token = process.env.BRAPI_API_TOKEN ?? [EnvironmentTokenFallback()];
  return countInTree(token);
}
function EnvironmentTokenFallback(): string {
  // populated by caller env propagation; if absent return ''
  return process.env.BRAPI_API_TOKEN ?? '';
}
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.next', 'target', '.turbo']);
const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.cjs', '.mjs', '.json', '.md', '.log', '.txt', '.sql', '.prisma', '.yml', '.yaml', '.html', '.css']);
function countInTree(token: string): number {
  if (!token) return -1;
  let matches = 0;
  const roots = ['.', 'hv-logs'];
  const visited = new Set<string>();
  function walk(dir: string) {
    let entries: string[] = [];
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const p = join(dir, name);
      if (SKIP_DIRS.has(name)) continue;
      if (p.includes('node_modules') || p.includes('.git')) continue;
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (!visited.has(p)) { visited.add(p); walk(p); } continue; }
      if (name === '.env' || name.endsWith('.dump')) continue;
      if (!TEXT_EXT.has(extname(name).toLowerCase())) continue;
      if (st.size > 5_000_000) continue;
      let content = '';
      try { content = readFileSync(p, 'utf8'); } catch { continue; }
      if (content.includes(token)) matches += 1;
    }
  }
  for (const r of roots) walk(r);
  return matches;
}

async function main() {
  const mode = process.argv[2] ?? 'baseline';
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  try {
    if (mode === 'baseline') {
      const snap = await snapshot(prisma, 'pre');
      writeFileSync('hv-logs/app-26d-r1-hv01-baseline-resume.json', JSON.stringify(snap, null, 2));
      console.log(`BASELINE_OK tx=${snap.counts.transactions} rev=${snap.counts.incomeEventRevisions} mig=${snap.counts.migrations} obs=${snap.counts.observations} runs=${snap.counts.syncRuns} fesa4=${snap.fesa4Quantity}`);
      console.log(`DASH_2026-11-30=${JSON.stringify(snap.dashboards['2026-11-30'])}`);
      console.log(`DASH_2026-12-18=${JSON.stringify(snap.dashboards['2026-12-18'])}`);
      console.log(`ACCOUNTS=${JSON.stringify(snap.accounts)}`);
      for (const a of snap.assetsWithIncome.slice(0, 40)) console.log(`INCOME ${a.ticker} type=${a.type} count=${a.count} upcoming=${a.upcoming} qty=${a.currentQty} types=${JSON.stringify(a.types)}`);
      return;
    }
    if (mode === 'postcheck') {
      const snap = await snapshot(prisma, 'post');
      writeFileSync('hv-logs/app-26d-r1-hv01-postcheck.json', JSON.stringify(snap, null, 2));
      console.log(`POSTCHECK tx=${snap.counts.transactions} rev=${snap.counts.incomeEventRevisions} mig=${snap.counts.migrations} obs=${snap.counts.observations} runs=${snap.counts.syncRuns} fesa4=${snap.fesa4Quantity}`);
      console.log(`TXHASH=${snap.hashes.transactions}`);
      console.log(`REVHASH=${snap.hashes.incomeEventRevisions}`);
      console.log(`DASH_2026-11-30=${JSON.stringify(snap.dashboards['2026-11-30'])}`);
      console.log(`DASH_2026-12-18=${JSON.stringify(snap.dashboards['2026-12-18'])}`);
      return;
    }
    if (mode === 'scan') {
      const n = scanSecrets();
      console.log(`secretLeakMatches=${n}`);
      return;
    }
    if (mode === 'mockfail') {
      const results: Record<string, unknown> = {};
      const mk = (fetchImpl: any, maxRetries = 0) => new BrapiIncomeProviderAdapter({ token: 'mock-token-not-real', maxRetries, fetchImpl, timeoutMs: 2000 });
      results.timeout = await mk(async () => { throw new Error('AbortError: signal aborted'); }).fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
      results.malformed = await mk(async () => new Response(JSON.stringify({ unexpected: 12345 }), { status: 200, headers: { 'content-type': 'application/json' } })).fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
      results.rateLimit = await mk(async () => new Response('rate limited', { status: 429 })).fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
      results.auth = await mk(async () => new Response('unauthorized', { status: 401 })).fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
      const sanitized = JSON.parse(JSON.stringify(results, (k, v) => (k === 'message' ? redactProviderSecret(String(v), 'mock-token-not-real') : v)));
      writeFileSync('hv-logs/app-26d-r1-hv01-provider-failure-mocks.json', JSON.stringify(sanitized, null, 2));
      for (const [k, v] of Object.entries(sanitized as any)) console.log(`MOCK ${k} errors=${JSON.stringify((v as any).errors)} metrics=${JSON.stringify((v as any).requestMetrics)}`);
      return;
    }
    if (mode === 'probe') {
      // R1A: adapter-only real probe. No DB access needed beyond prisma client
      // already opened (unused here); zero writes.
      const parseCsv = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter((s) => Boolean(s) && s !== '-');
      const stocks = parseCsv(process.argv[3] ?? 'PETR4');
      const fiis = parseCsv(process.argv[4]);
      const adapter = new BrapiIncomeProviderAdapter();
      const startDate = process.argv[5] && process.argv[5] !== '-' ? process.argv[5] : undefined;
      console.log(`PROBE_CONFIGURED=${adapter.isConfigured()} stocks=${stocks.join(',')} fiis=${fiis.join(',')} startDate=${startDate ?? 'none'}`);
      const before = { obs: await prisma.incomeEventObservationRecord.count(), runs: await prisma.incomeProviderSyncRunRecord.count() };
      const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: stocks, fiiTickers: fiis, startDate });
      const after = { obs: await prisma.incomeEventObservationRecord.count(), runs: await prisma.incomeProviderSyncRunRecord.count() };
      const payload = {
        executedAt: new Date().toISOString(),
        configured: adapter.isConfigured(),
        stocks,
        fiis,
        errors: res.errors,
        requestMetrics: res.requestMetrics,
        partialFailure: res.partialFailure,
        observationCount: res.observations.length,
        sample: res.observations.slice(0, 3).map((o) => ({ ticker: o.ticker, type: o.normalizedIncomeType, rawLabel: o.rawLabel, recordDate: o.recordDate, paymentDate: o.paymentDate, rawRate: o.rawRate, tier: o.sourceAuthorityTier })),
        dbDelta: { observations: after.obs - before.obs, syncRuns: after.runs - before.runs },
      };
      writeFileSync('hv-logs/app-26d-r1-r1a-real-provider-probe.json', JSON.stringify(payload, null, 2));
      console.log(`PROBE metrics=${JSON.stringify(res.requestMetrics)} errors=${JSON.stringify(res.errors)} obs=${res.observations.length} dbDeltaObs=${payload.dbDelta.observations} dbDeltaRuns=${payload.dbDelta.syncRuns}`);
      for (const o of payload.sample) console.log(`PROBE_SAMPLE ${o.ticker} type=${o.type} rawLabel=${o.rawLabel} recordDate=${o.recordDate} paymentDate=${o.paymentDate} rawRate=${o.rawRate} tier=${o.tier}`);
      return;
    }
    if (mode === 'review') {
      const label = process.argv[3] ?? 'fii-run1';
      const dry = JSON.parse(readFileSync(`hv-logs/app-26d-r1-hv01-${label}.json`, 'utf8'));
      const items = dry.dryRun.items as Array<Record<string, any>>;
      const { events, tickerByAssetId } = await canonicalEvents(prisma);
      const byIdentity = new Map(events.map((e) => [e.identityKey, e]));
      const obsRepo = new IncomeEventObservationRepository(prisma);
      const allObs = await obsRepo.findByPortfolioId(PORTFOLIO_ID);
      const obsByFp = new Map(allObs.map((o: any) => [o.observationFingerprint, o]));
      const tierOf = (s: string) => (s === 'B3_FILE' ? 100 : s === 'XP_FILE' ? 80 : s === 'PROVIDER' ? 50 : 30);
      const detail = items.map((it: any) => {
        const canonical = it.matchedIdentityKey ? byIdentity.get(it.matchedIdentityKey) : undefined;
        const obs: any = obsByFp.get(it.observationFingerprint);
        return {
          ticker: it.ticker,
          outcome: it.outcome,
          reason: it.reason,
          eligibleQuantity: it.eligibleQuantity,
          proposedGrossAmount: it.proposedGrossAmount,
          proposedNetAmount: it.proposedNetAmount,
          receivableDeltaNet: it.receivableDeltaNet,
          provider: obs ? { recordDate: obs.recordDate, paymentDate: obs.paymentDate, rawRate: obs.rawRate, declaredDate: obs.declaredDate, normalizedIncomeType: obs.normalizedIncomeType, currency: obs.currency, sourceAuthorityTier: obs.sourceAuthorityTier, adapterVersion: obs.adapterVersion, providerEventId: obs.providerEventId, rawPayloadHash: (obs.rawPayloadHash ?? '').slice(0, 12), observedAt: obs.observedAt } : null,
          canonical: canonical ? { identityKey: canonical.identityKey, ticker: tickerByAssetId.get(canonical.assetId), incomeType: canonical.incomeType, status: canonical.status, recordDate: canonical.recordDate, paymentDate: canonical.paymentDate, amountPerUnit: canonical.amountPerUnit, grossAmount: canonical.grossAmount, netAmount: canonical.netAmount, sourceType: canonical.provenance.sourceType, sourceTier: tierOf(canonical.provenance.sourceType) } : null,
        };
      });
      const conflicts = detail.filter((d: any) => d.outcome === 'SOURCE_CONFLICT');
      const ambiguous = detail.filter((d: any) => d.outcome === 'AMBIGUOUS_MATCH');
      writeFileSync('hv-logs/app-26d-r1-hv01-source-conflicts.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.source-conflicts-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, conflictCount: conflicts.length, conflicts }, null, 2));
      writeFileSync('hv-logs/app-26d-r1-hv01-ambiguous-matches.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.ambiguous-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, ambiguousCount: ambiguous.length, ambiguous, note: 'Matcher OR-logic includes grossAmount equality; recurring same-amount FII renditions (MXRF11 ~0.095 x 620) match 11 canonical events -> fail-closed AMBIGUOUS. No candidate promoted.' }, null, 2));
      writeFileSync('hv-logs/app-26d-r1-hv01-matched-event-review.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.matched-review-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, matchedCount: detail.filter((d: any) => d.outcome === 'MATCHED_EXISTING_EVENT').length, matched: detail.filter((d: any) => d.outcome === 'MATCHED_EXISTING_EVENT'), code: detail.some((d: any) => d.outcome === 'MATCHED_EXISTING_EVENT') ? undefined : 'NO_REAL_EXISTING_MATCH_IN_CONTROLLED_SAMPLE (FII sample; stocks path blocked by schema drift)' }, null, 2));
      writeFileSync('hv-logs/app-26d-r1-hv01-new-candidate-review.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.new-candidates-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, newCount: detail.filter((d: any) => d.outcome === 'NEW_CONFIRMED_EVENT').length, candidates: detail.filter((d: any) => d.outcome === 'NEW_CONFIRMED_EVENT') }, null, 2));
      writeFileSync('hv-logs/app-26d-r1-hv01-revision-candidate-review.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.revision-candidates-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, revisionCount: detail.filter((d: any) => d.outcome === 'REVISION_REQUIRED').length, candidates: detail.filter((d: any) => d.outcome === 'REVISION_REQUIRED') }, null, 2));
      writeFileSync('hv-logs/app-26d-r1-hv01-unresolved-assets.json', JSON.stringify({ schemaVersion: 'app-26d-r1-hv01.unresolved-final.v1', generatedAt: new Date().toISOString(), sourceLabel: label, unresolvedCount: detail.filter((d: any) => d.outcome === 'UNRESOLVED_ASSET').length, unresolved: detail.filter((d: any) => d.outcome === 'UNRESOLVED_ASSET') }, null, 2));
      console.log(`REVIEW conflicts=${conflicts.length} ambiguous=${ambiguous.length}`);
      for (const c of conflicts) console.log(`CONFLICT ${c.ticker} providerRec=${c.provider?.recordDate} providerPay=${c.provider?.paymentDate} providerRawRate=${c.provider?.rawRate} providerGross=${c.proposedGrossAmount} | canonicalRec=${c.canonical?.recordDate} canonicalPay=${c.canonical?.paymentDate} canonicalPerUnit=${c.canonical?.amountPerUnit} canonicalGross=${c.canonical?.grossAmount} canonicalNet=${c.canonical?.netAmount} source=${c.canonical?.sourceType} tier=${c.canonical?.sourceTier}`);
      return;
    }
    if (mode === 'dryrun') {
      const label = process.argv[3];
      const parseList = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter((s) => Boolean(s) && s !== '-');
      const stocks = parseList(process.argv[4]);
      const fiis = parseList(process.argv[5]);
      const startDate = process.argv[6] && process.argv[6] !== '-' ? process.argv[6] : undefined;
      const refDate = process.argv[7] ?? '2026-12-18';
      if (!label) throw new Error('dryrun requires label');
      const accounts = await prisma.account.findMany({ where: { portfolioId: PORTFOLIO_ID }, select: { id: true, currency: true } });
      const accountId = (accounts.find((a) => a.currency === 'BRL') ?? accounts[0])?.id;
      if (!accountId) throw new Error('No account for portfolio');
      const adapter = new BrapiIncomeProviderAdapter();
      console.log(`ADAPTER_CONFIGURED=${adapter.isConfigured()} stocks=${stocks.join(',')} fiis=${fiis.join(',')} startDate=${startDate ?? 'none'} ref=${refDate} account=${accountId}`);
      if (!adapter.isConfigured()) { console.log('STOP_NO_TOKEN'); return; }
      const useCase = new RunIncomeProviderDryRunUseCase(
        adapter,
        new IncomeProviderSyncRunRepository(prisma),
        new IncomeEventObservationRepository(prisma),
        new IncomeEventRevisionRepository(prisma),
        new TransactionRepository(prisma),
        new AssetRepository(prisma),
      );
      const out = await useCase.execute({ portfolioId: PORTFOLIO_ID, accountId, referenceDate: refDate, stockTickers: stocks, fiiTickers: fiis, startDate, anomalyDeltaThresholdBrl: '50000' });
      const payload = { label, executedAt: new Date().toISOString(), syncRunId: out.syncRunId, observationsInserted: out.observationsInserted, observationsDeduped: out.observationsDeduped, canonicalRevisionsWritten: out.canonicalRevisionsWritten, dryRun: out.dryRun, fetchErrors: (out.dryRun as any)?.fetchErrors ?? undefined };
      writeFileSync(`hv-logs/app-26d-r1-hv01-${label}.json`, JSON.stringify(payload, null, 2));
      console.log(`DRYRUN label=${label} syncRun=${out.syncRunId} inserted=${out.observationsInserted} deduped=${out.observationsDeduped}`);
      console.log(`DRYRUN status=${out.dryRun.status} counts=${JSON.stringify(out.dryRun.counts)} delta=${out.dryRun.projectedReceivableDeltaNet} anomalies=${JSON.stringify(out.dryRun.anomalyFlags)}`);
      for (const it of out.dryRun.items) console.log(`ITEM ${it.ticker} outcome=${it.outcome} eligibleQty=${it.eligibleQuantity} gross=${it.proposedGrossAmount} net=${it.proposedNetAmount} delta=${it.receivableDeltaNet} reason=${it.reason}`);
      const snap = await snapshot(prisma, `after-${label}`);
      console.log(`AFTER tx=${snap.counts.transactions} rev=${snap.counts.incomeEventRevisions} obs=${snap.counts.observations} runs=${snap.counts.syncRuns}`);
      writeFileSync(`hv-logs/app-26d-r1-hv01-${label}-postcheck.json`, JSON.stringify(snap, null, 2));
      return;
    }
    throw new Error(`unknown mode ${mode}`);
  } finally {
    await prisma.$disconnect();
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  void Quantity;
}

main().catch((e) => { console.error('HV01_RESUME_ERROR', e instanceof Error ? e.message : String(e)); process.exit(1); });
