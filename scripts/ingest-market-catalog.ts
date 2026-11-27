/* eslint-disable no-console */
/**
 * APP-24C — operational catalog ingestion (owner-scoped, bounded).
 *
 * Uses the exact same core as the HTTP endpoint. No positions, no ledger.
 *
 * Usage:
 *   npx tsx scripts/ingest-market-catalog.ts --dry-run --limit=20
 *   npx tsx scripts/ingest-market-catalog.ts --limit=20
 */
import { PrismaClient } from '@prisma/client';
import { MarketInstrumentRepository } from '@atlas/database';
import { runMarketIngestion } from '../apps/api/src/application/market-catalog/ingest-market-catalog';

function parseArgs(argv: string[]): { limit: number; dryRun: boolean } {
  let limit = 20;
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    const match = /^--limit=(\d+)$/.exec(arg);
    if (match) limit = Number(match[1]);
  }
  return { limit: Math.min(Math.max(limit, 1), 50), dryRun };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url =
    process.env.ATLAS_INGEST_DB_URL ?? 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const repository = new MarketInstrumentRepository(prisma);
    const result = await runMarketIngestion(
      { repository, logger: console },
      { limit: args.limit, dryRun: args.dryRun },
    );
    console.log(
      JSON.stringify(
        {
          mode: result.mode,
          discovered: result.discovered,
          requested: result.requested,
          insertedAssets: result.insertedAssets,
          updatedAssets: result.updatedAssets,
          quotesWritten: result.quotesWritten,
          skipped: result.skipped,
          failed: result.failed,
          providerCalls: result.providerCalls,
          durationMs: result.durationMs,
          plannedProviderCalls: result.plannedProviderCalls,
          candidates: result.candidates.slice(0, 5),
          run: result.run,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
