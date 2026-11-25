/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 ticker resolution (READ-ONLY). */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

const ids = [
  'a236d916-454b-4186-844f-b3cd61c327e4',
  'c9359a0c-e690-48fe-9af8-05250371a890',
  'dc7afccc-b7e9-4183-b8dd-d491522b8aa4',
  '87f7e4a7-2fd9-45c5-ad1d-17e06dcf169a',
];

async function main(): Promise<void> {
  const rows = await prisma.asset.findMany({ where: { id: { in: ids } } });
  for (const a of rows) {
    console.log(JSON.stringify({ id: a.id, ticker: a.ticker, name: a.name, type: a.type }));
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
