import { PrismaClient } from '@atlas/database/node_modules/@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

async function main() {
  console.log('--- AUDITING R3C ASSET CANDIDATES IN OWNER DB (atlas_local) ---');

  const tickersToCheck = [
    'XP', 'BRKB', 'BRK.B', 'BRK/B', 'JNJ', 'GOOGL', 'GOOG', 'DIS',
    'XPBR31', 'BERK34', 'JNJB34', 'GOGL34', 'GOGL35', 'DISB34',
    'STNE', 'CRM'
  ];

  const matchedByTicker = await prisma.asset.findMany({
    where: {
      ticker: { in: tickersToCheck },
    },
  });

  console.log('Matched by ticker:', JSON.stringify(matchedByTicker, null, 2));

  const matchedByName = await prisma.asset.findMany({
    where: {
      OR: [
        { name: { contains: 'Berkshire', mode: 'insensitive' } },
        { name: { contains: 'Johnson', mode: 'insensitive' } },
        { name: { contains: 'Google', mode: 'insensitive' } },
        { name: { contains: 'Alphabet', mode: 'insensitive' } },
        { name: { contains: 'Disney', mode: 'insensitive' } },
        { name: { contains: 'XP', mode: 'insensitive' } },
      ],
    },
  });

  console.log('Matched by name/issuer query:', JSON.stringify(matchedByName, null, 2));

  const totalAssets = await prisma.asset.count();
  const totalTransactions = await prisma.transaction.count();
  const totalFx = await prisma.fxEvent.count();

  console.log({
    totalAssets,
    totalTransactions,
    totalFx,
  });

  const allAssets = await prisma.asset.findMany({
    select: { ticker: true, exchange: true, currency: true, name: true, type: true },
    orderBy: { ticker: 'asc' },
  });

  console.log('All existing assets in atlas_local:');
  for (const a of allAssets) {
    console.log(`- ${a.ticker} (${a.exchange ?? 'NO_EXCH'}, ${a.currency}): ${a.name} [${a.type}]`);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
