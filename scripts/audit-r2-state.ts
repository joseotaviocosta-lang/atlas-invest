import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' } }
});

const API_BASE = 'http://localhost:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = {
  'Content-Type': 'application/json',
  'x-atlas-client': 'desktop-local',
};

async function testFetch(endpoint: string) {
  const url = `${API_BASE}${endpoint}`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    const err = await res.text();
    return { status: res.status, error: err };
  }
  return { status: res.status, data: (await res.json()).data };
}

async function main() {
  console.log('====================================================');
  console.log('APP-23D-R2 LIVE SYSTEM AUDIT & PERFORMANCE RE-EVAL');
  console.log('====================================================');

  // 1. Inception Date Endpoint
  console.log('\n--- 1. INCEPTION DATE ENDPOINT ---');
  const incepRes = await testFetch(`/api/v1/portfolios/${PORTFOLIO_ID}/performance/inception-date`);
  console.log('Inception date response:', incepRes);

  // 2. Presets Matrix
  const today = '2026-11-24';
  const presets = [
    { name: '1M', start: '2026-10-24', end: today },
    { name: '3M', start: '2026-08-24', end: today },
    { name: '6M', start: '2026-05-24', end: today },
    { name: 'YTD', start: '2026-01-01', end: today },
    { name: '1Y', start: '2025-11-24', end: today },
    { name: 'INCEPTION', start: '2019-11-28', end: today },
  ];

  console.log('\n--- 2. PERFORMANCE ENDPOINT RE-EVALUATION (CDI) ---');
  for (const p of presets) {
    const res = await testFetch(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${p.start}&endDate=${p.end}&benchmark=CDI`
    );
    if (res.error) {
      console.log(`[${p.name}] ERROR:`, res.error);
      continue;
    }
    const d = res.data;
    const brl = d?.currencies?.BRL;
    console.log(
      `[${p.name}] (${p.start} -> ${p.end}) | Status: ${d?.status} | TWR: ${brl?.twr ?? 'null'} | XIRR: ${brl?.xirr ?? 'null'} | CDI: ${brl?.benchmark?.return ?? 'null'} (${brl?.benchmark?.status}) | Obs: ${brl?.benchmark?.observationCount ?? 0}`
    );
  }

  console.log('\n--- 3. PERFORMANCE ENDPOINT RE-EVALUATION (IBOV) ---');
  for (const p of presets) {
    const res = await testFetch(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${p.start}&endDate=${p.end}&benchmark=IBOV`
    );
    if (res.error) {
      console.log(`[${p.name}] ERROR:`, res.error);
      continue;
    }
    const d = res.data;
    const brl = d?.currencies?.BRL;
    console.log(
      `[${p.name}] (${p.start} -> ${p.end}) | Status: ${d?.status} | TWR: ${brl?.twr ?? 'null'} | XIRR: ${brl?.xirr ?? 'null'} | IBOV: ${brl?.benchmark?.return ?? 'null'} (${brl?.benchmark?.status}) | Obs: ${brl?.benchmark?.observationCount ?? 0}`
    );
  }

  console.log('\n--- 4. SERIES ENDPOINT (1Y) ---');
  const s1y = await testFetch(
    `/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=2025-11-24&endDate=${today}&benchmark=CDI`
  );
  if (s1y.error) {
    console.log('1Y Series error:', s1y.error);
  } else {
    const pts = s1y.data?.currencies?.BRL?.points || [];
    console.log(`1Y Series total points: ${pts.length}`);
    const availablePts = pts.filter((p: any) => p.portfolioReturn !== null);
    const cdiPts = pts.filter((p: any) => p.benchmarkReturn !== null);
    console.log(`Points with non-null portfolioReturn: ${availablePts.length} / ${pts.length}`);
    console.log(`Points with non-null CDI return: ${cdiPts.length} / ${pts.length}`);
    if (availablePts.length > 0) {
      console.log('First available point:', availablePts[0]);
      console.log('Last available point:', availablePts[availablePts.length - 1]);
    }
  }

  console.log('\n--- 5. SERIES ENDPOINT (INCEPTION) ---');
  const sinc = await testFetch(
    `/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=2019-11-28&endDate=${today}&benchmark=CDI`
  );
  if (sinc.error) {
    console.log('INCEPTION Series error:', sinc.error);
  } else {
    const pts = sinc.data?.currencies?.BRL?.points || [];
    console.log(`INCEPTION Series total points: ${pts.length}`);
    const availablePts = pts.filter((p: any) => p.portfolioReturn !== null);
    const cdiPts = pts.filter((p: any) => p.benchmarkReturn !== null);
    console.log(`Points with non-null portfolioReturn: ${availablePts.length} / ${pts.length}`);
    console.log(`Points with non-null CDI return: ${cdiPts.length} / ${pts.length}`);
    if (availablePts.length > 0) {
      console.log('First available point:', availablePts[0]);
      console.log('Last available point:', availablePts[availablePts.length - 1]);
    }
  }

  console.log('\n--- 6. DATABASE INVARIANT VERIFICATION ---');
  const totalTxs = await prisma.transaction.count();
  const portTxs = await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const migs: any[] = await prisma.$queryRaw`SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const migCount = Number(migs[0]?.count ?? 0);
  const mqCount = await prisma.marketQuoteRecord.count();
  const boCount = await prisma.benchmarkObservationRecord.count();

  console.log(`totalTxs: ${totalTxs} (expected 172)`);
  console.log(`portTxs: ${portTxs} (expected 157)`);
  console.log(`fxCount: ${fxCount} (expected 0)`);
  console.log(`assetsCount: ${assetsCount} (expected 52)`);
  console.log(`migCount: ${migCount} (expected 52)`);
  console.log(`marketQuotes: ${mqCount}`);
  console.log(`benchmarkObservations: ${boCount}`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
