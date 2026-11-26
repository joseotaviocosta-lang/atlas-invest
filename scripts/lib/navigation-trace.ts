/**
 * APP-23D-R3B-R3-HV04-R1 — navigation trace classifier (pure).
 *
 * Answers: how far did the user get *inside the frontend* before clicking
 * preview? Uses only the sanitised client trace, never the server log.
 */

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

const VERDICTS = {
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
  bridgeUnavailable: boolean;
  buildMismatch: boolean;
  detailBranch: string | null;
}

function field(line: string, key: string): string | null {
  const match = new RegExp(`(?:^|\\s)${key}=(\\S+)`).exec(line);
  return match?.[1] ?? null;
}

/**
 * Exit codes (§56):
 *  0 reached PREVIEW_UI_RENDERED
 *  2 workbench never opened
 *  3 transfer filter not selected
 *  4 transfer detail route not opened
 *  5 detail route mounted but no render branch observed
 *  6 detail data never loaded
 *  7 preview view not mounted / not rendered
 *  8 trace bridge unavailable
 *  9 frontend build mismatch
 */
export function classifyNavigationTrace(lines: string[]): NavigationTraceClassification {
  const parsed = lines
    .map((line) => ({ line, event: field(line, 'event') }))
    .filter((entry): entry is { line: string; event: string } => Boolean(entry.event));

  const seen = new Set(parsed.map((entry) => entry.event));
  const stages = NAVIGATION_STAGES.map((stage) => ({
    id: stage.id,
    label: stage.label,
    observed: stage.events.some((event) => seen.has(event)),
  }));

  const sessionLine = parsed.find((entry) => entry.event === 'CLIENT_WINDOW_SESSION_STARTED');
  const build = sessionLine ? field(sessionLine.line, 'build') : field(parsed[0]?.line ?? '', 'build');
  const fingerprint = parsed.map((entry) => field(entry.line, 'fnv')).find(Boolean) ?? null;
  const sessionId = parsed.map((entry) => field(entry.line, 'session')).find((value) => value && value !== '-') ?? null;

  const bridgeUnavailable = seen.has('CLIENT_TRACE_BRIDGE_UNAVAILABLE');
  const buildMismatch = seen.has('CLIENT_BUILD_MISMATCH');
  const detailBranch =
    parsed.filter((entry) => entry.event === 'TRANSFER_EVIDENCE_RENDER_BRANCH').at(-1)?.line ?? null;

  const has = (id: string): boolean => stages.find((stage) => stage.id === id)?.observed === true;
  const verdictFor = (code: number, verdict: string): NavigationTraceClassification => ({
    verdict,
    exitCode: code,
    stages,
    lastObserved: [...stages].reverse().find((stage) => stage.observed)?.label ?? null,
    firstMissing: stages.find((stage) => !stage.observed)?.label ?? null,
    sessionId,
    build,
    fingerprint,
    bridgeUnavailable,
    buildMismatch,
    detailBranch,
  });

  if (bridgeUnavailable) return verdictFor(8, VERDICTS.bridge);
  if (buildMismatch) return verdictFor(9, VERDICTS.mismatch);

  if (!has('performance')) return verdictFor(2, VERDICTS.performance);
  if (!has('workbench')) return verdictFor(2, VERDICTS.workbench);
  if (!has('filter')) return verdictFor(3, VERDICTS.filter);
  if (!has('detail-route')) return verdictFor(4, VERDICTS.detail);
  if (!detailBranch) return verdictFor(5, VERDICTS.mount);
  if (!has('detail-data')) return verdictFor(6, VERDICTS.data);
  if (!has('preview-view') || !has('preview-ui')) return verdictFor(7, VERDICTS.preview);

  return verdictFor(0, VERDICTS.ok);
}
