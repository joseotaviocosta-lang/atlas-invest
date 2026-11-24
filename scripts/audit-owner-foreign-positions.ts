import { PrismaClient } from '@prisma/client';
import { TransactionMapper } from '@atlas/database';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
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

  // 1. Fetch transactions for this portfolio
  const txs = await prisma.transaction.findMany({
    where: { portfolioId },
    orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  });

  console.log('Total transactions in portfolio:', txs.length);

  // 2. Filter foreign transactions or inspect assets
  const foreignAssets = await prisma.asset.findMany({
    where: {
      ticker: { in: ['GOOGL', 'DIS', 'XP', 'STNE', 'CRM', 'JNJ', 'BRKB', 'BRK.B'] },
    },
  });

  console.log('\nForeign Assets in DB:');
  for (const a of foreignAssets) {
    console.log(`- ${a.ticker} (id: ${a.id}, exchange: ${a.exchange}, currency: ${a.currency})`);
  }

  // 3. Map to domain and Run Replay Engine
  const domainTxs = txs.map((t) => TransactionMapper.toDomain(t));
  const replayEngine = new PortfolioReplayEngine();
  const replayResult = replayEngine.replay({ portfolioId, transactions: domainTxs });
  const state = replayResult.state;

  console.log('\n=== REPLAY ENGINE CURRENT ASSET POSITIONS (FOREIGN) ===');
  for (const a of foreignAssets) {
    const assetId = createAssetId(a.id);
    const assetState = state.assets.get(assetId);
    if (assetState) {
      console.log(`Ticker: ${a.ticker}`);
      console.log(`  AssetId: ${a.id}`);
      console.log(`  Quantity: ${assetState.quantity.value}`);
      console.log(`  Total Cost: ${assetState.totalCost.amount} ${assetState.totalCost.currency}`);
      console.log(`  Average Cost: ${assetState.averageCost.amount} ${assetState.averageCost.currency}`);
    } else {
      console.log(`Ticker: ${a.ticker} -> NOT FOUND IN STATE`);
    }
  }

  // 4. List all transactions for each foreign asset to see their history
  console.log('\n=== TRANSACTION HISTORY PER FOREIGN ASSET ===');
  for (const a of foreignAssets) {
    const assetTxs = txs.filter((t) => t.assetId === a.id);
    console.log(`\n--- ${a.ticker} (${assetTxs.length} transactions) ---`);
    for (const t of assetTxs) {
      console.log(`  ${t.tradeDate.toISOString().slice(0, 10)} | Type: ${t.type} | Qty: ${t.quantity} | Px: ${t.unitPrice} | Gross: ${t.totalGrossAmount} | Net: ${t.netAmount} | Fees: ${t.fees} | Curr: ${t.currency} | ID: ${t.id}`);
    }
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
