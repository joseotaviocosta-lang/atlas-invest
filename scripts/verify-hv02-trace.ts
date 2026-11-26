/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3-HV02 — preview trace classifier (read-only).
 *
 * Reads the client trace and the API log, then reports the last observed and
 * the first missing stage of the most recent preview attempt.
 *
 * Exit codes:
 *   0  full chain + authenticated server 200
 *   2  no PREVIEW_BUTTON_CLICKED            (CLIENT_CLICK_NOT_RECEIVED)
 *   3  click without PREVIEW_HANDLER_ENTERED (CLIENT_EVENT_HANDLER_FAILURE)
 *   4  handler without PREVIEW_GATE_PASSED   (CLIENT_PREVIEW_GATE_BLOCKED)
 *   5  gate without PREVIEW_MUTATION_STARTED (CLIENT_MUTATION_DISPATCH_FAILURE)
 *   6  mutation without PREVIEW_API_CALL_STARTED (CLIENT_API_WRAPPER_NOT_INVOKED)
 *   7  api call without PREVIEW_HTTP_REQUEST_DISPATCHED (…PRE_DISPATCH_FAILURE)
 *   8  dispatched but no server request (CLIENT_SERVER_TRANSPORT_GAP)
 *   9  server responded but no UI result (CLIENT_RESPONSE_HANDLING_FAILURE)
 *  10  chain completed with an observed error (diagnosis complete)
 *   1  unexpected error
 *
 * Never writes to the owner database and never calls the API.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const ATLAS_DIR = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'Atlas');
const TRACE_FILES = ['client-trace.log', 'client-trace.log.1'].map((f) => path.join(ATLAS_DIR, f));

const REQUIRED: Array<{ event: string; code: number; failure: string }> = [
  { event: 'PREVIEW_BUTTON_CLICKED', code: 2, failure: 'CLIENT_CLICK_NOT_RECEIVED' },
  { event: 'PREVIEW_HANDLER_ENTERED', code: 3, failure: 'CLIENT_EVENT_HANDLER_FAILURE' },
  { event: 'PREVIEW_GATE_PASSED', code: 4, failure: 'CLIENT_PREVIEW_GATE_BLOCKED' },
  { event: 'PREVIEW_MUTATION_STARTED', code: 5, failure: 'CLIENT_MUTATION_DISPATCH_FAILURE' },
  { event: 'PREVIEW_API_CALL_STARTED', code: 6, failure: 'CLIENT_API_WRAPPER_NOT_INVOKED' },
  { event: 'PREVIEW_HTTP_REQUEST_DISPATCHED', code: 7, failure: 'CLIENT_HTTP_TRANSPORT_PRE_DISPATCH_FAILURE' },
]

interface TraceLine {
  ts: string;
  event: string;
  traceId: string | null;
  raw: string;
}

function readLines(file: string): string[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function parseTraceLine(line: string): TraceLine | null {
  const match = /^(?:ts=(\S+)\s+)?event=([A-Z_]+)\s+trace=(\S+)/.exec(line);
  if (!match) return null;
  return {
    ts: match[1] ?? '',
    event: match[2]!,
    traceId: match[3] === '-' ? null : match[3]!,
    raw: line,
  };
}

function apiLogFiles(): string[] {
  if (!fs.existsSync(ATLAS_DIR)) return [];
  const entries = fs.readdirSync(ATLAS_DIR);
  const archived = entries
    .filter((name) => /^api\.log(\.\d+)?$/.test(name))
    .sort((a, b) => {
      const na = Number(a.split('.').pop());
      const nb = Number(b.split('.').pop());
      return (Number.isNaN(nb) ? 0 : nb) - (Number.isNaN(na) ? 0 : na);
    });
  return archived.map((name) => path.join(ATLAS_DIR, name));
}

function findServerPreview(): { status: string; timestamp: string; file: string } | null {
  for (const file of apiLogFiles()) {
    const lines = readLines(file);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i]!;
      if (!/transfer-evidence\/[^/]+\/preview/.test(line)) continue;
      if (!/"message":"POST /.test(line)) continue;
      const message = /"message":"([^"]+)"/.exec(line)?.[1] ?? line;
      const timestamp = /"timestamp":"([^"]+)"/.exec(line)?.[1] ?? '';
      const status = /(?:->\s*(\d{3})|\s(\d{3}) - )/.exec(message);
      return {
        status: status?.[1] ?? status?.[2] ?? 'unknown',
        timestamp,
        file: path.basename(file),
      };
    }
  }
  return null;
}

function main(): void {
  const json = process.argv.includes('--json');
  const lines = TRACE_FILES.flatMap(readLines);
  const parsed = lines.map(parseTraceLine).filter((entry): entry is TraceLine => entry !== null);

  const lastClick = [...parsed].reverse().find((entry) => entry.event === 'PREVIEW_BUTTON_CLICKED');
  const traceId = lastClick?.traceId ?? null;

  if (!traceId) {
    const result = {
      ok: false,
      verdict: 'APP_23D_R3B_R3_HV02_CLIENT_CLICK_NOT_RECEIVED',
      detail: 'No PREVIEW_BUTTON_CLICKED in client-trace.log — the preview button was never clicked in a recorded session.',
      observed: [],
      server: findServerPreview(),
      files: TRACE_FILES.filter((f) => fs.existsSync(f)).map((f) => path.basename(f)),
    };
    console.log(json ? JSON.stringify(result, null, 2) : `${result.verdict}\n${result.detail}`);
    process.exit(2);
  }

  const attempt = parsed.filter((entry) => entry.traceId === traceId);
  const seen = new Set(attempt.map((entry) => entry.event));
  const errorEntry = [...attempt]
    .reverse()
    .find((entry) => entry.event === 'PREVIEW_HTTP_ERROR' || entry.event === 'PREVIEW_MUTATION_ERROR');
  const server = findServerPreview();

  let verdict = 'APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED';
  let exitCode = 0;

  for (const step of REQUIRED) {
    if (!seen.has(step.event)) {
      verdict = `APP_23D_R3B_R3_HV02_${step.failure}`;
      exitCode = step.code;
      break;
    }
  }

  if (exitCode === 0) {
    if (!seen.has('PREVIEW_HTTP_RESPONSE_RECEIVED') && !errorEntry) {
      verdict = server
        ? 'APP_23D_R3B_R3_HV02_CLIENT_RESPONSE_HANDLING_FAILURE'
        : 'APP_23D_R3B_R3_HV02_CLIENT_SERVER_TRANSPORT_GAP';
      exitCode = server ? 9 : 8;
    } else if (errorEntry) {
      verdict = 'APP_23D_R3B_R3_HV02_PREVIEW_ERROR_OBSERVED';
      exitCode = 10;
    } else if (!server || server.status !== '200') {
      verdict = 'APP_23D_R3B_R3_HV02_CLIENT_SERVER_TRANSPORT_GAP';
      exitCode = 8;
    } else if (!seen.has('PREVIEW_MUTATION_SUCCESS')) {
      verdict = 'APP_23D_R3B_R3_HV02_CLIENT_RESPONSE_HANDLING_FAILURE';
      exitCode = 9;
    }
  }

  const result = {
    ok: exitCode === 0,
    verdict,
    traceId,
    observed: attempt.map((entry) => ({ ts: entry.ts, event: entry.event })),
    lastObserved: attempt.at(-1)?.event ?? null,
    firstMissing: REQUIRED.find((step) => !seen.has(step.event))?.event ?? null,
    error: errorEntry?.raw ?? null,
    server,
    files: TRACE_FILES.filter((f) => fs.existsSync(f)).map((f) => path.basename(f)),
  };

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Trace: ${traceId}`);
    console.log('');
    console.log('| # | Stage | Observed |');
    console.log('|---|---|---|');
    REQUIRED.forEach((step, index) => {
      console.log(`| ${index + 1} | ${step.event} | ${seen.has(step.event) ? 'YES' : 'NO'} |`);
    });
    console.log(`| + | PREVIEW_HTTP_RESPONSE_RECEIVED | ${seen.has('PREVIEW_HTTP_RESPONSE_RECEIVED') ? 'YES' : 'NO'} |`);
    console.log(`| + | PREVIEW_MUTATION_SUCCESS | ${seen.has('PREVIEW_MUTATION_SUCCESS') ? 'YES' : 'NO'} |`);
    console.log('');
    console.log(
      `Server: ${server ? `POST preview ${server.status} @ ${server.timestamp} (${server.file})` : 'no preview request found'}`,
    );
    if (errorEntry) console.log(`Error: ${errorEntry.raw}`);
    console.log('');
    console.log(verdict);
  }

  process.exit(exitCode);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
