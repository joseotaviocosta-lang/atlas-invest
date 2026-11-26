import { invoke } from '@tauri-apps/api/core';
import { getRuntimeConfig } from '../config/runtime';

/**
 * APP-23D-R3B-R3-HV02 — client-side preview trace.
 *
 * Purpose: prove, from inside the Tauri WebView, exactly where a
 * "Pré-visualizar reconstrução" attempt stops — without touching the financial
 * gate and without logging anything sensitive.
 *
 * Guarantees:
 *  - one line per event, appended to `%LOCALAPPDATA%\Atlas\client-trace.log`
 *    through the `append_client_trace` Tauri command (rotated, bounded);
 *  - only whitelisted, non-sensitive fields reach the log;
 *  - keys matching token/authorization/cookie/password/fingerprint/secret are
 *    dropped defensively even if a caller passes them;
 *  - the last N entries stay in a ring buffer for the in-app diagnostics panel;
 *  - outside Tauri (browser harness / tests) the sink is a no-op + console.
 */

export type ClientTraceEvent =
  | 'CLIENT_TRACE_APP_READY'
  | 'PREVIEW_UI_RENDERED'
  | 'PREVIEW_BUTTON_CLICKED'
  | 'PREVIEW_HANDLER_ENTERED'
  | 'PREVIEW_GATE_PASSED'
  | 'PREVIEW_BLOCKED'
  | 'PREVIEW_MUTATION_STARTED'
  | 'PREVIEW_API_CALL_STARTED'
  | 'PREVIEW_HTTP_REQUEST_DISPATCHED'
  | 'PREVIEW_HTTP_RESPONSE_RECEIVED'
  | 'PREVIEW_HTTP_ERROR'
  | 'PREVIEW_MUTATION_SUCCESS'
  | 'PREVIEW_MUTATION_ERROR';

export const PREVIEW_TRACE_STAGES = [
  'PREVIEW_UI_RENDERED',
  'PREVIEW_BUTTON_CLICKED',
  'PREVIEW_HANDLER_ENTERED',
  'PREVIEW_GATE_PASSED',
  'PREVIEW_MUTATION_STARTED',
  'PREVIEW_API_CALL_STARTED',
  'PREVIEW_HTTP_REQUEST_DISPATCHED',
  'PREVIEW_HTTP_RESPONSE_RECEIVED',
  'PREVIEW_MUTATION_SUCCESS',
] as const;

export type PreviewTraceStage = (typeof PREVIEW_TRACE_STAGES)[number];

export interface ClientTraceEntry {
  seq: number;
  timestamp: string;
  event: ClientTraceEvent;
  traceId: string | null;
  fields: Record<string, string | number | boolean>;
  line: string;
}

/** Whitelisted context keys (§8). Anything else is dropped. */
const ALLOWED_FIELDS = new Set([
  'ticker',
  'gap',
  'portfolio',
  'route',
  'status',
  'durationMs',
  'category',
  'reason',
  'authenticated',
  'method',
  'stage',
  'action',
  'buildId',
  'routeHash',
]);

/** Defensive denylist even for allow-listed callers (§8, §17). */
const FORBIDDEN_KEY = /(token|authorization|cookie|password|secret|fingerprint|cpf|email)/i;

const MAX_BUFFER = 200;
const MAX_FIELD_LENGTH = 120;

let sink: ((line: string) => void) | null = null;
let sequence = 0;
let traceCounter = 0;
let buffer: ClientTraceEntry[] = [];
const listeners = new Set<() => void>();

/** Tests and non-Tauri harnesses inject their own sink. */
export function setClientTraceSink(next: ((line: string) => void) | null): void {
  sink = next;
}

function defaultSink(line: string): void {
  const runtime = getRuntimeConfig();
  if (!runtime.isTauri) {
    if (typeof console !== 'undefined' && typeof console.debug === 'function') {
      console.debug(`[client-trace] ${line}`);
    }
    return;
  }
  void invoke('append_client_trace', { line }).catch(() => {
    // Observability must never break the user flow.
  });
}

function sanitizeValue(value: unknown): string | number | boolean | null {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return value.replace(/[\r\n]+/g, ' ').slice(0, MAX_FIELD_LENGTH);
  }
  return null;
}

export function newPreviewTraceId(): string {
  traceCounter += 1;
  return `pv-${Date.now().toString(36)}-${traceCounter.toString(36)}`;
}

export function traceClientEvent(
  event: ClientTraceEvent,
  options: {
    traceId?: string | null;
    fields?: Record<string, unknown>;
  } = {},
): ClientTraceEntry {
  const fields: Record<string, string | number | boolean> = {};
  for (const [key, raw] of Object.entries(options.fields ?? {})) {
    if (!ALLOWED_FIELDS.has(key)) continue;
    if (FORBIDDEN_KEY.test(key)) continue;
    const value = sanitizeValue(raw);
    if (value === null) continue;
    fields[key] = value;
  }

  const traceId = options.traceId ? String(options.traceId).slice(0, 40) : null;
  const timestamp = new Date().toISOString();
  const pairs = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ');
  const line = [
    `ts=${timestamp}`,
    `event=${event}`,
    `trace=${traceId ?? '-'}`,
    pairs,
  ]
    .filter((part) => part.length > 0)
    .join(' ');

  sequence += 1;
  const entry: ClientTraceEntry = {
    seq: sequence,
    timestamp,
    event,
    traceId,
    fields,
    line,
  };

  buffer = [...buffer, entry].slice(-MAX_BUFFER);

  try {
    (sink ?? defaultSink)(line);
  } catch {
    // never propagate observability failures
  }
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore listener failures
    }
  }
  return entry;
}

export function beginPreviewAttempt(handler: (traceId: string) => void): string {
  const traceId = newPreviewTraceId();
  traceClientEvent('PREVIEW_BUTTON_CLICKED', { traceId });
  handler(traceId);
  return traceId;
}

export function subscribeClientTrace(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getClientTraceEntries(): ClientTraceEntry[] {
  return buffer;
}

export function getLatestPreviewTraceId(): string | null {
  for (let i = buffer.length - 1; i >= 0; i -= 1) {
    const entry = buffer[i];
    if (entry && entry.event === 'PREVIEW_BUTTON_CLICKED') return entry.traceId;
  }
  return null;
}

export function resetClientTraceForTests(): void {
  buffer = [];
  sequence = 0;
  traceCounter = 0;
  listeners.clear();
  sink = null;
}

export type PreviewErrorCategory =
  | 'auth'
  | 'http_status'
  | 'connection_refused'
  | 'timeout'
  | 'parse'
  | 'tauri_transport'
  | 'unknown';

export function classifyPreviewError(error: unknown): PreviewErrorCategory {
  const shape = (error ?? {}) as {
    statusCode?: unknown;
    code?: unknown;
    isOffline?: unknown;
    message?: unknown;
    name?: unknown;
  };
  const status = typeof shape.statusCode === 'number' ? shape.statusCode : null;
  const message = typeof shape.message === 'string' ? shape.message.toLowerCase() : '';
  const name = typeof shape.name === 'string' ? shape.name : '';

  if (shape.isOffline === true || status === 0) return 'connection_refused';
  if (status === 401 || status === 403) return 'auth';
  if (status !== null && status >= 400) return 'http_status';
  if (name === 'SyntaxError' || /json/.test(message)) return 'parse';
  if (/timeout|timed out|etimedout/.test(message)) return 'timeout';
  if (/failed to fetch|networkerror|network request failed|err_connection/.test(message)) {
    return 'connection_refused';
  }
  if (/tauri|invoke|ipc/.test(message)) return 'tauri_transport';
  return 'unknown';
}

/** Short, non-reversible context prefixes (§8 allows prefixes, never hashes of PII). */
export function shortId(value: string | null | undefined): string {
  if (!value) return '-';
  const trimmed = value.trim();
  return trimmed.length > 12 ? `${trimmed.slice(0, 12)}…` : trimmed;
}
