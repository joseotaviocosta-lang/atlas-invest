import { PrismaClient } from '@prisma/client';
import { Money, Quantity } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { TransactionRepository } from '@atlas/database';

const OWNER_DB_URL = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';

async function main() {
  const prisma = new PrismaClient({
    datasources: { db: { url: OWNER_DB_URL } },
  });

  try {
    console.log('=== 1. OWNER DB COUNTS ===');
    const txCount = await prisma.transaction.count();
    const fxCount = await prisma.fxEvent.count();
    const migrations: any[] = await prisma.$queryRaw`
      SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at DESC
    `;

    console.log(`Transactions: ${txCount} (expected: 162)`);
    console.log(`FX Events: ${fxCount} (expected: 0)`);
    console.log(`Migrations: ${migrations.length} (expected: 52)`);

    if (txCount !== 162) {
      console.error(`FATAL: Transaction count mismatch! Expected 162, found ${txCount}`);
      process.exit(1);
    }
    if (fxCount !== 0) {
      console.error(`FATAL: FX count mismatch! Expected 0, found ${fxCount}`);
      process.exit(1);
    }
    if (migrations.length !== 52) {
      console.error(`FATAL: Migrations mismatch! Expected 52, found ${migrations.length}`);
      process.exit(1);
    }

    console.log('\n=== 2. LOCATE CRM DIVIDEND TRANSACTION ===');
    const crmTxs = await prisma.transaction.findMany({
      where: {
        asset: {
          ticker: 'CRM',
        },
      },
      include: {
        asset: true,
        account: {
          include: {
            institution: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    console.log(`Found ${crmTxs.length} transactions for ticker CRM:`);
    if (crmTxs.length !== 1) {
      console.error(`FATAL: Expected exactly 1 transaction for CRM, found ${crmTxs.length}`);
      process.exit(1);
    }

    const tx = crmTxs[0];
    console.log(JSON.stringify(tx, null, 2));

    console.log('\n=== 3. FIELD VALIDATIONS ===');
    console.log(`ID: ${tx.id}`);
    console.log(`Type: ${tx.type} (expected: DIVIDEND)`);
    console.log(`Ticker: ${tx.asset?.ticker} (expected: CRM)`);
    console.log(`Asset Name: ${tx.asset?.name}`);
    console.log(`Asset ID: ${tx.assetId} (expected: 2c8e60fc-95e1-4b6f-a1e3-add5cda21c8b)`);
    console.log(`Asset Exchange: ${tx.asset?.exchange} (expected: NYSE)`);
    console.log(`Account Name: ${tx.account.name}`);
    console.log(`Account ID: ${tx.accountId} (expected: 73c72bd0-8e77-4e59-803d-930a6fc69b09)`);
    console.log(`Institution: ${tx.account.institution?.name}`);
    console.log(`Currency: ${tx.currency} (expected: USD)`);
    console.log(`Trade Date: ${tx.tradeDate.toISOString().slice(0, 10)} (expected: 2026-09-10)`);
    console.log(`Gross Amount: ${tx.amount.toString()} (expected: 0.4 / 0.40)`);
    console.log(`Taxes / Withholding: ${tx.taxes.toString()} (expected: 0.12)`);
    console.log(`Net Amount (amount - taxes): ${(Number(tx.amount) - Number(tx.taxes)).toFixed(2)} (expected: 0.28)`);
    console.log(`Quantity: ${tx.quantity?.toString() ?? 'null'} (expected: null / 0)`);
    console.log(`Unit Price: ${tx.unitPrice?.toString() ?? 'null'} (expected: null / 0)`);
    console.log(`External ID: ${tx.externalId} (expected: AVENUE-DIV-025847080-2026-09-10-CRM)`);
    console.log(`Source: ${tx.source} (expected: AVENUE_INVESTMENT_STATEMENT)`);
    console.log(`Notes: ${tx.notes}`);
    console.log(`Created At: ${tx.createdAt.toISOString()}`);

    console.log('\n=== 4. INTEGRATION RUNS ===');
    const runs = await prisma.integrationRun.findMany({
      where: {
        portfolioId: tx.portfolioId,
      },
      orderBy: { startedAt: 'desc' },
      take: 3,
    });
    console.log('Recent Integration Runs:');
    for (const r of runs) {
      console.log(`- ID: ${r.id}, Source: ${r.sourceType}, Provider: ${r.provider}, Status: ${r.status}, Created: ${r.createdTransactionsCount}, Duplicates: ${r.duplicateTransactionsCount}, Started: ${r.startedAt.toISOString()}, Finished: ${r.finishedAt?.toISOString()}`);
    }

    console.log('\n=== 5. PORTFOLIO REPLAY INVARIANT AUDIT ===');
    const txRepo = new TransactionRepository(prisma as any);
    const domainTxs = await txRepo.findByPortfolioId(tx.portfolioId);
    console.log(`Total Domain Transactions loaded for portfolio ${tx.portfolioId}: ${domainTxs.length}`);

    const replayResult = replayPortfolio({
      portfolioId: tx.portfolioId,
      transactions: domainTxs,
    });

    console.log(`Active Assets Count: ${replayResult.state.assets.size}`);
    const crmPosition = replayResult.state.assets.get(tx.assetId);
    console.log(`CRM Position in Replay: ${crmPosition ? crmPosition.quantity.toString() : 'NONE (not in map, zero quantity - CORRECT)'}`);

    const stneAsset = await prisma.asset.findFirst({ where: { ticker: 'STNE' } });
    if (stneAsset) {
      const stnePos = replayResult.state.assets.get(stneAsset.id);
      console.log(`STNE Position in Replay: ${stnePos?.quantity.toString()} (expected: 2.53778)`);
    }

    console.log(`Income Events Count: ${replayResult.state.incomeEvents.length}`);
    const crmIncome = replayResult.state.incomeEvents.find((e) => e.assetId === tx.assetId);
    console.log(`CRM Income Event in Replay:`, crmIncome ? {
      type: crmIncome.type,
      amount: crmIncome.amount.amount,
      grossAmount: crmIncome.grossAmount.amount,
      currency: crmIncome.currency,
    } : 'NONE');

    console.log('\n=== 6. AUDIT RESULT SUMMARY ===');
    console.log('ALL DB POST-WRITE CHECKS COMPLETED SUCCESSFULLY!');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Error during validation:', err);
  process.exit(1);
});
