import { PrismaClient } from '@prisma/client';
import { TransactionRepository } from '@atlas/database';
import { classifyOne, resolveAsset, matchAccountForB3Institution } from '@atlas/import-engine';

async function main() {
  const dbUrl = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  try {
    const portfolioId = '00000000-0000-4000-8000-000000000002';
    const txRepo = new TransactionRepository(prisma);

    const [txs, assets, accounts, institutions] = await Promise.all([
      txRepo.findByPortfolioId(portfolioId),
      prisma.asset.findMany(),
      prisma.account.findMany({ where: { portfolioId } }),
      prisma.institution.findMany(),
    ]);

    console.log('=== IDEMPOTENCY & DUPLICATE DETECTION PROOF ===');
    console.log(`Current ledger transaction count for portfolio: ${txs.length}`);

    // Map existing ledger rows to ExistingLedgerRow
    const existingLedgerRows = txs.map((t) => ({
      id: t.id,
      tradeDate: t.tradeDate.toString(),
      assetId: t.assetId ? String(t.assetId) : null,
      accountId: t.accountId ? String(t.accountId) : null,
      type: t.type,
      quantity: t.quantity?.toString() ?? null,
      unitPrice: t.unitPrice?.amount ?? null,
      currency: t.currency,
      provider: t.provider ?? null,
      externalId: t.externalId ?? null,
    }));

    // Check if the AVA0817 transaction is present in existingLedgerRows
    const existingTx = existingLedgerRows.find((r) => r.externalId === 'AVA0817');
    console.log('\nFound existing transaction in ledger:');
    console.log(`- ID: ${existingTx?.id}`);
    console.log(`- ExternalId: ${existingTx?.externalId}`);
    console.log(`- Provider: ${existingTx?.provider}`);
    console.log(`- TradeDate: ${existingTx?.tradeDate}`);
    console.log(`- Quantity: ${existingTx?.quantity}`);

    // Simulate incoming parsed candidate from the exact same Trade Confirmation
    const simulatedCandidate = {
      rowNumber: 1,
      tradeDate: '2026-08-14',
      settlementDate: '2026-08-17',
      ticker: 'STNE',
      operation: 'BUY' as const,
      quantity: '2.53778',
      unitPrice: '9.5477',
      currency: 'USD',
      fees: '0.00',
      accountLabel: '6AU-69434',
      brokerLabel: 'Avenue Securities LLC',
      normalizedInstitution: 'AVENUE',
      externalId: 'AVA0817',
      tradeNumber: 'AVA0817',
      cusip: 'G85158106',
      description: 'STONECO LTD CLASS A COMMON SHARES',
      principal: '24.23',
      netAmount: '24.23',
      status: 'NEEDS_REVIEW' as const,
      issues: [],
    };

    // 1. Resolve asset
    const assetMatch = resolveAsset(simulatedCandidate.ticker, assets.map((a) => ({
      id: a.id,
      ticker: a.ticker,
      exchange: a.exchange,
      currency: a.currency,
    })));

    // 2. Resolve account
    const matchedAccount = matchAccountForB3Institution(
      simulatedCandidate.normalizedInstitution,
      accounts.map((a) => ({
        id: a.id,
        name: a.name,
        institutionId: a.institutionId,
      })),
      institutions.map((i) => ({ id: i.id, name: i.name })),
    );

    // 3. Classify with existing ledger rows
    const classified = classifyOne({
      portfolioId,
      provider: 'AVENUE_PDF',
      candidate: simulatedCandidate,
      assetMatch,
      accountMatch: {
        resolution: matchedAccount.resolution,
        account: matchedAccount.account,
        candidates: matchedAccount.candidates,
      },
      existing: existingLedgerRows,
    });

    console.log('\n--- CLASSIFICATION RESULT ON REIMPORT ---');
    console.log(`Status: ${classified.status}`);
    console.log(`Duplicate Status: ${classified.duplicate}`);
    console.log(`Duplicate Match Reason: ${classified.duplicateReason}`);
    console.log(`Matched Existing Transaction ID: ${classified.matchedTransactionId}`);
    console.log(`Issues: ${JSON.stringify(classified.issues)}`);

    if (classified.duplicate !== 'EXACT_DUPLICATE') {
      throw new Error(`Expected EXACT_DUPLICATE, got ${classified.duplicate}`);
    }

    console.log('\n[SUCCESS] Reimport correctly identified as EXACT_DUPLICATE!');
    console.log('Confirmation use-case will refuse/block second write, ensuring strict idempotency.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
