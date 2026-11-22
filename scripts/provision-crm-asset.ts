import { PrismaClient } from '@prisma/client';

async function main() {
  const dbUrl = process.env.TARGET_DATABASE_URL || 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  console.log(`[Provision CRM] Connecting to: ${dbUrl}`);

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    // 1. Pre-flight invariant check
    const txCount = await prisma.transaction.count();
    const fxCount = await prisma.fxEvent.count();
    const migCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
    `;
    const migrations = Number(migCount[0]?.count ?? 0);

    console.log(`[Pre-Flight] Transactions: ${txCount}, FX Events: ${fxCount}, Migrations: ${migrations}`);

    if (txCount !== 161) {
      throw new Error(`Invariant violation: expected exactly 161 transactions, found ${txCount}`);
    }
    if (fxCount !== 0) {
      throw new Error(`Invariant violation: expected exactly 0 fx events, found ${fxCount}`);
    }
    if (migrations !== 52) {
      throw new Error(`Invariant violation: expected exactly 52 migrations, found ${migrations}`);
    }

    // 2. Provision Tradable Asset: CRM on NYSE
    // CUSIP Evidence: 79466L302 (documentary audit only, schema unaltered)
    let crm = await prisma.asset.findUnique({
      where: {
        ticker_exchange: {
          ticker: 'CRM',
          exchange: 'NYSE',
        },
      },
    });

    if (!crm) {
      crm = await prisma.asset.create({
        data: {
          ticker: 'CRM',
          name: 'Salesforce, Inc. Common Stock',
          type: 'STOCK',
          currency: 'USD',
          exchange: 'NYSE',
        },
      });
      console.log(`[Created Asset CRM] id=${crm.id}, ticker=${crm.ticker}, exchange=${crm.exchange}, name=${crm.name}, currency=${crm.currency}, type=${crm.type}`);
    } else {
      console.log(`[Existing Asset CRM] id=${crm.id}, ticker=${crm.ticker}, exchange=${crm.exchange}`);
    }

    // 3. Post-creation read-back and invariant validation
    console.log('\n--- FULL CRM ASSET READ-BACK ---');
    const readAsset = await prisma.asset.findUnique({ where: { id: crm.id } });
    console.log('CRM Asset Record:', JSON.stringify(readAsset, null, 2));

    const postTxCount = await prisma.transaction.count();
    const postFxCount = await prisma.fxEvent.count();
    const postMigCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
    `;
    const postMigrations = Number(postMigCount[0]?.count ?? 0);

    console.log('\n--- POST-PROVISION INVARIANTS ---');
    console.log(`Transactions: ${postTxCount} (expected: 161, diff: ${postTxCount - txCount})`);
    console.log(`FX Events:    ${postFxCount} (expected: 0, diff: ${postFxCount - fxCount})`);
    console.log(`Migrations:   ${postMigrations} (expected: 52)`);

    if (postTxCount !== 161 || postFxCount !== 0 || postMigrations !== 52) {
      throw new Error('Post-provision invariant validation failed!');
    }

    console.log('\n[SUCCESS] CRM asset provisioned and verified safely with ZERO writes to transactions, fx_events, or ledger.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
