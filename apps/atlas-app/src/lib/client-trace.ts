import { invoke } from '@tauri-apps/api/core';
import { getRuntimeConfig } from '../config/runtime';
import { frontendIdentity, shortIdentity } from './frontend-identity';

/**
 * APP-23D-R3B-R3-HV02/HV04-R1 — client-side trace.
 *
 * HV02 added the preview chain. HV04-R1 adds window/session identity, build
 * identity on every line, a bridge health probe, and a bounded startup queue so
 * the initial route is never lost while the Tauri bridge initialises.
 *
 * Guarantees:
 *  - one line per event, appended to `%LOCALAPPDATA%\Atlas\client-trace.log`
 *    through `append_client_trace` (rotated, bounded);
 *  - every line carries session + frontend build + window + route context;
 *  - only whitelisted, non-sensitive fields reach the log;
 *  - keys matching token/authorization/cookie/password/fingerprint/secret are
 *    dropped, and the build fingerprint is only ever emitted in short form;
 *  - bridge failures never break the user flow and never lose more than the
 *    bounded startup queue.
 */

export type ClientTraceEvent =
  | 'CLIENT_TRACE_SESSION_STARTED'
  | 'CLIENT_WINDOW_SESSION_STARTED'
  | 'CLIENT_TRACE_APP_READY'
  | 'CLIENT_TRACE_BRIDGE_PING'
  | 'CLIENT_TRACE_BRIDGE_PONG'
  | 'CLIENT_TRACE_BRIDGE_UNAVAILABLE'
  | 'CLIENT_BUILD_MISMATCH'
  | 'CLIENT_INITIAL_ROUTE_RESOLVED'
  | 'CLIENT_ROUTE_CHANGED'
  | 'PERFORMANCE_ROUTE_MOUNTED'
  | 'PERFORMANCE_ROUTE_UNMOUNTED'
  | 'EVIDENCE_WORKBENCH_ROUTE_MOUNTED'
  | 'EVIDENCE_WORKBENCH_ROUTE_UNMOUNTED'
  | 'EVIDENCE_WORKBENCH_FILTER_SELECTED'
  | 'TRANSFER_EVIDENCE_ROUTE_MOUNTED'
  | 'TRANSFER_EVIDENCE_ROUTE_UNMOUNTED'
  | 'TRANSFER_EVIDENCE_RENDER_BRANCH'
  | 'TRANSFER_EVIDENCE_DETAIL_LOADED'
  | 'TRANSFER_COST_PREVIEW_VIEW_MOUNTED'
  | 'TRANSFER_COST_PREVIEW_VIEW_UNMOUNTED'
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

/** Whitelisted context keys (§8 / §30). Anything else is dropped. */
const ALLOWED_FIELDS = new Set([
  'ticker',
  'gap',
  'portfolio',
  'route',
  'from',
  'to',
  'status',
  'durationMs',
  'category',
  'reason',
  'branch',
  'authenticated',
  'method',
  'stage',
  'action',
  'buildId',
  'routeHash',
  'routePattern',
]);

/** Defensive denylist even for allow-listed callers. */
const FORBIDDEN_KEY = /(token|authorization|cookie|password|secret|fingerprint|cpf|email)/i;

const MAX_BUFFER = 200;
const MAX_PENDING = 50;
const MAX_FIELD_LENGTH = 120;

export const CLIENT_WINDOW_LABEL = 'main';

export function newClientSessionId(): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return `cs-${cryptoObj.randomUUID()}`;
  return `cs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** One id per window/process; never persisted, never reused across restarts. */
export const CLIENT_SESSION_ID = newClientSessionId();

export type TraceBridgeState = 'unknown' | 'active' | 'unavailable';

let sink: ((line: string) => void) | null = null;
let bridgeState: TraceBridgeState = 'unknown';
let bridgeReady = false;
let pendingLines: string[] = [];
let sequence = 0;
let traceCounter = 0;
let buffer: ClientTraceEntry[] = [];
const listeners = new Set<() => void>();

export function setClientTraceSink(next: ((line: string) => void) | null): void {
  sink = next;
  if (next) {
    bridgeReady = true;
    bridgeState = 'active';
  }
}

export function getTraceBridgeState(): TraceBridgeState {
  return bridgeState;
}

export function getClientSessionId(): string {
  return CLIENT_SESSION_ID;
}

export function currentRoute(): string {
  if (typeof window === 'undefined') return '-';
  const { pathname, search, hash } = window.location;
  // HashRouter keeps the app route inside the hash.
  return hash && hash.length > 1 ? `#${hash.replace(/^#/, '')}` : `${pathname}${search}` || '/';
}

function dispatch(line: string): void {
  if (sink) {
    sink(line);
    return;
  }
  const runtime = getRuntimeConfig();
  if (!runtime.isTauri) {
    if (typeof console !== 'undefined' && typeof console.debug === 'function') {
      console.debug(`[client-trace] ${line}`);
    }
    return;
  }
  void invoke('append_client_trace', { line }).catch(() => {
    bridgeState = 'unavailable';
  });
}

function writeLine(line: string): void {
  if (sink || bridgeReady || !getRuntimeConfig().isTauri) {
    dispatch(line);
    return;
  }
  pendingLines.push(line);
  if (pendingLines.length > MAX_PENDING) pendingLines.shift();
}

function flushPending(): void {
  const queued = pendingLines;
  pendingLines = [];
  for (const line of queued) dispatch(line);
}

/**
 * Verifies the bridge end-to-end (write → persisted) and flushes anything
 * queued before it was ready. Called once per window.
 */
export async function initialiseTraceBridge(): Promise<TraceBridgeState> {
  if (sink || !getRuntimeConfig().isTauri) {
    bridgeReady = true;
    bridgeState = sink ? 'active' : 'unknown';
    return bridgeState;
  }
  const pingLine = `ts=${new Date().toISOString()} event=CLIENT_TRACE_BRIDGE_PING session=${CLIENT_SESSION_ID} build=${shortIdentity(frontendIdentity.buildId)}`;
  try {
    await invoke('append_client_trace', { line: pingLine });
    bridgeReady = true;
    bridgeState = 'active';
    flushPending();
    dispatch(
      `ts=${new Date().toISOString()} event=CLIENT_TRACE_BRIDGE_PONG session=${CLIENT_SESSION_ID} build=${shortIdentity(frontendIdentity.buildId)}`,
    );
  } catch {
    bridgeState = 'unavailable';
    if (typeof console !== 'undefined') {
      console.warn('[client-trace] bridge unavailable — events will stay in memory only');
    }
  }
  return bridgeState;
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
    `session=${CLIENT_SESSION_ID}`,
    `build=${shortIdentity(frontendIdentity.buildId)}`,
    `fnv=${shortIdentity(frontendIdentity.fingerprint)}`,
    `win=${CLIENT_WINDOW_LABEL}`,
    `route=${currentRoute()}`,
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
    writeLine(line);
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
  pendingLines = [];
  sequence = 0;
  traceCounter = 0;
  listeners.clear();
  sink = null;
  bridgeState = 'unknown';
  bridgeReady = false;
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

/** Short, non-reversible identifier prefix (§30). */
export function shortId(value: string | null | undefined, keep = 12): string {
  if (!value) return '-';
  const trimmed = value.trim();
  return trimmed.length > keep ? `${trimmed.slice(0, keep)}…` : trimmed;
}
