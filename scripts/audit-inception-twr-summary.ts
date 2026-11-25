/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 aggregate summary (READ-ONLY, reads temp JSON). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface Sub {
  start: string;
  end: string;
  beginValue: string;
  endValue: string;
  netFlow: string;
  returnPercent: string;
  cumulativePercent: string;
}
interface Val {
  date: string;
  value: string;
  status: string;
  valuedPositions: number;
  totalPositions: number;
}
const audit = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), 'inception-audit.json'), 'utf8'),
) as { independent: { twrPercent: string; factor: string; subperiods: Sub[]; valuations: Val[] } };

const { subperiods: subs, valuations: vals } = audit.independent;

let minBegin = subs[0]!;
for (const s of subs) if (Number(s.beginValue) < Number(minBegin.beginValue)) minBegin = s;
let maxEnd = subs[0]!;
for (const s of subs) if (Number(s.endValue) > Number(maxEnd.endValue)) maxEnd = s;

const counts = { COMPLETE: 0, PARTIAL: 0, UNAVAILABLE: 0 };
for (const v of vals) counts[v.status as keyof typeof counts]++;
const partialMonths = vals.filter((v) => v.valuedPositions < v.totalPositions);

const over = (t: number): number =>
  subs.filter((s) => Math.abs(Number(s.returnPercent)) > t).length;

console.log('independent twr =', audit.independent.twrPercent);
console.log('factor =', audit.independent.factor);
console.log('subperiods =', subs.length);
console.log('valuations =', vals.length);
console.log('status counts =', JSON.stringify(counts));
console.log('months with missing quotes =', partialMonths.length);
console.log(
  'min beginning value =',
  minBegin.beginValue,
  'at subperiod',
  minBegin.start,
  '->',
  minBegin.end,
);
console.log('max ending value =', maxEnd.endValue, 'at', maxEnd.end);
console.log('|ret|>25% =', over(25), ' >50% =', over(50), ' >100% =', over(100));
console.log('\n--- all |ret| > 25% ---');
for (const s of subs) {
  if (Math.abs(Number(s.returnPercent)) > 25) {
    console.log(
      `${s.start} -> ${s.end} begin=${s.beginValue} end=${s.endValue} ret=${s.returnPercent} cum=${s.cumulativePercent}`,
    );
  }
}
console.log('\n--- top 10 positive ---');
const pos = [...subs].sort((a, b) => Number(b.returnPercent) - Number(a.returnPercent)).slice(0, 10);
for (const s of pos) console.log(`${s.start} -> ${s.end} ret=${s.returnPercent} cum=${s.cumulativePercent}`);
console.log('\n--- top 10 negative ---');
const neg = [...subs].sort((a, b) => Number(a.returnPercent) - Number(b.returnPercent)).slice(0, 10);
for (const s of neg) console.log(`${s.start} -> ${s.end} ret=${s.returnPercent} cum=${s.cumulativePercent}`);
