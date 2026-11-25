/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 trade-vs-quote price basis detector (READ-ONLY). */
import { PrismaClient } from '@prisma/client';
import { LocalDate, Quantity, Money, Currency } from '@atlas/domain';
import {
  TransactionRepository,
  AssetRepository,
  PrismaMarketQuoteRepository,
} from '@atlas/database';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const quoteRepo = new PrismaMarketQuoteRepository(prisma);
const txRepo = new TransactionRepository(prisma);
const assetRepo = new AssetRepository(prisma);

async function quoteAt(assetId: string, date: LocalDate): Promise<{ close: string; priceDate: string; status: string } | null> {
  const exact = await quoteRepo.findByAssetDate(assetId as never, date);
  if (exact) return { close: exact.close, priceDate: date.toString(), status: 'EXACT' };
  const fromJs = new Date(Date.UTC(date.year, date.month - 1, date.day) - 7 * 86400000);
  const fromDate = LocalDate.fromParts(fromJs.getUTCFullYear(), fromJs.getUTCMonth() + 1, fromJs.getUTCDate());
  const range = await quoteRepo.findRange(assetId as never, fromDate, date);
  const sorted = [...range].sort((a, b) => b.tradingDate.compare(a.tradingDate));
  const latest = sorted.find((q) => q.tradingDate.compare(date) <= 0);
  if (latest) return { close: latest.close, priceDate: latest.tradingDate.toString(), status: 'PREVIOUS_TRADING_DAY' };
  return null;
}

async function main(): Promise<void> {
  const txs = await txRepo.findByPortfolioId(PORTFOLIO_ID);
  const brlTrades = txs.filter(
    (t) => t.currency === 'BRL' && (t.type === 'BUY' || t.type === 'SELL'),
  );
  const flagged: Array<Record<string, unknown>> = [];
  const all: Array<Record<string, unknown>> = [];

  for (const t of brlTrades) {
    const a = t as unknown as {
      type: string;
      tradeDate: LocalDate;
      assetId?: { value?: string } | string;
      quantity?: { value: string };
      unitPrice?: { amount: string };
    };
    const assetId = typeof a.assetId === 'string' ? a.assetId : (a.assetId as { value?: string })?.value;
    if (!assetId || !a.quantity || !a.unitPrice) continue;
    const asset = await assetRepo.findById(assetId);
    if (!asset) continue;
    const q = await quoteAt(assetId, a.tradeDate);
    if (!q) continue;
    const ratio = Quantity.from(q.close).divide(Quantity.from(a.unitPrice.amount));
    const r = ratio.value;
    const row = {
      date: a.tradeDate.toString(),
      type: t.type,
      ticker: asset.ticker,
      qty: a.quantity.value,
      unitPrice: a.unitPrice.amount,
      quoteClose: q.close,
      priceDate: q.priceDate,
      quoteStatus: q.status,
      ratio: r,
    };
    all.push(row);
    const n = Number(r);
    if (n > 1.5 || n < 1 / 1.5) flagged.push(row);
  }

  console.log(`BRL trades with quote = ${all.length}`);
  console.log(`FLAGGED (quote/price ratio outside [0.667, 1.5]) = ${flagged.length}`);
  for (const f of flagged) console.log(JSON.stringify(f));

  // Distribution of ratios near 1
  console.log('\n--- ratio histogram (bucket) ---');
  const buckets: Record<string, number> = {};
  for (const row of all) {
    const n = Number(row.ratio);
    const b =
      n < 0.1 ? '<0.1' : n < 0.5 ? '0.1-0.5' : n < 0.9 ? '0.5-0.9' : n <= 1.1 ? '~1' : n <= 2 ? '1.1-2' : n <= 10 ? '2-10' : n <= 30 ? '10-30' : '>30';
    buckets[b] = (buckets[b] ?? 0) + 1;
  }
  console.log(JSON.stringify(buckets, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
