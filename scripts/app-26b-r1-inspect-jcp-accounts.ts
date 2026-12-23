/* eslint-disable no-console */
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const dir = 'C:/Users/joseo/Downloads';
const ENV_LINE = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
const OWNER_URL = ENV_LINE.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: OWNER_URL } } });
  const accounts = await prisma.account.findMany({
    where: { portfolioId: '00000000-0000-4000-8000-000000000002' },
    include: { institution: true },
  });
  console.log('Owner Portfolio Accounts:', accounts.map((a) => ({ id: a.id, name: a.name, cur: a.currency, inst: a.institution.name })));
  await prisma.$disconnect();

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(readFileSync(`${dir}/movimentacao-2026-10-29-11-47-54.xlsx`) as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0]!;
  console.log('\n=== JCP samples ===');
  let jcpCount = 0;
  let divCount = 0;
  let transCount = 0;
  for (let r = 2; r <= ws.rowCount; r++) {
    const v = (ws.getRow(r).values as unknown[]).slice(1);
    const mov = String(v[2] ?? '').trim();
    if (mov === 'Juros Sobre Capital Próprio' && jcpCount < 6) {
      console.log(`R${r}:`, JSON.stringify(v));
      jcpCount++;
    }
    if (mov === 'Dividendo' && divCount < 4) {
      console.log(`DIV R${r}:`, JSON.stringify(v));
      divCount++;
    }
    if (mov.includes('Transferido') && transCount < 8) {
      console.log(`TRANS R${r}:`, JSON.stringify(v));
      transCount++;
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
