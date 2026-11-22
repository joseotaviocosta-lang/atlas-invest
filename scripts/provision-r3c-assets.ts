import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

interface AssetToCreate {
  ticker: string;
  name: string;
  type: string;
  exchange: string;
  currency: string;
}

const assetsToCreate: AssetToCreate[] = [
  {
    ticker: 'XP',
    name: 'XP Inc. Class A Common Shares',
    type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
  },
  {
    ticker: 'BRKB',
    name: 'Berkshire Hathaway Inc. Class B',
    type: 'STOCK',
    exchange: 'NYSE',
    currency: 'USD',
  },
  {
    ticker: 'JNJ',
    name: 'Johnson & Johnson Common Stock',
    type: 'STOCK',
    exchange: 'NYSE',
    currency: 'USD',
  },
  {
    ticker: 'GOOGL',
    name: 'Alphabet Inc. Class A Common Stock',
    type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
  },
  {
    ticker: 'DIS',
    name: 'The Walt Disney Company Common Stock',
    type: 'STOCK',
    exchange: 'NYSE',
    currency: 'USD',
  },
];

async function main() {
  console.log('=== APP-23C-R3C: STRUCTURAL ASSET PROVISIONING (atlas_local) ===');

  // Pre-audit
  const preTx = await prisma.transaction.count();
  const preFx = await prisma.fxEvent.count();
  const preAssets = await prisma.asset.count();
  console.log('PRE-PROVISIONING AUDIT:');
  console.log({ preTx, preFx, preAssets });

  if (preTx !== 162 || preFx !== 0) {
    throw new Error(`Integrity violation: preTx=${preTx}, preFx=${preFx}`);
  }

  const createdRecords = [];

  for (const item of assetsToCreate) {
    // Check if exists
    const existing = await prisma.asset.findUnique({
      where: {
        ticker_exchange: {
          ticker: item.ticker,
          exchange: item.exchange,
        },
      },
    });

    if (existing) {
      console.log(`Asset ${item.ticker} already exists:`, existing.id);
      createdRecords.push(existing);
      continue;
    }

    const created = await prisma.asset.create({
      data: {
        ticker: item.ticker,
        name: item.name,
        type: item.type,
        exchange: item.exchange,
        currency: item.currency,
      },
    });

    console.log(`Created asset: ${created.ticker} -> ${created.id}`);
    createdRecords.push(created);
  }

  // Complete read-back
  console.log('\n=== COMPLETE READ-BACK OF PROVISIONED ASSETS ===');
  for (const record of createdRecords) {
    const fetched = await prisma.asset.findUnique({
      where: { id: record.id },
    });
    console.log(JSON.stringify(fetched, null, 2));
  }

  // Post-audit invariants
  const postTx = await prisma.transaction.count();
  const postFx = await prisma.fxEvent.count();
  const postAssets = await prisma.asset.count();
  const migs = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
  `;

  console.log('\n=== POST-PROVISIONING INVARIANTS AUDIT ===');
  console.log('Transactions:', postTx, '(expected 162)');
  console.log('FX Events:', postFx, '(expected 0)');
  console.log('Migrations:', Number(migs[0]?.count), '(expected 52)');
  console.log('Total Assets:', postAssets, '(expected 52, was 47)');

  if (postTx !== 162 || postFx !== 0 || Number(migs[0]?.count) !== 52 || postAssets !== 52) {
    throw new Error('Post-provisioning audit failure!');
  }

  console.log('\n[SUCCESS: ALL 5 ASSETS STRUCTURALLY CREATED WITH ZERO TRANSACTION MUTATION]');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
