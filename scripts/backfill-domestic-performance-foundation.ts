import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public',
    },
  },
});

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// 1. CDI BACKFILL (BCB SGS 12)
// ---------------------------------------------------------------------------
async function backfillCDI(): Promise<{ inserted: number; updated: number; skipped: number; errors: number }> {
  console.log('\n--- 1. BACKFILLING CDI FROM BCB SGS 12 ---');
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  try {
    const url = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=28/11/2019&dataFinal=24/11/2026';
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`BCB SGS 12 returned HTTP ${res.status}`);
    }
    const data: Array<{ data: string; valor: string }> = await res.json();
    console.log(`BCB SGS 12 fetched ${data.length} records.`);

    // Process in batches of 100
    for (const item of data) {
      // parse DD/MM/YYYY
      const parts = item.data.split('/');
      if (parts.length !== 3) continue;
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const year = parseInt(parts[2], 10);
      const refDate = new Date(Date.UTC(year, month - 1, day));

      const valStr = item.valor.trim();
      if (!/^-?\d+(\.\d+)?$/.test(valStr)) continue;
      const valDecimal = new Prisma.Decimal(valStr);

      try {
        const existing = await prisma.benchmarkObservationRecord.findUnique({
          where: {
            benchmarkId_referenceDate_source: {
              benchmarkId: 'CDI',
              referenceDate: refDate,
              source: 'BCB',
            },
          },
        });

        if (!existing) {
          await prisma.benchmarkObservationRecord.create({
            data: {
              benchmarkId: 'CDI',
              referenceDate: refDate,
              value: valDecimal,
              unit: 'DAILY_PERCENT',
              frequency: 'DAILY',
              source: 'BCB',
              providerSeriesId: '12',
              firstFetchedAt: new Date(),
              lastFetchedAt: new Date(),
              fetchCount: 1,
            },
          });
          inserted++;
        } else if (!existing.value.equals(valDecimal)) {
          await prisma.benchmarkObservationRecord.update({
            where: { id: existing.id },
            data: {
              value: valDecimal,
              lastFetchedAt: new Date(),
              fetchCount: { increment: 1 },
              revisedAt: new Date(),
            },
          });
          updated++;
        } else {
          skipped++;
        }
      } catch (e) {
        errors++;
      }
    }
  } catch (err) {
    console.error('Failed to backfill CDI:', err);
    errors++;
  }

  console.log(`CDI Backfill complete: inserted=${inserted}, updated=${updated}, skipped=${skipped}, errors=${errors}`);
  return { inserted, updated, skipped, errors };
}

// ---------------------------------------------------------------------------
// 2. IBOV BACKFILL (YAHOO FINANCE ^BVSP)
// ---------------------------------------------------------------------------
async function backfillIBOV(): Promise<{ inserted: number; updated: number; skipped: number; errors: number }> {
  console.log('\n--- 2. BACKFILLING IBOV FROM YAHOO FINANCE (^BVSP) ---');
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  try {
    const fromTs = Math.floor(Date.UTC(2019, 10, 28) / 1000);
    const toTs = Math.floor(Date.UTC(2026, 10, 24) / 1000);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?period1=${fromTs}&period2=${toTs}&interval=1d`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Atlas-Invest/0.4.0', Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Yahoo IBOV returned HTTP ${res.status}`);
    }
    const data: any = await res.json();
    const result = data.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp || [];
    const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close || [];
    console.log(`Yahoo IBOV fetched ${timestamps.length} timestamps.`);

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const close = closes[i];
      if (ts == null || close == null || isNaN(close) || close <= 0) continue;

      const d = new Date(ts * 1000);
      const refDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const valDecimal = new Prisma.Decimal(close.toFixed(4));

      try {
        const existing = await prisma.benchmarkObservationRecord.findUnique({
          where: {
            benchmarkId_referenceDate_source: {
              benchmarkId: 'IBOV',
              referenceDate: refDate,
              source: 'YAHOO',
            },
          },
        });

        if (!existing) {
          await prisma.benchmarkObservationRecord.create({
            data: {
              benchmarkId: 'IBOV',
              referenceDate: refDate,
              value: valDecimal,
              unit: 'INDEX_POINTS',
              frequency: 'DAILY',
              source: 'YAHOO',
              providerSeriesId: '^BVSP',
              firstFetchedAt: new Date(),
              lastFetchedAt: new Date(),
              fetchCount: 1,
            },
          });
          inserted++;
        } else if (!existing.value.equals(valDecimal)) {
          await prisma.benchmarkObservationRecord.update({
            where: { id: existing.id },
            data: {
              value: valDecimal,
              lastFetchedAt: new Date(),
              fetchCount: { increment: 1 },
              revisedAt: new Date(),
            },
          });
          updated++;
        } else {
          skipped++;
        }
      } catch (e) {
        errors++;
      }
    }
  } catch (err) {
    console.error('Failed to backfill IBOV:', err);
    errors++;
  }

  console.log(`IBOV Backfill complete: inserted=${inserted}, updated=${updated}, skipped=${skipped}, errors=${errors}`);
  return { inserted, updated, skipped, errors };
}

// ---------------------------------------------------------------------------
// 3. DOMESTIC ASSETS HISTORICAL QUOTES BACKFILL (YAHOO FINANCE)
// ---------------------------------------------------------------------------
interface AssetSummary {
  id: string;
  ticker: string;
  type: string;
  firstDate: string;
  lastDate: string;
}

async function backfillAssetQuotes(asset: AssetSummary): Promise<{
  ticker: string;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
}> {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;
  let fetched = 0;

  const symbol = `${asset.ticker}.SA`;
  const fromTs = Math.floor(Date.UTC(2019, 10, 28) / 1000);
  const toTs = Math.floor(Date.UTC(2026, 10, 24) / 1000);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${fromTs}&period2=${toTs}&interval=1d`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Atlas-Invest/0.4.0', Accept: 'application/json' },
    });
    if (!res.ok) {
      console.warn(`[${asset.ticker}] HTTP ${res.status}`);
      return { ticker: asset.ticker, fetched: 0, inserted: 0, updated: 0, skipped: 0, errors: 1 };
    }
    const data: any = await res.json();
    const result = data.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp || [];
    const quotes = result?.indicators?.quote?.[0];
    const adjCloses: (number | null)[] = result?.indicators?.adjclose?.[0]?.adjclose || [];

    const opens = quotes?.open || [];
    const highs = quotes?.high || [];
    const lows = quotes?.low || [];
    const closes = quotes?.close || [];
    const volumes = quotes?.volume || [];

    fetched = timestamps.length;

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const close = closes[i];
      if (ts == null || close == null || isNaN(close) || close <= 0) continue;

      const d = new Date(ts * 1000);
      const tradingDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

      const openVal = opens[i] != null && !isNaN(opens[i]) ? new Prisma.Decimal(opens[i].toFixed(4)) : null;
      const highVal = highs[i] != null && !isNaN(highs[i]) ? new Prisma.Decimal(highs[i].toFixed(4)) : null;
      const lowVal = lows[i] != null && !isNaN(lows[i]) ? new Prisma.Decimal(lows[i].toFixed(4)) : null;
      const closeVal = new Prisma.Decimal(close.toFixed(4));
      const adjCloseVal = adjCloses[i] != null && !isNaN(adjCloses[i]) ? new Prisma.Decimal(adjCloses[i].toFixed(4)) : null;
      const volVal = volumes[i] != null && !isNaN(volumes[i]) ? new Prisma.Decimal(volumes[i].toString()) : null;

      try {
        const existing = await prisma.marketQuoteRecord.findUnique({
          where: {
            assetId_tradingDate_provider: {
              assetId: asset.id,
              tradingDate,
              provider: 'YAHOO',
            },
          },
        });

        if (!existing) {
          await prisma.marketQuoteRecord.create({
            data: {
              assetId: asset.id,
              tradingDate,
              currency: 'BRL',
              open: openVal,
              high: highVal,
              low: lowVal,
              close: closeVal,
              adjustedClose: adjCloseVal,
              volume: volVal,
              provider: 'YAHOO',
              providerSymbol: symbol,
              firstFetchedAt: new Date(),
              lastFetchedAt: new Date(),
              fetchCount: 1,
            },
          });
          inserted++;
        } else if (!existing.close.equals(closeVal)) {
          await prisma.marketQuoteRecord.update({
            where: { id: existing.id },
            data: {
              open: openVal,
              high: highVal,
              low: lowVal,
              close: closeVal,
              adjustedClose: adjCloseVal,
              volume: volVal,
              lastFetchedAt: new Date(),
              fetchCount: { increment: 1 },
              revisedAt: new Date(),
            },
          });
          updated++;
        } else {
          skipped++;
        }
      } catch (e) {
        errors++;
      }
    }
  } catch (err) {
    console.error(`[${asset.ticker}] Error:`, err);
    errors++;
  }

  return { ticker: asset.ticker, fetched, inserted, updated, skipped, errors };
}

async function backfillAllDomesticQuotes(): Promise<void> {
  console.log('\n--- 3. BACKFILLING 37 DOMESTIC ASSETS FROM YAHOO FINANCE ---');
  const portfolioId = '00000000-0000-4000-8000-000000000002';
  const txs = await prisma.transaction.findMany({
    where: { portfolioId, asset: { currency: 'BRL' } },
    include: { asset: true },
    orderBy: { tradeDate: 'asc' },
  });

  const map = new Map<string, AssetSummary>();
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

  const assets = Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  console.log(`Found ${assets.length} domestic assets to backfill.`);

  const summary = [];
  let totalInserted = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  // Process in batches of 3
  const batchSize = 3;
  for (let i = 0; i < assets.length; i += batchSize) {
    const batch = assets.slice(i, i + batchSize);
    const results = await Promise.all(batch.map((a) => backfillAssetQuotes(a)));
    for (const r of results) {
      summary.push(r);
      totalInserted += r.inserted;
      totalUpdated += r.updated;
      totalSkipped += r.skipped;
      totalErrors += r.errors;
      console.log(`[${r.ticker}] Fetched: ${r.fetched}, Inserted: ${r.inserted}, Updated: ${r.updated}, Skipped: ${r.skipped}, Errors: ${r.errors}`);
    }
    await sleep(250); // rate-limit safety delay
  }

  console.log('\n--- DOMESTIC QUOTES BACKFILL SUMMARY ---');
  console.log(`Total Assets: ${assets.length}`);
  console.log(`Total Quotes Inserted: ${totalInserted}`);
  console.log(`Total Quotes Updated: ${totalUpdated}`);
  console.log(`Total Quotes Skipped (already up to date): ${totalSkipped}`);
  console.log(`Total Errors: ${totalErrors}`);
}

async function main() {
  console.log('Starting Domestic Performance Data Foundation Backfill...');
  const cdiRes = await backfillCDI();
  const ibovRes = await backfillIBOV();
  await backfillAllDomesticQuotes();
  console.log('\nAll backfill tasks completed successfully.');
}

main().catch(console.error).finally(() => prisma.$disconnect());
