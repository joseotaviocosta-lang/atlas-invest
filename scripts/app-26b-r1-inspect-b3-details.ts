/* eslint-disable no-console */
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const dir = 'C:/Users/joseo/Downloads';
const ENV_LINE = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
const OWNER_URL = ENV_LINE.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: OWNER_URL } } });
  const dbAssets = await prisma.asset.findMany();
  const dbTickers = new Set(dbAssets.map((a) => a.ticker.toUpperCase()));
  await prisma.$disconnect();

  // 1. Dump ALL rows of eventos-2026-10-29-11-45-31.xlsx
  console.log('=== ALL ROWS: eventos-2026-10-29-11-45-31.xlsx ===');
  const wbEv = new ExcelJS.Workbook();
  await wbEv.xlsx.load(readFileSync(`${dir}/eventos-2026-10-29-11-45-31.xlsx`) as unknown as ExcelJS.Buffer);
  const wsEv = wbEv.worksheets[0]!;
  for (let r = 1; r <= wsEv.rowCount; r++) {
    const vals = (wsEv.getRow(r).values as unknown[]).slice(1);
    console.log(`R${r}: ${JSON.stringify(vals)}`);
  }

  // 2. Summarize ALL movement types & income rows in movimentacao-2026-10-29-11-47-54.xlsx
  console.log('\n=== SUMMARY: movimentacao-2026-10-29-11-47-54.xlsx ===');
  const wbMov = new ExcelJS.Workbook();
  await wbMov.xlsx.load(readFileSync(`${dir}/movimentacao-2026-10-29-11-47-54.xlsx`) as unknown as ExcelJS.Buffer);
  const wsMov = wbMov.worksheets[0]!;
  const byType: Record<string, number> = {};
  const incomeDates: string[] = [];
  const incomeTickers = new Set<string>();
  const unresolvedTickers = new Set<string>();
  const incomeSamples: unknown[] = [];

  for (let r = 2; r <= wsMov.rowCount; r++) {
    const vals = (wsMov.getRow(r).values as unknown[]).slice(1);
    const dirVal = String(vals[0] ?? '').trim();
    const dateVal = String(vals[1] ?? '').trim();
    const movType = String(vals[2] ?? '').trim();
    const prod = String(vals[3] ?? '').trim();
    const inst = String(vals[4] ?? '').trim();
    const qty = vals[5];
    const unit = vals[6];
    const total = vals[7];
    if (!movType) continue;
    byType[movType] = (byType[movType] ?? 0) + 1;
    const up = movType.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (
      up === 'DIVIDENDO' ||
      up === 'JUROS SOBRE CAPITAL PROPRIO' ||
      up === 'RENDIMENTO' ||
      up.includes('DIVIDENDO') ||
      up.includes('JUROS SOBRE CAPITAL') ||
      up.includes('RENDIMENTO')
    ) {
      const m = dateVal.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : dateVal;
      incomeDates.push(iso);
      const ticker = (prod.split(' ')[0] ?? '').split('-')[0]!.trim().toUpperCase();
      incomeTickers.add(ticker);
      if (!dbTickers.has(ticker)) unresolvedTickers.add(ticker);
      if (incomeSamples.length < 8) {
        incomeSamples.push({ r, dirVal, iso, movType, ticker, inst, qty, unit, total });
      }
    }
  }
  incomeDates.sort();
  console.log('Movement types:', byType);
  console.log('Income rows count:', incomeDates.length);
  console.log('Date span:', incomeDates[0], 'to', incomeDates[incomeDates.length - 1]);
  console.log('Unique tickers:', incomeTickers.size, 'Unresolved vs Owner DB:', [...unresolvedTickers]);
  console.log('Samples:', JSON.stringify(incomeSamples, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
