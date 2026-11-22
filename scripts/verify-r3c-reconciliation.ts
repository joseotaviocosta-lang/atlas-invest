import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { parseAvenueStatement } from '../packages/import-engine/src/avenue-adapter';
import { reconcileAvenueStatement } from '../packages/import-engine/src/avenue-reconciliation';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

async function main() {
  console.log('=== APP-23C-R3C: RECONCILIATION VERIFICATION ON REAL ATLAS_LOCAL ===');

  const pdfPath = path.resolve('private-samples/avenue/Stmt_20261031.pdf');
  const buffer = fs.readFileSync(pdfPath);
  const parsed = parseAvenueStatement(buffer);
  console.log('Successfully parsed real PDF:', pdfPath);

  // Fetch all assets from real atlas_local
  const dbAssets = await prisma.asset.findMany();
  const catalogAssets = dbAssets.map((a) => ({
    id: a.id,
    ticker: a.ticker,
    name: a.name,
    exchange: a.exchange,
    currency: a.currency,
  }));

  console.log(`Loaded ${catalogAssets.length} catalog assets from atlas_local.`);

  // Find the real Avenue account in atlas_local
  const account = await prisma.account.findFirst({
    where: {
      id: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    },
    include: {
      portfolio: true,
    },
  });

  if (!account) {
    throw new Error('Avenue account not found in atlas_local');
  }

  console.log(`Found Avenue account: ${account.id} (${account.accountNumber}) in portfolio: ${account.portfolioId}`);

  // Fetch all transactions for this account in atlas_local
  const txs = await prisma.transaction.findMany({
    where: {
      portfolioId: account.portfolioId,
      accountId: account.id,
    },
    include: {
      asset: true,
    },
  });

  console.log(`Found ${txs.length} transactions in atlas_local for Avenue account`);

  // Compute ledger positions by assetId
  const ledgerPositionsByAssetId = new Map<string, { quantity: string; averageCost?: string }>();
  for (const t of txs) {
    if (!t.assetId) continue;
    const existing = ledgerPositionsByAssetId.get(t.assetId) || {
      quantity: '0',
    };

    if (t.type === 'BUY') {
      const current = parseFloat(existing.quantity);
      const added = parseFloat(t.quantity?.toString() || '0');
      existing.quantity = (current + added).toFixed(5);
    }
    ledgerPositionsByAssetId.set(t.assetId, existing);
  }

  console.log('Ledger positions by assetId:', Array.from(ledgerPositionsByAssetId.entries()));

  const recon = reconcileAvenueStatement({
    statementMetadata: parsed,
    accountRef: {
      id: account.id,
      name: account.name,
      currency: account.currency,
    },
    catalogAssets,
    ledgerPositionsByAssetId,
    asOfDate: '2026-10-31',
  });

  console.log('\n=== RECONCILIATION SUMMARY ===');
  console.log(JSON.stringify(recon.summary, null, 2));

  console.log('\n=== ASSET DIAGNOSTICS (ITEMS) ===');
  for (const item of recon.items) {
    console.log(
      `- ${item.ticker.padEnd(6)} (${(item.exchange || 'N/A').padEnd(6)}): status=${item.status.padEnd(25)} reason=${(item.reason || '').padEnd(28)} stmtQty=${(item.statementQuantity || '').padEnd(9)} ledgerQty=${(item.ledgerQuantity || '').padEnd(9)} assetId=${item.assetId || 'none'}`
    );
  }

  console.log('\n=== CASH DIAGNOSTIC ===');
  console.log(JSON.stringify(recon.cash, null, 2));

  // Assertions for APP-23C-R3C
  if (recon.summary.unresolvedAssets !== 0) {
    throw new Error(`Expected 0 unresolved assets, got ${recon.summary.unresolvedAssets}`);
  }
  if (recon.summary.statementOnly !== 6) {
    throw new Error(`Expected 6 statement-only assets, got ${recon.summary.statementOnly}`);
  }
  if (recon.summary.quantityMismatch !== 1) {
    throw new Error(`Expected 1 quantity mismatch, got ${recon.summary.quantityMismatch}`);
  }
  if (recon.summary.totalStatementPositions !== 7) {
    throw new Error(`Expected 7 total positions, got ${recon.summary.totalStatementPositions}`);
  }

  // Check that all 5 newly provisioned assets are STATEMENT_POSITION_ONLY
  const targetTickers = ['XP', 'BRKB', 'JNJ', 'GOOGL', 'DIS'];
  for (const ticker of targetTickers) {
    const item = recon.items.find((d) => d.ticker === ticker);
    if (!item) throw new Error(`Missing diagnostic for ${ticker}`);
    if (item.status !== 'STATEMENT_POSITION_ONLY') {
      throw new Error(`Expected ${ticker} to be STATEMENT_POSITION_ONLY, got ${item.status}`);
    }
    if (item.reason !== 'NO_LEDGER_HISTORY') {
      throw new Error(`Expected ${ticker} reason to be NO_LEDGER_HISTORY, got ${item.reason}`);
    }
    if (!item.assetId) {
      throw new Error(`Expected ${ticker} to have resolved assetId`);
    }
  }

  console.log('\n[SUCCESS: ALL 5 ASSETS ARE RESOLVED AND PROVEN AS STATEMENT_POSITION_ONLY]');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
