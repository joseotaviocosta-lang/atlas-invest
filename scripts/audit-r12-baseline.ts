import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

async function main() {
  const totalTxs = await prisma.transaction.count();
  const portfolios = await prisma.portfolio.findMany({
    select: { id: true, name: true, _count: { select: { transactions: true } } },
  });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const migs = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
  `;

  console.log('=== R12 BASELINE VERIFICATION ===');
  console.log({
    totalTransactions: totalTxs,
    portfolios: portfolios.map((p) => ({ id: p.id, name: p.name, txCount: p._count.transactions })),
    fxEvents: fxCount,
    assets: assetsCount,
    migrations: Number(migs[0]?.count),
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
