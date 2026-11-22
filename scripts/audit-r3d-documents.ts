import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import {
  parseAvenueStatement,
  parseAvenueTradeConfirmation,
  detectAvenueLayout,
} from '../packages/import-engine/src/avenue-adapter';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

async function main() {
  console.log('=== APP-23C-R3D DOCUMENTARY AUDIT ===');

  const avenueDir = path.resolve('private-samples/avenue');
  const files = fs.readdirSync(avenueDir);

  console.log(`Files found in ${avenueDir}:`, files);

  for (const file of files) {
    const fullPath = path.join(avenueDir, file);
    const buffer = fs.readFileSync(fullPath);
    const layout = detectAvenueLayout(buffer);
    console.log(`\n--- File: ${file} ---`);
    console.log(`Layout Detection: isAvenue=${layout.isAvenue}, layout=${layout.layout}, confidence=${layout.confidence}`);

    if (layout.layout === 'AVENUE_TRADE_CONFIRMATION') {
      const parsed = parseAvenueTradeConfirmation(buffer);
      console.log('Trade Confirmation parsed:');
      console.log({
        accountNumber: parsed.accountNumber,
        clearingBroker: parsed.clearingBroker,
        candidatesCount: parsed.candidates.length,
        candidates: parsed.candidates.map((c) => ({
          tradeDate: c.tradeDate,
          ticker: c.ticker,
          operation: c.operation,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
          netAmount: c.netAmount,
          currency: c.currency,
          externalId: c.externalId,
        })),
      });
    } else if (layout.layout === 'AVENUE_INVESTMENT_STATEMENT') {
      const parsed = parseAvenueStatement(buffer);
      console.log('Statement parsed:');
      console.log({
        accountNumber: parsed.accountNumber,
        statementPeriod: parsed.statementPeriod,
        summaryTotals: parsed.summaryTotals,
        positionsCount: parsed.positions.length,
        positions: parsed.positions.map((p) => ({
          ticker: p.ticker,
          description: p.description,
          quantity: p.quantity,
          price: p.price,
          marketValue: p.marketValue,
        })),
        cashSnapshots: parsed.cashSnapshots,
        candidatesCount: parsed.candidates.length,
        candidates: parsed.candidates.map((c) => ({
          tradeDate: c.tradeDate,
          ticker: c.ticker,
          operation: c.operation,
          amount: c.amount,
          withholding: c.withholding,
          netAmount: c.netAmount,
        })),
      });
    }
  }

  // Check database baseline
  const txCount = await prisma.transaction.count();
  const fxCount = await prisma.fxEvent.count();
  const assetCount = await prisma.asset.count();
  const migs = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
  `;

  console.log('\n=== ATLAS_LOCAL DATABASE BASELINE AUDIT ===');
  console.log({
    transactions: txCount,
    fxEvents: fxCount,
    assets: assetCount,
    migrations: Number(migs[0]?.count),
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
