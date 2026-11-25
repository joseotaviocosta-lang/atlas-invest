/* eslint-disable no-console */
/** APP-23D-R2-AUDIT-01 markdown subperiod table generator (READ-ONLY JSON -> report). */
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
  factor: string;
  cumulativePercent: string;
}

/** Truncate a decimal string to `dp` decimals without floating-point math. */
function trunc(s: string, dp: number): string {
  const neg = s.startsWith('-');
  const t = neg ? s.slice(1) : s;
  const [i, f = ''] = t.split('.');
  const frac = (f + '0'.repeat(dp)).slice(0, dp);
  return (neg ? '-' : '') + i + (dp > 0 ? '.' + frac : '');
}

const audit = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), 'inception-audit.json'), 'utf8'),
) as { independent: { subperiods: Sub[] } };
const subs = audit.independent.subperiods;

const lines: string[] = [];
lines.push('| # | Start | End | Start Value | End Value | External Flow | Return % | Factor | Cumulative % |');
lines.push('| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
subs.forEach((s, i) => {
  lines.push(
    `| ${i + 1} | ${s.start} | ${s.end} | ${trunc(s.beginValue, 4)} | ${trunc(s.endValue, 4)} | ${trunc(s.netFlow, 2)} | ${trunc(s.returnPercent, 4)} | ${trunc(s.factor, 6)} | ${trunc(s.cumulativePercent, 4)} |`,
  );
});
lines.push('');
lines.push(
  `> Values truncated for display (no floating-point financial math). Exact decimals are preserved by \`scripts/audit-inception-twr.ts\` and in \`%TEMP%\\inception-audit.json\`. All 85 rows have External Flow = 0 (no DEPOSIT/WITHDRAWAL).`,
);

const reportPath = path.join(
  process.cwd(),
  'APP_23D_R2_AUDIT01_INCEPTION_TWR_MATHEMATICAL_VALIDATION_REPORT.md',
);
const report = fs.readFileSync(reportPath, 'utf8');
if (!report.includes('<!--SUBPERIOD_TABLE-->')) {
  throw new Error('marker not found in report');
}
fs.writeFileSync(reportPath, report.replace('<!--SUBPERIOD_TABLE-->', lines.join('\n')), 'utf8');
console.log(`inserted ${subs.length} subperiod rows`);
