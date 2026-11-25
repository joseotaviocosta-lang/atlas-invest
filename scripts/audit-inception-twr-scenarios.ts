/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 counterfactual scenarios (READ-ONLY, DIAGNOSTIC ONLY). */
import { PrismaClient } from '@prisma/client';
import { LocalDate, Quantity, Money, Currency } from '@atlas/domain';
import {
  TransactionRepository,
  AssetRepository,
  PrismaMarketQuoteRepository,
} from '@atlas/database';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const txRepo = new TransactionRepository(prisma);
const assetRepo = new AssetRepository(prisma);
const quoteRepo = new PrismaMarketQuoteRepository(prisma);

interface Pos {
  ticker: string | null;
  quantity: string;
  marketValue: string | null;
}
interface Val {
  date: string;
  value: string;
  status: string;
  positions: Pos[];
}

async function quoteAt(assetId: string, date: LocalDate): Promise<Quantity | null> {
  const exact = await quoteRepo.findByAssetDate(assetId as never, date);
  if (exact) return Quantity.from(exact.close);
  const fromJs = new Date(Date.UTC(date.year, date.month - 1, date.day) - 7 * 86400000);
  const fromDate = LocalDate.fromParts(
    fromJs.getUTCFullYear(),
    fromJs.getUTCMonth() + 1,
    fromJs.getUTCDate(),
  );
  const range = await quoteRepo.findRange(assetId as never, fromDate, date);
  const sorted = [...range].sort((a, b) => b.tradingDate.compare(a.tradingDate));
  const latest = sorted.find((q) => q.tradingDate.compare(date) <= 0);
  return latest ? Quantity.from(latest.close) : null;
}

function chain(
  vals: Val[],
  flows: Map<string, Quantity>,
  valueTransform?: (v: Val) => Quantity,
): { twr: string; factor: string; subs: Array<{ end: string; ret: string }> } {
  const avail = vals.filter((v) => v.status !== 'UNAVAILABLE');
  let factor = Quantity.from('1');
  const subs: Array<{ end: string; ret: string }> = [];
  for (let i = 1; i < avail.length; i++) {
    const a = avail[i - 1]!;
    const b = avail[i]!;
    const begin = valueTransform ? valueTransform(a) : Quantity.from(a.value);
    const end = valueTransform ? valueTransform(b) : Quantity.from(b.value);
    if (begin.isZero()) continue;
    const flow = flows.get(b.date) ?? Quantity.from('0');
    const r = end.subtract(begin).subtract(flow).divide(begin);
    factor = factor.multiply(r.add(Quantity.from('1')));
    subs.push({ end: b.date, ret: r.multiply(Quantity.from('100')).value });
  }
  return {
    twr: factor.subtract(Quantity.from('1')).multiply(Quantity.from('100')).value,
    factor: factor.value,
    subs,
  };
}

function correctedValue(v: Val): Quantity {
  let total = Quantity.from('0');
  for (const p of v.positions) {
    if (p.marketValue === null) continue;
    let mv = Quantity.from(p.marketValue);
    if (p.ticker === 'IRBR3') {
      const date = LocalDate.from(v.date);
      const secondSplit = LocalDate.from('2022-09-02');
      const divisor =
        date.compare(secondSplit) >= 0 ? Quantity.from('29.047619047619047619') : Quantity.from('25.055733113673805601');
      mv = mv.divide(divisor);
    } else if (p.ticker === 'SNAG11') {
      mv = mv.multiply(Quantity.from('10'));
    }
    total = total.add(mv);
  }
  return total;
}

function withoutAssets(tickers: string[]): (v: Val) => Quantity {
  return (v: Val) => {
    let total = Quantity.from('0');
    for (const p of v.positions) {
      if (p.marketValue === null) continue;
      if (p.ticker && tickers.includes(p.ticker)) continue;
      total = total.add(Quantity.from(p.marketValue));
    }
    return total;
  };
}

async function main(): Promise<void> {
  const audit = JSON.parse(
    fs.readFileSync(path.join(os.tmpdir(), 'inception-audit.json'), 'utf8'),
  ) as { independent: { valuations: Val[] } };
  const vals = audit.independent.valuations;
  const displayDates = vals.map((v) => v.date).sort();
  const firstDisplayAfter = (d: string): string | undefined => displayDates.find((x) => x >= d);

  const txs = await txRepo.findByPortfolioId(PORTFOLIO_ID);
  const flows = new Map<string, Quantity>();
  let buyTotal = Quantity.from('0');
  let sellTotal = Quantity.from('0');
  let transferInTotal = Quantity.from('0');

  for (const t of txs) {
    if (t.currency !== 'BRL') continue;
    const a = t as unknown as {
      type: string;
      tradeDate: LocalDate;
      assetId?: { value?: string } | string;
      quantity?: { value: string };
      unitPrice?: { amount: string };
      fees?: { amount: string } | null;
      taxes?: { amount: string } | null;
    };
    const assetId =
      typeof a.assetId === 'string' ? a.assetId : (a.assetId as { value?: string })?.value;
    const end = firstDisplayAfter(a.tradeDate.toString());
    if (!end) continue;
    const cur = flows.get(end) ?? Quantity.from('0');
    let delta = Quantity.from('0');
    if (a.type === 'BUY' && a.quantity && a.unitPrice) {
      const gross = Quantity.from(a.quantity.value).multiply(Quantity.from(a.unitPrice.amount));
      const fees = a.fees ? Quantity.from(a.fees.amount) : Quantity.from('0');
      delta = gross.add(fees);
      buyTotal = buyTotal.add(delta);
    } else if (a.type === 'SELL' && a.quantity && a.unitPrice) {
      const gross = Quantity.from(a.quantity.value).multiply(Quantity.from(a.unitPrice.amount));
      const fees = a.fees ? Quantity.from(a.fees.amount) : Quantity.from('0');
      const taxes = a.taxes ? Quantity.from(a.taxes.amount) : Quantity.from('0');
      delta = Quantity.from('0').subtract(gross.subtract(fees).subtract(taxes));
      sellTotal = sellTotal.add(gross.subtract(fees).subtract(taxes));
    } else if (a.type === 'TRANSFER_IN' && a.quantity && assetId) {
      const asset = await assetRepo.findById(assetId);
      if (!asset) continue;
      const q = await quoteAt(assetId, a.tradeDate);
      if (!q) continue;
      delta = Quantity.from(a.quantity.value).multiply(q);
      transferInTotal = transferInTotal.add(delta);
    } else {
      continue;
    }
    flows.set(end, cur.add(delta));
  }

  const base = chain(vals, new Map());
  const capitalNeutral = chain(vals, flows);
  const corrected = chain(vals, new Map(), correctedValue);
  const correctedNeutral = chain(vals, flows, correctedValue);
  const noIrbr3 = chain(vals, new Map(), withoutAssets(['IRBR3']));
  const noTransfers = chain(vals, new Map(), withoutAssets(['ITSA4', 'JHSF3', 'SAPR4']));

  console.log('=== DIAGNOSTIC SCENARIOS (COUNTERFACTUAL_DIAGNOSTIC_ONLY) ===');
  console.log('base production-like                        TWR =', base.twr, ' factor=', base.factor);
  console.log('capital-neutral (BUY SELL TRANSFER as flow) TWR =', capitalNeutral.twr, ' factor=', capitalNeutral.factor);
  console.log('price-basis corrected (IRBR3/SNAG11)        TWR =', corrected.twr, ' factor=', corrected.factor);
  console.log('corrected + capital-neutral                 TWR =', correctedNeutral.twr, ' factor=', correctedNeutral.factor);
  console.log('exclude IRBR3                               TWR =', noIrbr3.twr, ' factor=', noIrbr3.factor);
  console.log('exclude transfer-in assets                  TWR =', noTransfers.twr, ' factor=', noTransfers.factor);
  console.log('\nbuyTotal =', buyTotal.value);
  console.log('sellTotal =', sellTotal.value);
  console.log('transferInTotal (market value at transfer) =', transferInTotal.value);
  console.log('net capital deployed (buy - sell) =', buyTotal.subtract(sellTotal).value);

  console.log('\n--- capital-neutral subperiods with |ret| > 25% ---');
  for (const s of capitalNeutral.subs) {
    if (Math.abs(Number(s.ret)) > 25) console.log(s.end, s.ret);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
