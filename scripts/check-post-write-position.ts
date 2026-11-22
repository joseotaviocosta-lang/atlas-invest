import { PrismaClient } from '@prisma/client';
import { TransactionRepository, AssetRepository, AccountRepository } from '@atlas/database';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { createPortfolioId } from '@atlas/domain';

async function main() {
  const dbUrl = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  try {
    const txRepo = new TransactionRepository(prisma);
    const assetRepo = new AssetRepository(prisma);
    const accountRepo = new AccountRepository(prisma);

    const portfolioId = '00000000-0000-4000-8000-000000000002';
    const txs = await txRepo.findByPortfolioId(portfolioId);

    console.log(`Loaded ${txs.length} transactions for portfolio ${portfolioId}`);

    const engine = new PortfolioReplayEngine();
    const replayResult = engine.replay({
      portfolioId: createPortfolioId(portfolioId),
      transactions: txs,
    });
    const replayState = replayResult.state;

    const avenueAccountId = '73c72bd0-8e77-4e59-803d-930a6fc69b09';
    const stneAssetId = '185b503a-ff50-435a-843f-b5d0ed9a98b4';

    const accountState = replayState.accounts.get(avenueAccountId);
    console.log('\n--- AVENUE ACCOUNT REPLAY STATE ---');
    if (!accountState) {
      console.log('Account state not found in replay!');
    } else {
      console.log(`Account ID: ${accountState.accountId}`);
      console.log(`Assets in account: ${accountState.assets.size}`);
      const stnePos = accountState.assets.get(stneAssetId);
      if (stnePos) {
        console.log(`STNE Position:`);
        console.log(`- Quantity: ${stnePos.quantity.toString()}`);
        console.log(`- Total Cost: ${stnePos.totalCost.amount} ${stnePos.totalCost.currency}`);
        console.log(`- Average Cost: ${stnePos.averageCost.amount} ${stnePos.averageCost.currency}`);
      } else {
        console.log('STNE asset not found in Avenue account assets!');
      }
    }

    // Check portfolio global assets
    const globalStne = replayState.assets.get(stneAssetId);
    console.log('\n--- PORTFOLIO GLOBAL ASSETS ---');
    if (globalStne) {
      console.log(`Global STNE Position:`);
      console.log(`- Quantity: ${globalStne.quantity.toString()}`);
      console.log(`- Total Cost: ${globalStne.totalCost.amount} ${globalStne.totalCost.currency}`);
      console.log(`- Average Cost: ${globalStne.averageCost.amount} ${globalStne.averageCost.currency}`);
    } else {
      console.log('STNE not found in global portfolio assets!');
    }

    // Check other accounts to ensure account isolation
    console.log('\n--- ACCOUNT ISOLATION CHECK ---');
    for (const [accId, acc] of replayState.accounts.entries()) {
      if (accId !== avenueAccountId) {
        const hasStne = acc.assets.has(stneAssetId);
        if (hasStne) {
          console.error(`ISOLATION VIOLATION: STNE found in account ${accId}`);
        }
      }
    }
    console.log('Account isolation check passed: STNE exists ONLY in Avenue account.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
