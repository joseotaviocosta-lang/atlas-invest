/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3-HV04-R1 — navigation trace classifier CLI (read-only).
 *
 * Reads %LOCALAPPDATA%\Atlas\client-trace.log (+ .1) and reports how far the
 * frontend navigation actually reached.
 *
 * Usage: npx tsx scripts/verify-hv04-navigation-trace.ts [--json]
 * Exit codes: 0 validated · 2 workbench · 3 filter · 4 detail · 5 mount ·
 *             6 data · 7 preview view · 8 bridge · 9 build mismatch · 1 error
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { classifyNavigationTrace, NAVIGATION_STAGES } from './lib/navigation-trace';

const ATLAS_DIR = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'Atlas');
const FILES = ['client-trace.log.1', 'client-trace.log'].map((name) => path.join(ATLAS_DIR, name));

function readLines(file: string): string[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function main(): void {
  const json = process.argv.includes('--json');
  const lines = FILES.flatMap(readLines);
  const result = classifyNavigationTrace(lines);

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('| # | Stage | Observed |');
    console.log('|---|---|---|');
    NAVIGATION_STAGES.forEach((stage, index) => {
      const observed = result.stages.find((entry) => entry.id === stage.id)?.observed === true;
      console.log(`| ${index + 1} | ${stage.label} | ${observed ? 'YES' : 'NO'} |`);
    });
    console.log('');
    console.log(`Sessão:   ${result.sessionId ?? '—'}`);
    console.log(`Build:    ${result.build ?? '—'}  (fnv ${result.fingerprint ?? '—'})`);
    if (result.detailBranch) console.log(`Branch:   ${result.detailBranch}`);
    console.log(`Último:   ${result.lastObserved ?? '—'}`);
    console.log(`Ausente:  ${result.firstMissing ?? '—'}`);
    console.log('');
    console.log(result.verdict);
  }

  process.exit(result.exitCode);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
