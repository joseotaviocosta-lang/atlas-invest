/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 detail queries (READ-ONLY). */
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

async function main(): Promise<void> {
  const audit = JSON.parse(
    fs.readFileSync(path.join(os.tmpdir(), 'inception-audit.json'), 'utf8'),
  ) as {
    independent: {
      subperiods: Array<{
        start: string;
        end: string;
        beginValue: string;
        endValue: string;
        returnPercent: string;
        cumulativePercent: string;
      }>;
      valuations: Array<{
        date: string;
        value: string;
        status: string;
        positions: Array<{
          ticker: string | null;
          quantity: string;
          costBasisStatus: string;
          marketValue: string | null;
          priceStatus: string;
          price: string | null;
        }>;
      }>;
    };
  };

  const subs = audit.independent.subperiods;
  const show = (from: string, to: string): void => {
    console.log(`--- subperiods touching ${from}..${to} ---`);
    for (const s of subs) {
      if (s.end >= from && s.start <= to) {
        console.log(
          JSON.stringify({
            start: s.start,
            end: s.end,
            begin: s.beginValue,
            endV: s.endValue,
            ret: s.returnPercent,
            cum: s.cumulativePercent,
          }),
        );
      }
    }
  };
  show('2020-08-01', '2020-10-31');
  show('2025-11-01', '2026-01-31');

  console.log('--- final positions (last valuation) ---');
  const vals = audit.independent.valuations;
  const last = vals[vals.length - 1]!;
  for (const p of last.positions) {
    if (p.marketValue === null || p.costBasisStatus === 'INCOMPLETE') {
      console.log('ATTN', JSON.stringify(p));
    }
  }
  console.log('end positions total =', last.positions.length, ' date =', last.date, ' value =', last.value);

  const assets = await prisma.asset.findMany({
    select: { id: true, ticker: true, exchange: true, type: true, currency: true },
  });
  const assetById = new Map(assets.map((a) => [a.id, a]));

  const fmt = (t: {
    tradeDate: Date;
    type: string;
    assetId: string | null;
    quantity: unknown;
    unitPrice: unknown;
    amount: unknown;
    fees: unknown;
    taxes: unknown;
    transferGroupId: string | null;
    currency: string;
  }): string =>
    JSON.stringify({
      date: t.tradeDate.toISOString().slice(0, 10),
      type: t.type,
      ticker: t.assetId ? (assetById.get(t.assetId)?.ticker ?? null) : null,
      quantity: t.quantity ? String(t.quantity) : null,
      unitPrice: t.unitPrice ? String(t.unitPrice) : null,
      amount: t.amount ? String(t.amount) : null,
      fees: t.fees ? String(t.fees) : null,
      taxes: t.taxes ? String(t.taxes) : null,
      transferGroupId: t.transferGroupId,
      currency: t.currency,
    });

  const window = async (from: string, to: string, label: string): Promise<void> => {
    const rows = await prisma.transaction.findMany({
      where: {
        portfolioId: PORTFOLIO_ID,
        tradeDate: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) },
      },
      orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    console.log(`--- transactions ${label} (${from}..${to}) count=${rows.length} ---`);
    for (const t of rows) console.log(fmt(t));
  };
  await window('2020-08-01', '2020-10-31', 'Sep-2020 jump');
  await window('2025-11-01', '2026-01-31', 'late jump / transfer-in');

  const minMax = await prisma.transaction.aggregate({
    where: { portfolioId: PORTFOLIO_ID },
    _min: { tradeDate: true },
    _max: { tradeDate: true },
    _count: true,
  });
  console.log('--- ledger date range ---');
  console.log(
    JSON.stringify({
      min: minMax._min.tradeDate?.toISOString().slice(0, 10),
      max: minMax._max.tradeDate?.toISOString().slice(0, 10),
      count: minMax._count,
    }),
  );
  const before = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, tradeDate: { lt: new Date('2019-11-28T00:00:00Z') } },
  });
  console.log('transactions before 2019-11-28 =', before);

  const legacyTickers = ['ITSA4', 'JHSF3', 'SAPR4'];
  console.log('--- legacy tickers ---');
  for (const tk of legacyTickers) {
    const asset = assets.find((a) => a.ticker === tk);
    if (!asset) {
      console.log(tk, 'asset NOT FOUND');
      continue;
    }
    const txs = await prisma.transaction.findMany({
      where: { portfolioId: PORTFOLIO_ID, assetId: asset.id },
      orderBy: { tradeDate: 'asc' },
    });
    const evidence = await prisma.costBasisEvidenceRecord.findMany({ where: { assetId: asset.id } });
    console.log(
      tk,
      JSON.stringify({
        assetId: asset.id,
        txCount: txs.length,
        txs: txs.map(fmt),
        evidenceCount: evidence.length,
      }),
    );
  }

  console.log('--- SELL summary ---');
  const sells = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL', type: 'SELL' },
    orderBy: { tradeDate: 'asc' },
  });
  for (const t of sells) console.log(fmt(t));

  console.log('--- TRANSFER_IN rows with asset metadata ---');
  const transfers = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL', type: 'TRANSFER_IN' },
    orderBy: { tradeDate: 'asc' },
  });
  for (const t of transfers) {
    const a = t.assetId ? assetById.get(t.assetId) : null;
    console.log(
      JSON.stringify({
        date: t.tradeDate.toISOString().slice(0, 10),
        ticker: a?.ticker ?? null,
        type: a?.type ?? null,
        quantity: t.quantity ? String(t.quantity) : null,
        unitPrice: t.unitPrice ? String(t.unitPrice) : null,
        amount: t.amount ? String(t.amount) : null,
      }),
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
