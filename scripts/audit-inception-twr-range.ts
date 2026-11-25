/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 range printer (READ-ONLY, reads temp JSON). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface Pos {
  ticker: string | null;
  quantity: string;
  price: string | null;
  priceDate: string | null;
  priceStatus: string;
  marketValue: string | null;
  costBasisStatus: string;
}
interface Val {
  date: string;
  value: string;
  status: string;
  valuedPositions: number;
  totalPositions: number;
  positions: Pos[];
}

const from = process.argv[2] ?? '2020-06-01';
const to = process.argv[3] ?? '2020-12-31';
const audit = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), 'inception-audit.json'), 'utf8'),
) as { independent: { valuations: Val[] } };

for (const v of audit.independent.valuations) {
  if (v.date < from || v.date > to) continue;
  console.log(
    `\n=== ${v.date} value=${v.value} status=${v.status} valued=${v.valuedPositions}/${v.totalPositions} ===`,
  );
  for (const p of v.positions) {
    console.log(
      `  ${p.ticker ?? '?'} q=${p.quantity} px=${p.price ?? '—'} (${p.priceStatus} ${p.priceDate ?? ''}) mv=${p.marketValue ?? '—'} cost=${p.costBasisStatus}`,
    );
  }
}
