import { PrismaClient } from '@prisma/client';

async function main() {
  const dbUrl = process.env.TARGET_DATABASE_URL || 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  console.log(`[Provision] Connecting to: ${dbUrl}`);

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

    if (txCount !== 160) {
      throw new Error(`Invariant violation: expected exactly 160 transactions, found ${txCount}`);
    }
    if (fxCount !== 0) {
      throw new Error(`Invariant violation: expected exactly 0 fx events, found ${fxCount}`);
    }
    if (migrations !== 52) {
      throw new Error(`Invariant violation: expected exactly 52 migrations, found ${migrations}`);
    }

    // 2. Provision Institution: Avenue Securities LLC
    let avenue = await prisma.institution.findFirst({
      where: { name: 'Avenue Securities LLC' },
    });
    if (!avenue) {
      avenue = await prisma.institution.create({
        data: {
          name: 'Avenue Securities LLC',
          type: 'BROKER',
          country: 'US',
        },
      });
      console.log(`[Created Institution] id=${avenue.id}, name=${avenue.name}, type=${avenue.type}, country=${avenue.country}`);
    } else {
      console.log(`[Existing Institution] id=${avenue.id}, name=${avenue.name}`);
    }

    // 3. Provision Account: Avenue Securities - Conta Investimento USD (portfolio: 00000000-0000-4000-8000-000000000002)
    const targetPortfolioId = '00000000-0000-4000-8000-000000000002';
    const portfolio = await prisma.portfolio.findUnique({
      where: { id: targetPortfolioId },
    });
    if (!portfolio) {
      throw new Error(`Target portfolio ${targetPortfolioId} not found in database.`);
    }

    let account = await prisma.account.findFirst({
      where: {
        portfolioId: targetPortfolioId,
        institutionId: avenue.id,
        currency: 'USD',
      },
    });
    if (!account) {
      account = await prisma.account.create({
        data: {
          portfolioId: targetPortfolioId,
          institutionId: avenue.id,
          name: 'Avenue Securities - Conta Investimento USD',
          currency: 'USD',
          status: 'ACTIVE',
        },
      });
      console.log(`[Created Account] id=${account.id}, portfolioId=${account.portfolioId}, name=${account.name}, currency=${account.currency}, status=${account.status}`);
    } else {
      console.log(`[Existing Account] id=${account.id}, name=${account.name}`);
    }

    // 4. Provision Tradable Asset: STNE on NASDAQ
    let stne = await prisma.asset.findUnique({
      where: {
        ticker_exchange: {
          ticker: 'STNE',
          exchange: 'NASDAQ',
        },
      },
    });
    if (!stne) {
      stne = await prisma.asset.create({
        data: {
          ticker: 'STNE',
          name: 'StoneCo Ltd. Class A Common Shares',
          type: 'STOCK',
          currency: 'USD',
          exchange: 'NASDAQ',
        },
      });
      console.log(`[Created Asset] id=${stne.id}, ticker=${stne.ticker}, exchange=${stne.exchange}, name=${stne.name}, currency=${stne.currency}, type=${stne.type}`);
    } else {
      console.log(`[Existing Asset] id=${stne.id}, ticker=${stne.ticker}, exchange=${stne.exchange}`);
    }

    // 5. Post-creation read-back and invariant validation
    console.log('\n--- FULL STRUCTURAL READ-BACK ---');
    const readInstitution = await prisma.institution.findUnique({ where: { id: avenue.id } });
    const readAccount = await prisma.account.findUnique({ where: { id: account.id } });
    const readAsset = await prisma.asset.findUnique({ where: { id: stne.id } });

    console.log('Institution:', JSON.stringify(readInstitution, null, 2));
    console.log('Account:', JSON.stringify(readAccount, null, 2));
    console.log('Asset:', JSON.stringify(readAsset, null, 2));

    const postTxCount = await prisma.transaction.count();
    const postFxCount = await prisma.fxEvent.count();
    const postMigCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
    `;
    const postMigrations = Number(postMigCount[0]?.count ?? 0);

    console.log('\n--- POST-PROVISION INVARIANTS ---');
    console.log(`Transactions: ${postTxCount} (expected: 160, diff: ${postTxCount - txCount})`);
    console.log(`FX Events:    ${postFxCount} (expected: 0, diff: ${postFxCount - fxCount})`);
    console.log(`Migrations:   ${postMigrations} (expected: 52)`);

    if (postTxCount !== 160 || postFxCount !== 0 || postMigrations !== 52) {
      throw new Error('Post-provision invariant validation failed!');
    }

    console.log('\n[SUCCESS] Structural records created and verified safely with ZERO writes to transactions, fx_events, or ledger.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
