import { PrismaClient } from '@prisma/client';
import { TransactionMapper } from '@atlas/database';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { createAssetId } from '@atlas/domain';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

async function main() {
  const prisma = new PrismaClient({
    datasources: { db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' } },
  });

  const rawTxs = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID },
    include: { asset: true },
    orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  });

  const domainTxs = rawTxs.map((t) => TransactionMapper.toDomain(t));
  const replayEngine = new PortfolioReplayEngine();
  const replay = replayEngine.replay({ portfolioId: PORTFOLIO_ID, transactions: domainTxs });

  console.log('=== ASSETS CURRENTLY HELD IN PORTFOLIO (REPLAY AS OF TODAY) ===');
  const heldAssets = Array.from(replay.state.assets.values());
  console.log(`Total held asset positions: ${heldAssets.length}`);

  const domesticHeld = [];
  const foreignHeld = [];

  for (const pos of heldAssets) {
    const assetRecord = await prisma.asset.findUnique({ where: { id: String(pos.assetId) } });
    if (!assetRecord) continue;
    const isDomestic = assetRecord.currency === 'BRL';
    const quoteCount = await prisma.marketQuoteRecord.count({ where: { assetId: assetRecord.id } });
    const minQuote = await prisma.marketQuoteRecord.findFirst({ where: { assetId: assetRecord.id }, orderBy: { tradingDate: 'asc' } });
    const maxQuote = await prisma.marketQuoteRecord.findFirst({ where: { assetId: assetRecord.id }, orderBy: { tradingDate: 'desc' } });

    const info = {
      ticker: assetRecord.ticker,
      name: assetRecord.name,
      currency: assetRecord.currency,
      exchange: assetRecord.exchange,
      quantity: pos.quantity.value,
      totalCost: pos.totalCost?.amount,
      quotesInDb: quoteCount,
      minQuoteDate: minQuote?.tradingDate.toISOString().slice(0, 10) ?? 'NONE',
      maxQuoteDate: maxQuote?.tradingDate.toISOString().slice(0, 10) ?? 'NONE',
    };
    if (isDomestic) domesticHeld.push(info);
    else foreignHeld.push(info);
  }

  console.log(`\nDomestic Assets Held (${domesticHeld.length}):`);
  console.table(domesticHeld);

  console.log(`\nForeign Assets Held (${foreignHeld.length}):`);
  console.table(foreignHeld);

  // Check total quotes in DB across all dates
  console.log('\n--- QUOTES BY TRADING DATE IN DB ---');
  const quotesByDate: any[] = await prisma.$queryRaw`
    SELECT trading_date, currency, provider, COUNT(*) as count
    FROM market_quotes
    GROUP BY trading_date, currency, provider
    ORDER BY trading_date ASC;
  `;
  for (const q of quotesByDate) {
    const dStr = q.trading_date instanceof Date ? q.trading_date.toISOString().slice(0, 10) : q.trading_date;
    console.log(`Date: ${dStr} | Currency: ${q.currency} | Provider: ${q.provider} | Quotes: ${q.count}`);
  }

  // Check benchmark observations in DB
  console.log('\n--- BENCHMARK OBSERVATIONS IN DB ---');
  const benchObs: any[] = await prisma.$queryRaw`
    SELECT benchmark_id, COUNT(*) as count, MIN(reference_date) as min_date, MAX(reference_date) as max_date
    FROM benchmark_observations
    GROUP BY benchmark_id;
  `;
  console.log('Benchmark observations summary:', benchObs);

  await prisma.$disconnect();
}

main().catch(console.error);
