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
    where: { portfolioId, asset: { currency: 'BRL' } },
    include: { asset: true },
    orderBy: { tradeDate: 'asc' }
  });

  const map = new Map<string, { id: string; ticker: string; type: string; firstDate: string; lastDate: string }>();
  for (const t of txs) {
    if (!t.asset) continue;
    const dateStr = t.tradeDate.toISOString().slice(0, 10);
    const ex = map.get(t.assetId);
    if (!ex) {
      map.set(t.assetId, { id: t.assetId, ticker: t.asset.ticker, type: t.asset.type, firstDate: dateStr, lastDate: dateStr });
    } else {
      ex.lastDate = dateStr;
    }
  }

  const list = Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  console.log(`Total 37 BRL assets:`);
  console.log(JSON.stringify(list, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
