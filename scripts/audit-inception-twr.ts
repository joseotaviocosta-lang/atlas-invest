/* eslint-disable no-console */
/**
 * APP-23D-R2-AUDIT-01 — Inception TWR Mathematical Validation (READ-ONLY).
 *
 * This script performs NO writes. It:
 *  1. captures the live inception payloads used by Desktop;
 *  2. inventories the domestic ledger (read-only Prisma queries);
 *  3. reconstructs historical valuations from the canonical ledger + persisted
 *     raw-close quotes (exact, then previous-trading-day within 7 days);
 *  4. recomputes TWR independently (no calculateTWR call);
 *  5. computes diagnostic counterfactuals.
 */
import { PrismaClient } from '@prisma/client';
import { LocalDate, Quantity, Money, Currency } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { valuePosition } from '@atlas/valuation-engine';
import { selectDisplayDates, resolveSeriesGranularity } from '@atlas/performance-engine';
import {
  TransactionRepository,
  AssetRepository,
  PrismaMarketQuoteRepository,
} from '@atlas/database';
import type { Transaction } from '@atlas/domain';

const DB_URL =
  process.env.ATLAS_DB_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };
const CURRENCY = 'BRL' as Currency;

const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });
const txRepo = new TransactionRepository(prisma);
const assetRepo = new AssetRepository(prisma);
const quoteRepo = new PrismaMarketQuoteRepository(prisma);

// --- Historical price provider replicating PersistedHistoricalMarketDataProvider ---
class AuditQuoteProvider {
  readonly provider = 'BRAPI';
  async getDailyPrice(
    ref: { assetId: string; ticker: string; exchange: string; currency: string },
    date: LocalDate,
  ): Promise<{
    assetId: string;
    date: LocalDate;
    close: Money;
    currency: string;
    source: string;
    status: 'EXACT' | 'PREVIOUS_TRADING_DAY' | 'UNAVAILABLE';
  }> {
    const exact = await quoteRepo.findByAssetDate(ref.assetId as never, date);
    if (exact) {
      return {
        assetId: ref.assetId,
        date,
        close: Money.from(exact.close, exact.currency as Currency),
        currency: exact.currency,
        source: exact.provider,
        status: 'EXACT',
      };
    }
    const fromJs = new Date(
      Date.UTC(date.year, date.month - 1, date.day) - 7 * 24 * 60 * 60 * 1000,
    );
    const fromDate = LocalDate.fromParts(
      fromJs.getUTCFullYear(),
      fromJs.getUTCMonth() + 1,
      fromJs.getUTCDate(),
    );
    const range = await quoteRepo.findRange(ref.assetId as never, fromDate, date);
    const sorted = [...range].sort((a, b) => b.tradingDate.compare(a.tradingDate));
    const latest = sorted.find((q) => q.tradingDate.compare(date) <= 0);
    if (latest) {
      return {
        assetId: ref.assetId,
        date: latest.tradingDate,
        close: Money.from(latest.close, latest.currency as Currency),
        currency: latest.currency,
        source: latest.provider,
        status: 'PREVIOUS_TRADING_DAY',
      };
    }
    return {
      assetId: ref.assetId,
      date,
      close: Money.from('0.01', ref.currency as Currency),
      currency: ref.currency,
      source: 'BRAPI',
      status: 'UNAVAILABLE',
    };
  }
}
const provider = new AuditQuoteProvider();

interface PositionDetail {
  assetId: string;
  ticker: string | null;
  assetType: string | null;
  quantity: string;
  costBasisStatus: string;
  totalCost: string | null;
  averageCost: string | null;
  price: string | null;
  priceDate: string | null;
  priceStatus: string;
  marketValue: string | null;
}

interface ValuationDetail {
  date: string;
  currency: string;
  value: string;
  status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
  valuedPositions: number;
  totalPositions: number;
  exactValuedPositions: number;
  positions: PositionDetail[];
}

async function valueAt(
  date: LocalDate,
  options: { excludeIncompleteCost?: boolean } = {},
): Promise<ValuationDetail> {
  const transactions = await txRepo.findByPortfolioId(PORTFOLIO_ID, { endDate: date });
  const { state } = replayPortfolio({
    portfolioId: PORTFOLIO_ID,
    transactions,
    asOfDate: date,
  });
  const positions = Array.from(state.assets.values()).filter((p) => p.currency === CURRENCY);
  const details: PositionDetail[] = [];
  let total = Money.zero(CURRENCY);
  let valued = 0;
  let exact = 0;
  let totalPositions = 0;

  for (const pos of positions) {
    if (options.excludeIncompleteCost && pos.costBasisStatus === 'INCOMPLETE') continue;
    totalPositions++;
    const asset = await assetRepo.findById(String(pos.assetId));
    let price: Money | null = null;
    let priceDate: string | null = null;
    let priceStatus = 'UNAVAILABLE';
    let assetType: string | null = null;
    let ticker: string | null = null;
    if (asset) {
      ticker = asset.ticker;
      assetType = asset.type as string;
      const hp = await provider.getDailyPrice(
        {
          assetId: String(pos.assetId),
          ticker: asset.ticker,
          exchange: asset.exchange,
          currency: asset.currency,
        },
        date,
      );
      if (hp.status !== 'UNAVAILABLE') {
        price = hp.close;
        priceDate = hp.date.toString();
        priceStatus = hp.status;
      }
    }
    let marketValue: string | null = null;
    if (price) {
      const valuation = valuePosition(
        {
          assetId: String(pos.assetId),
          accountId: null,
          quantity: pos.quantity.value,
          currency: CURRENCY,
          totalCost: pos.totalCost ? pos.totalCost.amount : null,
          averageCost: pos.averageCost ? pos.averageCost.amount : null,
          costBasisStatus: pos.costBasisStatus,
        },
        {
          assetId: String(pos.assetId),
          price: price.amount,
          currency: price.currency as Currency,
          asOf: priceDate ?? date.toString(),
          receivedAt: new Date().toISOString(),
          source: 'BRAPI' as never,
          status: 'LIVE' as never,
          freshness: 'FRESH' as never,
          providerSymbol: `${ticker}.${asset?.exchange ?? ''}`,
        },
      );
      if (valuation.marketValue && valuation.marketValue.currency === CURRENCY) {
        marketValue = valuation.marketValue.amount;
        total = total.add(Money.from(marketValue, CURRENCY));
        valued++;
        if (priceStatus === 'EXACT') exact++;
      }
    }
    details.push({
      assetId: String(pos.assetId),
      ticker,
      assetType,
      quantity: pos.quantity.value,
      costBasisStatus: pos.costBasisStatus,
      totalCost: pos.totalCost ? pos.totalCost.amount : null,
      averageCost: pos.averageCost ? pos.averageCost.amount : null,
      price: price ? price.amount : null,
      priceDate,
      priceStatus,
      marketValue,
    });
  }

  let status: ValuationDetail['status'] = 'COMPLETE';
  if (valued === 0) status = 'UNAVAILABLE';
  else if (valued < totalPositions) status = 'PARTIAL';

  return {
    date: date.toString(),
    currency: CURRENCY,
    value: total.amount,
    status,
    valuedPositions: valued,
    totalPositions,
    exactValuedPositions: exact,
    positions: details,
  };
}

function chainTWR(
  valuations: ValuationDetail[],
  flowsByDate: Map<string, Quantity>,
): {
  twrPercent: string;
  factor: string;
  subperiods: Array<{
    start: string;
    end: string;
    beginValue: string;
    endValue: string;
    netFlow: string;
    returnPercent: string;
    factor: string;
    cumulativePercent: string;
  }>;
  skipped: string[];
} {
  const available = valuations.filter((v) => v.status !== 'UNAVAILABLE');
  let factor = Quantity.from('1');
  const subperiods: ReturnType<typeof chainTWR>['subperiods'] = [];
  const skipped: string[] = [];
  for (let i = 1; i < available.length; i++) {
    const a = available[i - 1]!;
    const b = available[i]!;
    const begin = Quantity.from(a.value);
    const end = Quantity.from(b.value);
    if (begin.isZero()) {
      skipped.push(`${a.date}->${b.date}: zero beginning value`);
      continue;
    }
    const netFlow = flowsByDate.get(b.date) ?? Quantity.from('0');
    const r = end.subtract(begin).subtract(netFlow).divide(begin);
    const onePlus = r.add(Quantity.from('1'));
    factor = factor.multiply(onePlus);
    const cumulative = factor.subtract(Quantity.from('1')).multiply(Quantity.from('100'));
    subperiods.push({
      start: a.date,
      end: b.date,
      beginValue: begin.value,
      endValue: end.value,
      netFlow: netFlow.value,
      returnPercent: r.multiply(Quantity.from('100')).value,
      factor: onePlus.value,
      cumulativePercent: cumulative.value,
    });
  }
  return {
    twrPercent: factor.subtract(Quantity.from('1')).multiply(Quantity.from('100')).value,
    factor: factor.value,
    subperiods,
    skipped,
  };
}

async function apiGet(path: string): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${API_BASE}${path}`, { headers: HEADERS });
  const text = await res.text();
  let json: unknown = text;
  try {
    json = JSON.parse(text);
  } catch {
    /* keep text */
  }
  return { status: res.status, json };
}

const num = (s: string | null | undefined): number => (s ? Number(s) : 0);
const round = (s: string, dp = 2): string => {
  const q = Quantity.from(s);
  const scale = Quantity.from('1' + '0'.repeat(dp));
  return q.multiply(scale).value; // for ranking only, not financial math
};

async function main(): Promise<void> {
  const out: Record<string, unknown> = {};
  const today = '2026-11-24';

  console.log('============================================================');
  console.log('APP-23D-R2-AUDIT-01 — INCEPTION TWR MATHEMATICAL VALIDATION');
  console.log('READ-ONLY AUDIT');
  console.log('============================================================');

  // ---------------- 1. Live API ----------------
  console.log('\n--- 1. LIVE API (inception date) ---');
  const incep = await apiGet(`/api/v1/portfolios/${PORTFOLIO_ID}/performance/inception-date`);
  console.log(JSON.stringify(incep.json));
  const inceptionDate =
    (incep.json as { data?: { inceptionDate?: string } })?.data?.inceptionDate ?? '2019-11-28';
  console.log('inceptionDate =', inceptionDate);

  const perfPath = `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${inceptionDate}&endDate=${today}`;
  const seriesPath = `/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${inceptionDate}&endDate=${today}`;
  const perfNone = await apiGet(perfPath);
  const seriesNone = await apiGet(seriesPath);
  const perfCdi = await apiGet(`${perfPath}&benchmark=CDI`);
  const perfIbov = await apiGet(`${perfPath}&benchmark=IBOV`);

  type Perf = {
    data?: {
      period?: { startDate?: string; endDate?: string };
      status?: string;
      dataAvailability?: string;
      currencies?: Record<
        string,
        {
          twr?: string | null;
          twrStatus?: string;
          xirr?: string | null;
          xirrStatus?: string;
          xirrUnavailableReason?: string | null;
          status?: string;
          dataAvailability?: string;
          benchmark?: { return?: string | null; status?: string; observationCount?: number } | null;
        }
      >;
    };
  };
  const perfN = perfNone.json as Perf;
  const brlN = perfN?.data?.currencies?.BRL;
  console.log('\n--- 1b. INCEPTION /performance (NONE) ---');
  console.log(
    JSON.stringify(
      {
        http: perfNone.status,
        period: perfN?.data?.period,
        status: perfN?.data?.status,
        availability: perfN?.data?.dataAvailability,
        twr: brlN?.twr,
        twrStatus: brlN?.twrStatus,
        xirr: brlN?.xirr,
        xirrStatus: brlN?.xirrStatus,
        xirrUnavailableReason: brlN?.xirrUnavailableReason,
        benchmark: brlN?.benchmark ?? null,
      },
      null,
      2,
    ),
  );

  type Series = {
    data?: {
      status?: string;
      dataAvailability?: string;
      requestedGranularity?: string;
      currencies?: Record<
        string,
        {
          granularity?: string;
          status?: string;
          dataAvailability?: string;
          benchmark?: unknown;
          points?: Array<{ date: string; portfolioReturn: string | null; status: string }>;
        }
      >;
    };
  };
  const serN = seriesNone.json as Series;
  const curN = serN?.data?.currencies?.BRL;
  const pts = curN?.points ?? [];
  const nonNull = pts.filter((p) => p.portfolioReturn !== null);
  let peak = nonNull[0];
  for (const p of nonNull) {
    if (num(p.portfolioReturn) > num(peak?.portfolioReturn)) peak = p;
  }
  console.log('\n--- 1c. INCEPTION /performance/series (NONE) ---');
  console.log(
    JSON.stringify(
      {
        http: seriesNone.status,
        status: serN?.data?.status,
        availability: serN?.data?.dataAvailability,
        requestedGranularity: serN?.data?.requestedGranularity,
        currencyGranularity: curN?.granularity,
        points: pts.length,
        nonNullPoints: nonNull.length,
        first: pts[0] ?? null,
        last: pts[pts.length - 1] ?? null,
        peak,
      },
      null,
      2,
    ),
  );

  const cdi = (perfCdi.json as Perf)?.data?.currencies?.BRL;
  const ibov = (perfIbov.json as Perf)?.data?.currencies?.BRL;
  console.log('\n--- 1d. CDI / IBOV (regression) ---');
  console.log(
    JSON.stringify(
      {
        cdi: { twr: cdi?.twr, benchmark: cdi?.benchmark },
        ibov: { twr: ibov?.twr, benchmark: ibov?.benchmark },
      },
      null,
      2,
    ),
  );

  out.live = {
    inceptionDate,
    period: perfN?.data?.period,
    performanceStatus: perfN?.data?.status,
    performanceAvailability: perfN?.data?.dataAvailability,
    twr: brlN?.twr ?? null,
    twrStatus: brlN?.twrStatus ?? null,
    xirr: brlN?.xirr ?? null,
    xirrStatus: brlN?.xirrStatus ?? null,
    xirrUnavailableReason: brlN?.xirrUnavailableReason ?? null,
    series: {
      status: serN?.data?.status,
      availability: serN?.data?.dataAvailability,
      granularity: curN?.granularity,
      points: pts.length,
      nonNullPoints: nonNull.length,
      first: pts[0] ?? null,
      last: pts[pts.length - 1] ?? null,
      peak,
    },
    cdi: { twr: cdi?.twr, benchmark: cdi?.benchmark },
    ibov: { twr: ibov?.twr, benchmark: ibov?.benchmark },
  };

  // ---------------- 2. DB inventory ----------------
  console.log('\n--- 2. DATABASE INVENTORY (read-only) ---');
  const totalTxs = await prisma.transaction.count();
  const portTxs = await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } });
  const brlTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL' },
  });
  const usdTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'USD' },
  });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const migrations = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const migCount = Number(migrations[0]?.count ?? 0);
  const mqCount = await prisma.marketQuoteRecord.count();
  const boCount = await prisma.benchmarkObservationRecord.count();

  console.log(
    JSON.stringify(
      { totalTxs, portTxs, brlTxs, usdTxs, fxCount, assetsCount, migCount, mqCount, boCount },
      null,
      2,
    ),
  );

  const allTx = await txRepo.findByPortfolioId(PORTFOLIO_ID);
  const brl = allTx.filter((t) => t.currency === 'BRL');
  const byType: Record<string, number> = {};
  for (const t of brl) byType[t.type] = (byType[t.type] ?? 0) + 1;

  const external = brl.filter((t) => t.type === 'DEPOSIT' || t.type === 'WITHDRAWAL');
  const transfers = brl.filter((t) => t.type === 'TRANSFER_IN' || t.type === 'TRANSFER_OUT');
  const income = brl.filter(
    (t) => t.type === 'DIVIDEND' || t.type === 'JCP' || t.type === 'FII_INCOME',
  );
  const corporate = brl.filter((t) =>
    ['SPLIT', 'REVERSE_SPLIT', 'BONUS', 'AMORTIZATION', 'SUBSCRIPTION'].includes(t.type),
  );

  const firstTx = [...brl].sort((a, b) => a.tradeDate.compare(b.tradeDate)).slice(0, 25);

  // Known invested basis: BUY quantity*unitPrice + fees; SUBSCRIPTION quantity*unitPrice.
  let investedBasis = Quantity.from('0');
  for (const t of brl) {
    const anyT = t as unknown as {
      type: string;
      quantity?: { value: string };
      unitPrice?: { amount: string };
      fees?: { amount: string } | null;
    };
    if (anyT.type === 'BUY' && anyT.quantity && anyT.unitPrice) {
      investedBasis = investedBasis.add(
        Quantity.from(anyT.quantity.value).multiply(Quantity.from(anyT.unitPrice.amount)),
      );
      if (anyT.fees) investedBasis = investedBasis.add(Quantity.from(anyT.fees.amount));
    } else if (anyT.type === 'SUBSCRIPTION' && anyT.quantity && anyT.unitPrice) {
      investedBasis = investedBasis.add(
        Quantity.from(anyT.quantity.value).multiply(Quantity.from(anyT.unitPrice.amount)),
      );
    }
  }

  console.log('\n--- 2b. BRL transaction types ---');
  console.log(JSON.stringify(byType, null, 2));
  console.log('external DEPOSIT/WITHDRAWAL count =', external.length);
  console.log('TRANSFER IN/OUT count =', transfers.length);
  console.log('income count =', income.length, ' corporate count =', corporate.length);
  console.log('knownInvestedBasis (BUY + SUBSCRIPTION, incl BUY fees) =', investedBasis.value);

  const describeTx = (t: Transaction): Record<string, unknown> => {
    const anyT = t as unknown as {
      type: string;
      tradeDate: LocalDate;
      assetId?: string;
      quantity?: { value: string };
      unitPrice?: { amount: string };
      amount?: { amount: string };
      fees?: { amount: string } | null;
      taxes?: { amount: string } | null;
      transferGroupId?: string;
    };
    return {
      date: anyT.tradeDate.toString(),
      type: anyT.type,
      assetId: anyT.assetId ? String(anyT.assetId) : null,
      quantity: anyT.quantity?.value ?? null,
      unitPrice: anyT.unitPrice?.amount ?? null,
      amount: anyT.amount?.amount ?? null,
      fees: anyT.fees?.amount ?? null,
      taxes: anyT.taxes?.amount ?? null,
      transferGroupId: anyT.transferGroupId ?? null,
    };
  };

  console.log('\n--- 2c. First 25 BRL transactions ---');
  for (const t of firstTx) console.log(JSON.stringify(describeTx(t)));

  console.log('\n--- 2d. TRANSFER_IN/OUT inventory ---');
  for (const t of transfers) console.log(JSON.stringify(describeTx(t)));
  console.log('\n--- 2e. External flows ---');
  for (const t of external) console.log(JSON.stringify(describeTx(t)));
  console.log('\n--- 2f. Income events ---');
  for (const t of income) console.log(JSON.stringify(describeTx(t)));
  console.log('\n--- 2g. Corporate actions ---');
  for (const t of corporate) console.log(JSON.stringify(describeTx(t)));

  out.db = {
    totalTxs,
    portTxs,
    brlTxs,
    usdTxs,
    fxCount,
    assetsCount,
    migCount,
    mqCount,
    boCount,
    byType,
    externalFlows: external.map(describeTx),
    transfers: transfers.map(describeTx),
    income: income.map(describeTx),
    corporate: corporate.map(describeTx),
    firstTransactions: firstTx.map(describeTx),
    knownInvestedBasis: investedBasis.value,
  };

  // ---------------- 3. Independent reconstruction ----------------
  const start = LocalDate.from(inceptionDate);
  const end = LocalDate.from(today);
  const granularity = resolveSeriesGranularity({ startDate: start, endDate: end, requested: 'AUTO' });
  const displayDates = selectDisplayDates({ startDate: start, endDate: end, granularity });

  console.log('\n--- 3. INDEPENDENT VALUATION RECONSTRUCTION ---');
  console.log('granularity =', granularity, ' displayDates =', displayDates.length);

  const vals: ValuationDetail[] = [];
  for (const d of displayDates) {
    vals.push(await valueAt(d));
  }
  const inflow = new Map<string, Quantity>();
  for (const f of external) {
    const anyF = f as unknown as { tradeDate: LocalDate; type: string; amount?: { amount: string } };
    if (!anyF.amount || anyF.amount.amount === undefined) continue;
    const signed = Quantity.from(anyF.amount.amount);
    const cur = inflow.get(anyF.tradeDate.toString()) ?? Quantity.from('0');
    inflow.set(
      anyF.tradeDate.toString(),
      anyF.type === 'DEPOSIT' ? cur.add(signed) : cur.add(Quantity.from('0').subtract(signed)),
    );
  }

  const base = chainTWR(vals, inflow);
  const firstValued = vals.find((v) => v.status !== 'UNAVAILABLE');
  const firstComplete = vals.find((v) => v.status === 'COMPLETE');
  const firstNonZero = vals.find((v) => Quantity.from(v.value).compare(Quantity.from('0')) > 0);

  console.log('independent TWR (monthly chained) =', base.twrPercent);
  console.log('chain factor =', base.factor);
  console.log('subperiods =', base.subperiods.length, ' skipped =', base.skipped.length);
  console.log('first valued date =', firstValued?.date, firstValued?.status, firstValued?.value);
  console.log('first complete date =', firstComplete?.date, firstComplete?.value);
  console.log('first non-zero date =', firstNonZero?.date, firstNonZero?.value);

  console.log('\n--- 3b. First 6 valuations ---');
  for (const v of vals.slice(0, 6)) {
    console.log(
      JSON.stringify({
        date: v.date,
        value: v.value,
        status: v.status,
        valued: v.valuedPositions,
        total: v.totalPositions,
        exact: v.exactValuedPositions,
        positions: v.positions.map((p) => ({
          t: p.ticker,
          q: p.quantity,
          price: p.price,
          pd: p.priceDate,
          ps: p.priceStatus,
          mv: p.marketValue,
          cost: p.costBasisStatus,
        })),
      }),
    );
  }

  console.log('\n--- 3c. Last 4 valuations ---');
  for (const v of vals.slice(-4)) {
    console.log(
      JSON.stringify({
        date: v.date,
        value: v.value,
        status: v.status,
        valued: v.valuedPositions,
        total: v.totalPositions,
      }),
    );
  }

  console.log('\n--- 3d. Top 10 positive subperiods ---');
  const sortedSubs = [...base.subperiods].sort(
    (a, b) => num(b.returnPercent) - num(a.returnPercent),
  );
  for (const s of sortedSubs.slice(0, 10)) {
    console.log(
      JSON.stringify({
        start: s.start,
        end: s.end,
        begin: s.beginValue,
        end: s.endValue,
        ret: s.returnPercent,
        cum: s.cumulativePercent,
      }),
    );
  }
  console.log('\n--- 3e. Top 10 negative subperiods ---');
  for (const s of sortedSubs.slice(-10)) {
    console.log(
      JSON.stringify({
        start: s.start,
        end: s.end,
        begin: s.beginValue,
        end: s.endValue,
        ret: s.returnPercent,
        cum: s.cumulativePercent,
      }),
    );
  }

  out.independent = {
    granularity,
    displayDates: displayDates.length,
    twrPercent: base.twrPercent,
    factor: base.factor,
    subperiods: base.subperiods,
    skipped: base.skipped,
    firstValued: firstValued ?? null,
    firstComplete: firstComplete ?? null,
    firstNonZero: firstNonZero ?? null,
    valuations: vals,
  };

  // ---------------- 4. Counterfactuals ----------------
  console.log('\n--- 4. COUNTERFACTUALS (DIAGNOSTIC ONLY) ---');

  // Scenario B: exclude INCOMPLETE-cost positions at every date.
  const valsB: ValuationDetail[] = [];
  for (const d of displayDates) valsB.push(await valueAt(d, { excludeIncompleteCost: true }));
  const baseB = chainTWR(valsB, inflow);
  console.log('B exclude INCOMPLETE cost: TWR =', baseB.twrPercent);

  // Scenario C: start at first COMPLETE valuation.
  let twrC = 'N/A';
  if (firstComplete) {
    const idx = vals.findIndex((v) => v.date === firstComplete.date);
    const slice = vals.slice(idx);
    const c = chainTWR(slice, inflow);
    twrC = c.twrPercent;
  }
  console.log('C start at first COMPLETE valuation:', firstComplete?.date, 'TWR =', twrC);

  // Scenario D: treat TRANSFER_IN as external inflow at its date (market value).
  let twrD = 'N/A';
  if (transfers.filter((t) => t.type === 'TRANSFER_IN').length > 0) {
    const transferInflow = new Map(inflow);
    for (const t of transfers.filter((tx) => tx.type === 'TRANSFER_IN')) {
      const anyT = t as unknown as { tradeDate: LocalDate; assetId?: string; quantity?: { value: string } };
      if (!anyT.assetId || !anyT.quantity) continue;
      const asset = await assetRepo.findById(String(anyT.assetId));
      if (!asset) continue;
      const hp = await provider.getDailyPrice(
        {
          assetId: String(anyT.assetId),
          ticker: asset.ticker,
          exchange: asset.exchange,
          currency: asset.currency,
        },
        anyT.tradeDate,
      );
      if (hp.status === 'UNAVAILABLE') continue;
      const mv = Quantity.from(anyT.quantity.value).multiply(Quantity.from(hp.close.amount));
      const key = anyT.tradeDate.toString();
      const cur = transferInflow.get(key) ?? Quantity.from('0');
      transferInflow.set(key, cur.add(mv));
    }
    const d = chainTWR(vals, transferInflow);
    twrD = d.twrPercent;
  } else {
    twrD = 'N/A (no BRL TRANSFER_IN)';
  }
  console.log('D TRANSFER_IN as external flow: TWR =', twrD);

  // Economic sanity: final value / known invested basis (NOT TWR).
  const finalVal = vals[vals.length - 1];
  const sanity =
    finalVal && Quantity.from(investedBasis.value).compare(Quantity.from('0')) > 0
      ? Quantity.from(finalVal.value)
          .divide(Quantity.from(investedBasis.value))
          .subtract(Quantity.from('1'))
          .multiply(Quantity.from('100')).value
      : 'N/A';
  console.log('sanity finalValue/knownInvestedBasis - 1 (NOT TWR) =', sanity);

  // Controls.
  const control = async (label: string, s: string): Promise<void> => {
    const r = await apiGet(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${s}&endDate=${today}`,
    );
    const b = (r.json as Perf)?.data?.currencies?.BRL;
    console.log(`${label} (${s} -> ${today}) TWR = ${b?.twr ?? 'null'} status=${b?.status}`);
  };
  console.log('\n--- 4b. CONTROLS ---');
  await control('1Y', '2025-11-24');
  await control('YTD', '2026-01-01');

  out.counterfactual = {
    scenarioBExcludeIncompleteCost: baseB.twrPercent,
    scenarioCFirstCompleteStart: { date: firstComplete?.date ?? null, twr: twrC },
    scenarioDTransferInAsFlow: twrD,
    sanityNotTwr: sanity,
    knownInvestedBasis: investedBasis.value,
    finalValue: finalVal?.value ?? null,
  };

  // ---------------- 5. Persist JSON ----------------
  const fs = await import('node:fs');
  const path = await import('node:path');
  const os = await import('node:os');
  const outPath = path.join(os.tmpdir(), 'inception-audit.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log('\nJSON written to', outPath);
}

main()
  .catch((err) => {
    console.error('AUDIT FAILED:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
