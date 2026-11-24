import { PrismaClient } from '@prisma/client';
import { TransactionMapper, AssetMapper } from '@atlas/database';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { YahooProviderAdapter, resolveMarketDataSymbol } from '@atlas/market-data';
import { valuePortfolio, PositionValuationInput, ValuationQuote } from '@atlas/valuation-engine';
import { createAssetId } from '@atlas/domain';

async function main() {
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
      },
    },
  });

  const portfolioId = '00000000-0000-4000-8000-000000000002';

  // 1. Fetch transactions
  const rawTxs = await prisma.transaction.findMany({
    where: { portfolioId },
    orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  });

  const domainTxs = rawTxs.map((t) => TransactionMapper.toDomain(t));

  // 2. Replay
  const replayEngine = new PortfolioReplayEngine();
  const replayResult = replayEngine.replay({ portfolioId, transactions: domainTxs });

  // 3. Foreign Assets
  const foreignAssets = await prisma.asset.findMany({
    where: {
      ticker: { in: ['GOOGL', 'DIS', 'XP', 'STNE', 'CRM', 'JNJ', 'BRKB', 'BRK.B'] },
    },
  });

  const assetMap = new Map(foreignAssets.map((a) => [a.id, a]));

  console.log('=== CANONICAL REPLAY POSITIONS ===');
  const consolidatedPositions: PositionValuationInput[] = [];

  for (const a of foreignAssets) {
    const assetId = createAssetId(a.id);
    const assetState = replayResult.state.assets.get(assetId);
    if (assetState) {
      console.log(`Ticker: ${a.ticker}`);
      console.log(`  Quantity: ${assetState.quantity.value}`);
      console.log(`  Total Cost: ${assetState.totalCost.amount} ${assetState.totalCost.currency}`);
      console.log(`  Average Cost: ${assetState.averageCost.amount} ${assetState.averageCost.currency}`);

      consolidatedPositions.push({
        assetId: a.id,
        accountId: null,
        ticker: a.ticker,
        assetType: a.type,
        quantity: assetState.quantity.value,
        currency: a.currency as any,
        totalCost: assetState.totalCost.amount,
        averageCost: assetState.averageCost.amount,
        costBasisStatus: assetState.costBasisStatus,
      });
    }
  }

  // 4. Fetch live quotes via YahooProviderAdapter
  console.log('\n=== FETCHING LIVE YAHOO QUOTES ===');
  const yahooAdapter = new YahooProviderAdapter();
  const quoteInputs = foreignAssets.map((a) => ({
    assetId: a.id,
    ticker: a.ticker,
    exchange: a.exchange,
    currency: a.currency,
    assetType: a.type as any,
  }));

  const batchResult = await yahooAdapter.getQuotes(quoteInputs);
  const quotesMap = new Map<string, ValuationQuote>();

  for (const q of batchResult.quotes) {
    const asOfStr = typeof q.asOf === 'string' ? q.asOf : (q.asOf as any)?.toISOString?.() ?? String(q.asOf);
    const recStr = typeof q.receivedAt === 'string' ? q.receivedAt : (q.receivedAt as any)?.toISOString?.() ?? String(q.receivedAt);
    console.log(`- Quote for ${q.ticker ?? q.assetId}: price=${q.price.amount} ${q.currency}, asOf=${asOfStr}, source=${q.source}`);
    quotesMap.set(q.assetId, {
      assetId: q.assetId,
      price: q.price.amount,
      currency: q.currency,
      asOf: asOfStr,
      receivedAt: recStr,
      source: q.source,
      status: q.status,
      freshness: q.freshness,
      providerSymbol: q.providerSymbol,
    });
  }

  // 5. Value Portfolio via valuePortfolio
  console.log('\n=== VALUATION RESULT (VALUE PORTFOLIO) ===');
  const valuation = valuePortfolio({
    portfolioId,
    positions: consolidatedPositions,
    accountPositions: new Map(),
    quotes: quotesMap,
    reportingCurrency: 'BRL',
  });

  console.log('\n--- USD TOTALS ---');
  console.log(JSON.stringify(valuation.totalsByCurrency['USD'], null, 2));

  console.log('\n--- POSITION-LEVEL VALUATION TABLE ---');
  console.log('| Ticker | Canonical Qty | Canonical Cost USD | Quote USD | Market Value USD | Unrealized P/L USD | Return % |');
  console.log('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');

  for (const p of valuation.positions) {
    const quote = quotesMap.get(p.assetId);
    console.log(
      `| ${p.ticker} | ${p.quantity} | ${p.totalCost?.amount} | ${quote?.price} | ${p.marketValue?.amount} | ${p.unrealizedGainLoss?.amount} | ${p.unrealizedGainLossPercent}% |`
    );
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
