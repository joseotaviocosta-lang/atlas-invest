import { PrismaClient } from '@prisma/client';

async function auditDb() {
  const prisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
    },
  });

  console.log('=== AUDITING BENCHMARKS & QUOTES IN ATLAS_LOCAL ===');

  // Check Benchmark Observations
  const totalBenchObs = await prisma.benchmarkObservationRecord.count();
  console.log(`BenchmarkObservationRecord count: ${totalBenchObs}`);
  if (totalBenchObs === 0) {
    console.log('  -> benchmark_observations table is completely EMPTY (0 rows) in atlas_local!');
  }

  // Check Market Quotes
  const totalQuotes = await prisma.marketQuoteRecord.count();
  console.log(`\nMarketQuoteRecord count: ${totalQuotes}`);
  if (totalQuotes > 0) {
    const distinctAssets: any[] = await prisma.$queryRaw`
      SELECT a.ticker, a.exchange, a.currency, mq.provider, COUNT(mq.id) as quote_count, MIN(mq.trading_date) as min_date, MAX(mq.trading_date) as max_date
      FROM market_quotes mq
      JOIN assets a ON a.id = mq.asset_id
      GROUP BY a.ticker, a.exchange, a.currency, mq.provider
      ORDER BY a.currency, a.ticker;
    `;
    console.log(`Distinct asset/provider quotes (${distinctAssets.length}):`);
    for (const a of distinctAssets) {
      const minStr = a.min_date instanceof Date ? a.min_date.toISOString().slice(0, 10) : a.min_date;
      const maxStr = a.max_date instanceof Date ? a.max_date.toISOString().slice(0, 10) : a.max_date;
      console.log(`  ${a.ticker.padEnd(8)} | ${a.exchange} | ${a.currency} | provider=${a.provider.padEnd(6)} | quotes=${String(a.quote_count).padStart(3)} | min=${minStr} | max=${maxStr}`);
    }
  }

  await prisma.$disconnect();
}

auditDb().catch(console.error);
