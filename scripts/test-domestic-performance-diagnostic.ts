import { getPeriodDates, getTodayLocalDateString, PerformancePeriodPreset } from '@atlas/ui';
import { PrismaClient } from '@prisma/client';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const API_BASE = 'http://127.0.0.1:3001/api/v1';

async function fetchApi(path: string) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      'x-atlas-client': 'desktop-local',
    },
  });
  const json = await res.json();
  return { status: res.status, json };
}

const PRESETS: PerformancePeriodPreset[] = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];

async function main() {
  console.log('=== PROJECT ATLAS: DOMESTIC PERFORMANCE DIAGNOSTIC (APP-23D-R1) ===\n');

  const today = getTodayLocalDateString();
  console.log(`Current Reference Date (today): ${today}\n`);

  // 1. Audit domestic transactions in atlas_local
  const prisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
    },
  });

  const txs = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID },
    include: { asset: true },
    orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }],
  });

  console.log(`--- OWNER TRANSACTION AUDIT ---`);
  console.log(`Total transactions in portfolio: ${txs.length}`);
  const domesticTxs = txs.filter((t) => t.currency === 'BRL' || (!t.currency && t.asset?.currency === 'BRL'));
  const foreignTxs = txs.filter((t) => t.currency === 'USD' || (!t.currency && t.asset?.currency === 'USD'));
  console.log(`Domestic (BRL) transactions: ${domesticTxs.length}`);
  console.log(`Foreign (USD) transactions: ${foreignTxs.length}`);

  if (domesticTxs.length > 0) {
    console.log(`Earliest domestic transaction: ${domesticTxs[0].tradeDate.toISOString().slice(0, 10)} (${domesticTxs[0].type} ${domesticTxs[0].asset?.ticker ?? 'CASH'})`);
    console.log(`Latest domestic transaction: ${domesticTxs[domesticTxs.length - 1].tradeDate.toISOString().slice(0, 10)} (${domesticTxs[domesticTxs.length - 1].type} ${domesticTxs[domesticTxs.length - 1].asset?.ticker ?? 'CASH'})`);
  }

  // Count by type
  const typeCounts: Record<string, number> = {};
  for (const t of domesticTxs) {
    typeCounts[t.type] = (typeCounts[t.type] ?? 0) + 1;
  }
  console.log('Domestic transaction types:', typeCounts);

  const deposits = domesticTxs.filter((t) => t.type === 'DEPOSIT');
  const withdrawals = domesticTxs.filter((t) => t.type === 'WITHDRAWAL');
  console.log(`Deposits: ${deposits.length}, Withdrawals: ${withdrawals.length}\n`);

  // 2. Test each preset for Performance and Series
  console.log('--- CALLING LIVE API (PORT 3001) ---');
  for (const preset of PRESETS) {
    const period = getPeriodDates(preset, today) ?? getPeriodDates('1Y', today)!;
    console.log(`\n========================================`);
    console.log(`PRESET: ${preset} -> startDate: ${period.startDate}, endDate: ${period.endDate}`);

    // Call /performance
    const perfRes = await fetchApi(`/portfolios/${PORTFOLIO_ID}/performance?startDate=${period.startDate}&endDate=${period.endDate}&benchmark=CDI`);
    console.log(`[GET /performance?benchmark=CDI] HTTP ${perfRes.status}`);
    const perfData = perfRes.json?.data;
    if (perfData) {
      console.log(`  Raw perfData keys:`, Object.keys(perfData));
      console.log(`  perfData.currencies:`, JSON.stringify(perfData.currencies, null, 2));
    } else {
      console.log(`  Error:`, perfRes.json);
    }

    // Call /performance/series with CDI
    const seriesRes = await fetchApi(`/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${period.startDate}&endDate=${period.endDate}&benchmark=CDI`);
    console.log(`[GET /performance/series?benchmark=CDI] HTTP ${seriesRes.status}`);
    const seriesData = seriesRes.json?.data;
    if (seriesData) {
      console.log(`  Raw seriesData keys:`, Object.keys(seriesData));
      console.log(`  seriesData.period:`, seriesData.period);
      console.log(`  seriesData.granularity:`, seriesData.granularity);
      const currencies = seriesData.currencies || {};
      const cKeys = Object.keys(currencies);
      console.log(`  Currencies keys:`, cKeys);
      for (const cur of cKeys) {
        const item = currencies[cur];
        console.log(`    [Currency ${cur}]:`);
        console.log(`      availability: ${item.availability}`);
        console.log(`      points count: ${item.points?.length ?? 0}`);
        if (item.points && item.points.length > 0) {
          console.log(`      First point:`, item.points[0]);
          console.log(`      Last point:`, item.points[item.points.length - 1]);
          if (item.points.length <= 10) {
            console.log(`      All points:`, item.points);
          } else {
            console.log(`      Sample points (first 3):`, item.points.slice(0, 3));
            console.log(`      Sample points (last 3):`, item.points.slice(-3));
          }
        }
      }
    } else {
      console.log(`  Error:`, seriesRes.json);
    }
  }

  // 3. Test benchmarks IBOV and NONE for 1Y
  console.log(`\n========================================`);
  console.log(`TESTING BENCHMARKS FOR 1Y (IBOV vs NONE):`);
  const p1Y = getPeriodDates('1Y', today)!;
  const ibovRes = await fetchApi(`/portfolios/${PORTFOLIO_ID}/performance?startDate=${p1Y.startDate}&endDate=${p1Y.endDate}&benchmark=IBOV`);
  console.log(`[GET /performance?benchmark=IBOV] HTTP ${ibovRes.status}`);
  console.log(`  IBOV return:`, ibovRes.json?.data?.currencies?.BRL?.benchmark);

  const ibovSeriesRes = await fetchApi(`/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${p1Y.startDate}&endDate=${p1Y.endDate}&benchmark=IBOV`);
  console.log(`[GET /performance/series?benchmark=IBOV] HTTP ${ibovSeriesRes.status}`);
  const ibovPoints = ibovSeriesRes.json?.data?.currencies?.BRL?.points;
  console.log(`  IBOV series points: ${ibovPoints?.length ?? 0}`);
  if (ibovPoints && ibovPoints.length > 0) {
    console.log(`  First point:`, ibovPoints[0]);
    console.log(`  Last point:`, ibovPoints[ibovPoints.length - 1]);
  }

  const noneRes = await fetchApi(`/portfolios/${PORTFOLIO_ID}/performance?startDate=${p1Y.startDate}&endDate=${p1Y.endDate}`);
  console.log(`[GET /performance (no benchmark)] HTTP ${noneRes.status}`);
  console.log(`  No benchmark response BRL:`, noneRes.json?.data?.currencies?.BRL);

  await prisma.$disconnect();
}

main().catch(console.error);
