import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
    },
  });

  try {
    const txCount = await prisma.transaction.count();
    const fxCount = await prisma.fxEvent.count();
    const migs = await prisma.$queryRaw<
      Array<{ count: bigint }>
    >`SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;`;
    const crmAsset = await prisma.asset.findUnique({
      where: { ticker_exchange: { ticker: 'CRM', exchange: 'NYSE' } },
    });
    const crmTx = await prisma.transaction.findFirst({ where: { assetId: crmAsset?.id } });
    const stneAsset = await prisma.asset.findUnique({
      where: { ticker_exchange: { ticker: 'STNE', exchange: 'NASDAQ' } },
    });
    const stneTxs = await prisma.transaction.findMany({ where: { assetId: stneAsset?.id } });

    console.log('--- OWNER DB BASELINE AUDIT ---');
    console.log('Transactions:', txCount, '(expected 162)');
    console.log('FX Events:', fxCount, '(expected 0)');
    console.log('Migrations:', Number(migs[0]?.count), '(expected 52)');
    console.log('CRM Asset exists:', Boolean(crmAsset), 'id:', crmAsset?.id);
    console.log('CRM Tx exists:', Boolean(crmTx), '(expected true)');
    console.log(
      'STNE Txs count:',
      stneTxs.length,
      'qty:',
      stneTxs[0]?.quantity?.toString(),
      '(expected 2.53778)',
    );

    if (txCount !== 162 || fxCount !== 0 || Number(migs[0]?.count) !== 52 || !crmAsset || !crmTx) {
      throw new Error('Baseline audit failure');
    }
    console.log('[BASELINE VALIDATED]');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
