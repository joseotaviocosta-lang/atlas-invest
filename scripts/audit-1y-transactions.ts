import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

async function main() {
  const portfolioId = '00000000-0000-4000-8000-000000000002';

  const txs = await prisma.transaction.findMany({
    where: {
      portfolioId,
      tradeDate: {
        gte: new Date('2025-11-24T00:00:00.000Z'),
        lte: new Date('2026-11-24T23:59:59.999Z')
      }
    },
    include: {
      asset: true
    },
    orderBy: { tradeDate: 'asc' }
  });

  console.log('Txs in 1Y window (2025-11-24 to 2026-11-24):', txs.length);
  const byType: Record<string, number> = {};
  const byCurrency: Record<string, number> = {};
  for (const t of txs) {
    byType[t.type] = (byType[t.type] || 0) + 1;
    const cur = t.asset?.currency || 'UNKNOWN';
    byCurrency[cur] = (byCurrency[cur] || 0) + 1;
  }
  console.log('By type:', byType);
  console.log('By currency:', byCurrency);
  if (txs.length > 0) {
    console.log('First tx:', txs[0].tradeDate.toISOString().slice(0, 10), txs[0].type, txs[0].asset?.ticker);
    console.log('Last tx:', txs[txs.length - 1].tradeDate.toISOString().slice(0, 10), txs[txs.length - 1].type, txs[txs.length - 1].asset?.ticker);
  }

  // Also check all-time tx dates for BRL
  const brlTxs = await prisma.transaction.findMany({
    where: {
      portfolioId,
      asset: { currency: 'BRL' }
    },
    include: { asset: true },
    orderBy: { tradeDate: 'asc' }
  });
  console.log('\nTotal BRL transactions all-time:', brlTxs.length);
  if (brlTxs.length > 0) {
    console.log('Earliest BRL tx:', brlTxs[0].tradeDate.toISOString().slice(0, 10), brlTxs[0].type, brlTxs[0].asset?.ticker);
    console.log('Latest BRL tx:', brlTxs[brlTxs.length - 1].tradeDate.toISOString().slice(0, 10), brlTxs[brlTxs.length - 1].type, brlTxs[brlTxs.length - 1].asset?.ticker);
  }

  // Transactions by year for BRL
  const byYear: Record<string, number> = {};
  for (const t of brlTxs) {
    const yr = t.tradeDate.toISOString().slice(0, 4);
    byYear[yr] = (byYear[yr] || 0) + 1;
  }
  console.log('BRL txs by year:', byYear);
}

main().catch(console.error).finally(() => prisma.$disconnect());
