/* eslint-disable no-console */
import ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const dir = 'C:/Users/joseo/Downloads';
const files = [
  'eventos-2026-10-29-11-45-31.xlsx',
  'movimentacao-2026-10-29-11-45-10.xlsx',
  'movimentacao-2026-10-29-11-47-54.xlsx',
  'relatorio-consolidado-anual-2020.xlsx',
  'relatorio-consolidado-anual-2021.xlsx',
  'relatorio-consolidado-anual-2022.xlsx',
  'relatorio-consolidado-anual-2023.xlsx',
  'relatorio-consolidado-anual-2024.xlsx',
  'relatorio-consolidado-anual-2025.xlsx',
];

async function main() {
  for (const f of files) {
    const buf = readFileSync(`${dir}/${f}`);
    const sha = createHash('sha256').update(buf).digest('hex');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    console.log(`\n=== ${f} (bytes=${buf.length}, sha256=${sha.slice(0, 16)}...) ===`);
    for (const ws of wb.worksheets) {
      const r1 = (ws.getRow(1).values as unknown[]).slice(1);
      const lower = ws.name.toLowerCase();
      if (lower.includes('provento') || f.startsWith('eventos') || f.startsWith('movimentacao')) {
        console.log(`  Sheet: "${ws.name}" | rows=${ws.rowCount} | headers=${JSON.stringify(r1)}`);
        for (let r = 2; r <= Math.min(5, ws.rowCount); r++) {
          const vals = (ws.getRow(r).values as unknown[]).slice(1);
          console.log(`    R${r}: ${JSON.stringify(vals)}`);
        }
      }
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
