/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 quote inspection (READ-ONLY). */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

const tickers = (process.argv[2] ?? 'IRBR3').split(',');
const from = process.argv[3] ?? '2020-09-01';
const to = process.argv[4] ?? '2020-12-31';

async function main(): Promise<void> {
  for (const tk of tickers) {
    const assets = await prisma.asset.findMany({
      where: { ticker: tk },
      select: { id: true, ticker: true, exchange: true, type: true, currency: true, name: true },
    });
    console.log(`\n### ${tk} assets: ${JSON.stringify(assets)}`);
    for (const a of assets) {
      const rows = await prisma.marketQuoteRecord.findMany({
        where: {
          assetId: a.id,
          tradingDate: {
            gte: new Date(`${from}T00:00:00Z`),
            lte: new Date(`${to}T00:00:00Z`),
          },
        },
        orderBy: { tradingDate: 'asc' },
        select: {
          tradingDate: true,
          close: true,
          adjustedClose: true,
          provider: true,
          providerSymbol: true,
        },
      });
      console.log(`asset ${a.id} exchange=${a.exchange} rows=${rows.length}`);
      for (const r of rows) {
        console.log(
          `${r.tradingDate.toISOString().slice(0, 10)} close=${r.close.toString()} adj=${r.adjustedClose ? r.adjustedClose.toString() : 'null'} provider=${r.provider} sym=${r.providerSymbol}`,
        );
      }
      const providers = await prisma.marketQuoteRecord.groupBy({
        by: ['provider'],
        where: { assetId: a.id },
        _count: true,
        _min: { tradingDate: true },
        _max: { tradingDate: true },
      });
      console.log('providers=', JSON.stringify(providers));
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
