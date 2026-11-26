/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3-HOTFIX-05 — preview trace classifier CLI (read-only).
 *
 * Reads every client-trace file (rotated + current) and, when the client chain
 * is absent, reconciles with the server log instead of asserting "never
 * clicked".
 *
 * Exit codes:
 *   0 validated · 2 click not received · 3..7 broken chain · 8 transport gap ·
 *   9 response handling · 10 error observed · 11 preview executed but trace
 *   incomplete · 1 unexpected error
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { classifyPreviewTrace, PREVIEW_STAGES, ServerPreviewEvidence } from './lib/preview-trace';

const ATLAS_DIR = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'Atlas');

function readLines(file: string): string[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Oldest first: rotated file, then current. Rotation must never hide events. */
function traceFiles(): string[] {
  return ['client-trace.log.1', 'client-trace.log']
    .map((name) => path.join(ATLAS_DIR, name))
    .filter((file) => fs.existsSync(file));
}

function apiLogFiles(): string[] {
  if (!fs.existsSync(ATLAS_DIR)) return [];
  return fs
    .readdirSync(ATLAS_DIR)
    .filter((name) => /^api\.log(\.\d+)?$/.test(name))
    .sort((a, b) => {
      const na = Number(a.split('.').pop());
      const nb = Number(b.split('.').pop());
      return (Number.isNaN(nb) ? 0 : nb) - (Number.isNaN(na) ? 0 : na);
    })
    .map((name) => path.join(ATLAS_DIR, name));
}

function findServerPreview(): ServerPreviewEvidence | null {
  for (const file of apiLogFiles()) {
    const lines = readLines(file);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i]!;
      if (/_RouterExplorer/.test(line)) continue;
      if (!/transfer-evidence\/[^/]+\/preview/.test(line)) continue;
      if (!/"message":"POST /.test(line)) continue;
      const message = /"message":"([^"]+)"/.exec(line)?.[1] ?? line;
      const timestamp = /"timestamp":"([^"]+)"/.exec(line)?.[1] ?? '';
      const status = /(?:->\s*(\d{3})|\s(\d{3}) - )/.exec(message);
      const gapId = /transfer-evidence\/([^/]+)\/preview/.exec(message)?.[1];
      return {
        timestamp,
        status: status?.[1] ?? status?.[2] ?? 'unknown',
        file: path.basename(file),
        gapId,
      };
    }
  }
  return null;
}

function main(): void {
  const json = process.argv.includes('--json');
  const files = traceFiles();
  const lines = files.flatMap(readLines);
  const server = findServerPreview();
  const result = classifyPreviewTrace(lines, { serverPreview: server });

  if (json) {
    console.log(JSON.stringify({ ...result, files: files.map((file) => path.basename(file)) }, null, 2));
  } else {
    console.log('| # | Stage | Observed |');
    console.log('|---|---|---|');
    PREVIEW_STAGES.forEach((stage, index) => {
      const observed = result.observed.includes(stage.event);
      console.log(`| ${index + 1} | ${stage.label} | ${observed ? 'YES' : 'NO'} |`);
    });
    console.log(
      `| + | Response recebida | ${result.observed.includes('PREVIEW_HTTP_RESPONSE_RECEIVED') ? 'YES' : 'NO'} |`,
    );
    console.log(`| + | Mutation success | ${result.observed.includes('PREVIEW_MUTATION_SUCCESS') ? 'YES' : 'NO'} |`);

    console.log('');
    console.log(`Arquivos:     ${files.map((file) => path.basename(file)).join(', ') || '—'}`);
    console.log(`Sessões:      ${result.sessions.join(', ') || '—'}`);
    console.log(`Sessão alvo:  ${result.sessionId ?? '—'}`);
    console.log(`Trace:        ${result.traceId ?? '—'}`);
    console.log(`Build:        ${result.build ?? '—'}  (fnv ${result.fingerprint ?? '—'})`);
    console.log(`Janela:       ${result.window ?? '—'}`);
    console.log(
      `Servidor:     ${
        server ? `POST preview ${server.status} @ ${server.timestamp} (${server.file})` : 'nenhum request de preview'
      }`,
    );
    console.log(`Último:       ${result.lastObserved ?? '—'}`);
    console.log(`Ausente:      ${result.firstMissing ?? '—'}`);
    if (result.errorLine) console.log(`Erro:         ${result.errorLine}`);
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
