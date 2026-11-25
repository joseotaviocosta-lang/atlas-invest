/* eslint-disable no-console */
/** APP-23D-R3 — read-only owner baseline audit (counts only, no API). */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

async function main(): Promise<void> {
  const totalTxs = await prisma.transaction.count();
  const portTxs = await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } });
  const brlTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL' },
  });
  const usdTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'USD' },
  });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const mig: Array<{ count: bigint }> = await prisma.$queryRaw`
    SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const migCount = Number(mig[0]?.count ?? 0);
  const marketQuotes = await prisma.marketQuoteRecord.count();
  const benchmarkObservations = await prisma.benchmarkObservationRecord.count();

  const out = {
    totalTxs,
    portTxs,
    brlTxs,
    usdTxs,
    fxCount,
    assetsCount,
    migCount,
    marketQuotes,
    benchmarkObservations,
  };
  console.log(JSON.stringify(out, null, 2));
  const expected = {
    totalTxs: 172,
    portTxs: 157,
    brlTxs: 145,
    usdTxs: 12,
    fxCount: 0,
    assetsCount: 52,
    migCount: 52,
    marketQuotes: 51436,
    benchmarkObservations: 3489,
  };
  const ok = Object.entries(expected).every(
    ([key, value]) => out[key as keyof typeof out] === value,
  );
  console.log(ok ? 'BASELINE_OK' : 'BASELINE_MISMATCH');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
