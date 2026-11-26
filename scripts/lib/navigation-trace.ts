/**
 * APP-23D-R3B-R3-HOTFIX-05 — navigation trace classifier (pure).
 *
 * Two corrections over HV04-R1/HV05:
 *  1. key-based parsing (shared with the preview classifier), so HV04-R1 line
 *     enrichment cannot hide events;
 *  2. `FILTER_SELECTED` is an observable action, **not** a structural
 *     precondition: a mounted + loaded transfer detail proves the transfer
 *     domain more strongly than a segmented-control click.
 */

import { groupBySession, ParsedTraceLine, parseTraceLines } from './trace-parse';

export interface NavigationStage {
  id: string;
  label: string;
  events: string[];
}

export const NAVIGATION_STAGES: NavigationStage[] = [
  { id: 'session', label: 'Sessão da janela', events: ['CLIENT_WINDOW_SESSION_STARTED', 'CLIENT_TRACE_SESSION_STARTED'] },
  { id: 'bridge', label: 'Bridge do trace', events: ['CLIENT_TRACE_BRIDGE_PONG'] },
  { id: 'initial-route', label: 'Rota inicial', events: ['CLIENT_INITIAL_ROUTE_RESOLVED'] },
  { id: 'performance', label: 'Rentabilidade montada', events: ['PERFORMANCE_ROUTE_MOUNTED'] },
  { id: 'workbench', label: 'Workbench montado', events: ['EVIDENCE_WORKBENCH_ROUTE_MOUNTED'] },
  { id: 'filter', label: 'Transferências selecionado', events: ['EVIDENCE_WORKBENCH_FILTER_SELECTED'] },
  { id: 'detail-route', label: 'Detalhe montado', events: ['TRANSFER_EVIDENCE_ROUTE_MOUNTED'] },
  { id: 'detail-data', label: 'Detalhe carregado', events: ['TRANSFER_EVIDENCE_DETAIL_LOADED'] },
  { id: 'preview-view', label: 'Preview view montada', events: ['TRANSFER_COST_PREVIEW_VIEW_MOUNTED'] },
  { id: 'preview-ui', label: 'Preview UI renderizada', events: ['PREVIEW_UI_RENDERED'] },
];

export const NAVIGATION_VERDICTS = {
  ok: 'APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED',
  performance: 'APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED',
  workbench: 'APP_23D_R3B_R3_HV04_R1_WORKBENCH_NOT_OPENED',
  filter: 'APP_23D_R3B_R3_HV05_TRANSFER_FILTER_NOT_SELECTED',
  detail: 'APP_23D_R3B_R3_HV04_R1_TRANSFER_DETAIL_NOT_OPENED',
  mount: 'APP_23D_R3B_R3_HV04_R1_TRANSFER_ROUTE_MOUNT_FAILURE',
  data: 'APP_23D_R3B_R3_HV04_R1_TRANSFER_DETAIL_LOAD_FAILURE',
  preview: 'APP_23D_R3B_R3_HV04_R1_PREVIEW_VIEW_MOUNT_FAILURE',
  bridge: 'APP_23D_R3B_R3_HV04_R1_TRACE_BRIDGE_FAILURE',
  mismatch: 'APP_23D_R3B_R3_HV04_R1_FRONTEND_BUILD_MISMATCH',
  target: 'APP_23D_R3B_R3_HV05_UNEXPECTED_TARGET',
} as const;

export interface NavigationTraceClassification {
  verdict: string;
  exitCode: number;
  stages: Array<{ id: string; label: string; observed: boolean }>;
  lastObserved: string | null;
  firstMissing: string | null;
  sessionId: string | null;
  build: string | null;
  fingerprint: string | null;
  window: string | null;
  bridgeUnavailable: boolean;
  buildMismatch: boolean;
  detailBranch: string | null;
  targetTicker: string | null;
  filterSelected: boolean;
  sessions: string[];
}

function fieldOf(entry: ParsedTraceLine | null | undefined, key: string): string | null {
  const value = entry?.fields?.[key];
  return value && value !== '-' ? value : null;
}

/** Progress score used to pick the session that actually walked the flow. */
function sessionScore(entries: ParsedTraceLine[], seen: Set<string>): number {
  return NAVIGATION_STAGES.reduce((score, stage, index) => {
    const observed = stage.events.some((event) => seen.has(event));
    return observed ? score + (index + 1) : score;
  }, 0);
}

export function classifyNavigationTrace(lines: string[]): NavigationTraceClassification {
  const entries = parseTraceLines(lines);
  const sessions = groupBySession(entries);

  const evaluated = sessions.map((session) => {
    const seen = new Set(session.entries.map((entry) => entry.event));
    return { ...session, seen, score: sessionScore(session.entries, seen) };
  });

  // Furthest progress wins; ties go to the most recent session.
  const selected = evaluated.reduce<typeof evaluated[number] | null>((best, current) => {
    if (!best) return current;
    if (current.score > best.score) return current;
    if (current.score === best.score) return current;
    return best;
  }, null);

  const selectedEntries = selected?.entries ?? [];
  const seen = selected?.seen ?? new Set<string>();
  const has = (id: string): boolean => {
    const stage = NAVIGATION_STAGES.find((entry) => entry.id === id);
    return stage ? stage.events.some((event) => seen.has(event)) : false;
  };

  const stages = NAVIGATION_STAGES.map((stage) => ({
    id: stage.id,
    label: stage.label,
    observed: stage.events.some((event) => seen.has(event)),
  }));

  const bridgeUnavailable = seen.has('CLIENT_TRACE_BRIDGE_UNAVAILABLE');
  const buildMismatch = seen.has('CLIENT_BUILD_MISMATCH');
  const detailBranchEntry = [...selectedEntries]
    .reverse()
    .find((entry) => entry.event === 'TRANSFER_EVIDENCE_RENDER_BRANCH');
  const detailLoaded = [...selectedEntries].reverse().find((entry) => entry.event === 'TRANSFER_EVIDENCE_DETAIL_LOADED');
  const routeMounted = [...selectedEntries]
    .reverse()
    .find((entry) => entry.event === 'TRANSFER_EVIDENCE_ROUTE_MOUNTED');
  const targetTicker = fieldOf(detailLoaded, 'ticker') ?? fieldOf(routeMounted, 'ticker');

  const result = (code: number, verdict: string): NavigationTraceClassification => ({
    verdict,
    exitCode: code,
    stages,
    lastObserved: [...stages].reverse().find((stage) => stage.observed)?.label ?? null,
    firstMissing: stages.find((stage) => !stage.observed)?.label ?? null,
    sessionId: selected?.session ?? null,
    build: selectedEntries.find((entry) => entry.build)?.build ?? null,
    fingerprint: selectedEntries.find((entry) => entry.fingerprint)?.fingerprint ?? null,
    window: selectedEntries.find((entry) => entry.window)?.window ?? null,
    bridgeUnavailable,
    buildMismatch,
    detailBranch: detailBranchEntry?.raw ?? null,
    targetTicker,
    filterSelected: has('filter'),
    sessions: sessions.map((session) => session.session),
  });

  if (bridgeUnavailable) return result(8, NAVIGATION_VERDICTS.bridge);
  if (buildMismatch) return result(9, NAVIGATION_VERDICTS.mismatch);

  if (!has('performance')) return result(2, NAVIGATION_VERDICTS.performance);
  if (!has('workbench')) return result(2, NAVIGATION_VERDICTS.workbench);

  // From here the flow is inside the evidence domain. `FILTER_SELECTED` is
  // optional: a mounted detail route is stronger evidence of the same state.
  if (!has('detail-route') && !has('filter')) return result(3, NAVIGATION_VERDICTS.filter);
  if (!has('detail-route')) return result(4, NAVIGATION_VERDICTS.detail);

  if (!detailBranchEntry) return result(5, NAVIGATION_VERDICTS.mount);
  if (!has('detail-data')) return result(6, NAVIGATION_VERDICTS.data);

  if (targetTicker && targetTicker !== 'ITSA4') return result(12, NAVIGATION_VERDICTS.target);

  if (!has('preview-view') || !has('preview-ui')) return result(7, NAVIGATION_VERDICTS.preview);

  return result(0, NAVIGATION_VERDICTS.ok);
}
