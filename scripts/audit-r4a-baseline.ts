import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

async function main() {
  console.log('=== APP-23C-R4A OWNER BASELINE AUDIT ===');
  const txCount = await prisma.transaction.count();
  const fxCount = await prisma.fxEvent.count();
  const assetCount = await prisma.asset.count();
  const migs = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
  `;

  const stne = await prisma.asset.findFirst({ where: { ticker: 'STNE' } });
  const crm = await prisma.asset.findFirst({ where: { ticker: 'CRM' } });

  const stneTxs = stne
    ? await prisma.transaction.findMany({ where: { assetId: stne.id } })
    : [];
  const crmTxs = crm
    ? await prisma.transaction.findMany({ where: { assetId: crm.id } })
    : [];

  console.log({
    transactions: txCount,
    fxEvents: fxCount,
    assets: assetCount,
    migrations: Number(migs[0]?.count),
    stneTxCount: stneTxs.length,
    stneQuantity: stneTxs.reduce((sum, t) => sum + parseFloat(t.quantity?.toString() || '0'), 0).toFixed(5),
    crmTxCount: crmTxs.length,
    crmDividends: crmTxs.filter((t) => t.type === 'DIVIDEND').length,
    crmQuantity: crmTxs.reduce((sum, t) => sum + parseFloat(t.quantity?.toString() || '0'), 0).toFixed(5),
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
