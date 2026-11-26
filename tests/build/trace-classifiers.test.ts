import { describe, it, expect } from 'vitest';
import { parseTraceLine, groupBySession } from '../../scripts/lib/trace-parse';
import { classifyPreviewTrace } from '../../scripts/lib/preview-trace';
import { classifyNavigationTrace } from '../../scripts/lib/navigation-trace';

/**
 * APP-23D-R3B-R3-HOTFIX-05 — reconciliation between the real UI state, the
 * client trace and the server log.
 *
 * The historical failure: the HV02 classifier parsed lines positionally
 * (`event=… trace=…`) and stopped matching once HV04-R1 inserted
 * `session/build/fnv/win/route` between them, so it reported "never clicked"
 * while the UI displayed a successful preview.
 */

const TS = '2026-11-26T22:26:05.000Z';

function line(event: string, extra = '', session = 'cs-A', trace = '-'): string {
  return `ts=${TS} event=${event} session=${session} build=0.4.0+94… fnv=9d290a64… win=main route=/x trace=${trace} ${extra}`;
}

const NAV = {
  session: line('CLIENT_WINDOW_SESSION_STARTED'),
  bridge: line('CLIENT_TRACE_BRIDGE_PONG'),
  route: line('CLIENT_INITIAL_ROUTE_RESOLVED', 'route=/'),
  performance: line('PERFORMANCE_ROUTE_MOUNTED', 'route=#/portfolio'),
  workbench: line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED', 'gap=evg_3e4…'),
  filter: line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
  detail: line('TRANSFER_EVIDENCE_ROUTE_MOUNTED', 'gap=evg_3e4… ticker=ITSA4'),
  branch: line('TRANSFER_EVIDENCE_RENDER_BRANCH', 'branch=READY gap=evg_3e4… ticker=ITSA4'),
  loaded: line('TRANSFER_EVIDENCE_DETAIL_LOADED', 'gap=evg_3e4… ticker=ITSA4 status=200'),
  view: line('TRANSFER_COST_PREVIEW_VIEW_MOUNTED', 'ticker=ITSA4'),
  ui: line('PREVIEW_UI_RENDERED', 'ticker=ITSA4 stage=READY'),
};

const PREVIEW = {
  click: line('PREVIEW_BUTTON_CLICKED', '', 'cs-A', 'pv-1'),
  handler: line('PREVIEW_HANDLER_ENTERED', 'gap=evg_3e4…', 'cs-A', 'pv-1'),
  gate: line('PREVIEW_GATE_PASSED', 'stage=target_resolved', 'cs-A', 'pv-1'),
  mutation: line('PREVIEW_MUTATION_STARTED', '', 'cs-A', 'pv-1'),
  api: line('PREVIEW_API_CALL_STARTED', 'authenticated=true method=POST', 'cs-A', 'pv-1'),
  dispatch: line('PREVIEW_HTTP_REQUEST_DISPATCHED', 'method=POST', 'cs-A', 'pv-1'),
  response: line('PREVIEW_HTTP_RESPONSE_RECEIVED', 'status=200 durationMs=4457', 'cs-A', 'pv-1'),
  success: line('PREVIEW_MUTATION_SUCCESS', '', 'cs-A', 'pv-1'),
};

const NAV_CHAIN = [
  NAV.session,
  NAV.bridge,
  NAV.route,
  NAV.performance,
  NAV.workbench,
  NAV.detail,
  NAV.branch,
  NAV.loaded,
  NAV.view,
  NAV.ui,
];

const PREVIEW_CHAIN = [
  PREVIEW.click,
  PREVIEW.handler,
  PREVIEW.gate,
  PREVIEW.mutation,
  PREVIEW.api,
  PREVIEW.dispatch,
  PREVIEW.response,
  PREVIEW.success,
];

const SERVER_200 = {
  timestamp: '2026-11-26T22:26:09.522Z',
  status: '200',
  file: 'api.log',
};

describe('HOTFIX-05 — key-based trace parsing', () => {
  it('parses the HV04-R1 line shape (fields between event and trace)', () => {
    const parsed = parseTraceLine(PREVIEW.click, 0);
    expect(parsed).not.toBeNull();
    expect(parsed!.event).toBe('PREVIEW_BUTTON_CLICKED');
    expect(parsed!.traceId).toBe('pv-1');
    expect(parsed!.session).toBe('cs-A');
    expect(parsed!.build).toBe('0.4.0+94…');
    expect(parsed!.window).toBe('main');
  });

  it('keeps route values with query strings intact', () => {
    const parsed = parseTraceLine(
      `ts=${TS} event=CLIENT_ROUTE_CHANGED session=cs-A build=0.4.0+94… fnv=9d29 win=main route=#/portfolio/evidence-gaps?gap=evg_1 trace=- from=/a to=/b`,
    );
    expect(parsed!.route).toBe('#/portfolio/evidence-gaps?gap=evg_1');
    expect(parsed!.fields.to).toBe('/b');
  });

  it('groups by client session and ignores shell-only lines', () => {
    const entries = [
      parseTraceLine('ts=1 event=CLIENT_TRACE_SESSION_STARTED buildId=0.4.0+x source=tauri-shell')!,
      parseTraceLine(line('CLIENT_WINDOW_SESSION_STARTED', '', 'cs-A'))!,
      parseTraceLine(line('PREVIEW_BUTTON_CLICKED', '', 'cs-B', 'pv-9'))!,
    ];
    const groups = groupBySession(entries);
    expect(groups.map((group) => group.session)).toEqual(['pre-session', 'cs-A', 'cs-B']);
  });
});

describe('HOTFIX-05 — preview classifier', () => {
  it('validates a complete chain with server corroboration', () => {
    const result = classifyPreviewTrace(PREVIEW_CHAIN, { serverPreview: SERVER_200 });
    expect(result.exitCode).toBe(0);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED');
    expect(result.traceId).toBe('pv-1');
    expect(result.clickFound).toBe(true);
  });

  it('reads a chain split across rotation without losing events', () => {
    const rotated = PREVIEW_CHAIN.slice(0, 4);
    const current = PREVIEW_CHAIN.slice(4);
    const result = classifyPreviewTrace([...rotated, ...current], { serverPreview: SERVER_200 });
    expect(result.exitCode).toBe(0);
  });

  it('does not let a newer idle session shadow a valid earlier attempt', () => {
    const newerIdleSession = [
      line('CLIENT_WINDOW_SESSION_STARTED', '', 'cs-B'),
      line('CLIENT_TRACE_BRIDGE_PONG', '', 'cs-B'),
      line('CLIENT_INITIAL_ROUTE_RESOLVED', 'route=/', 'cs-B'),
    ];
    const result = classifyPreviewTrace([...PREVIEW_CHAIN, ...newerIdleSession], {
      serverPreview: SERVER_200,
    });
    expect(result.sessionId).toBe('cs-A');
    expect(result.exitCode).toBe(0);
  });

  it('reports trace incompleteness instead of "never clicked" when the server saw a 200', () => {
    const result = classifyPreviewTrace([NAV.session, NAV.performance], { serverPreview: SERVER_200 });
    expect(result.exitCode).toBe(11);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HOTFIX05_PREVIEW_EXECUTED_TRACE_INCOMPLETE');
    expect(result.firstMissing).toBe('PREVIEW_BUTTON_CLICKED');
  });

  it('reports a genuine absence only when no server preview exists', () => {
    const result = classifyPreviewTrace([NAV.session], { serverPreview: null });
    expect(result.exitCode).toBe(2);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV02_CLIENT_CLICK_NOT_RECEIVED');
  });

  it('detects a broken chain after the click', () => {
    const result = classifyPreviewTrace([PREVIEW.click], { serverPreview: null });
    expect(result.exitCode).toBe(3);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV02_CLIENT_EVENT_HANDLER_FAILURE');
  });
});

describe('HOTFIX-05 — navigation classifier semantics', () => {
  it('accepts the transfer domain without an explicit filter selection', () => {
    const result = classifyNavigationTrace(NAV_CHAIN);
    expect(result.exitCode).toBe(0);
    expect(result.filterSelected).toBe(false);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED');
    expect(result.targetTicker).toBe('ITSA4');
  });

  it('still validates when the filter was selected explicitly', () => {
    const withFilter = [NAV.session, NAV.bridge, NAV.route, NAV.performance, NAV.workbench, NAV.filter, ...NAV_CHAIN.slice(5)];
    const result = classifyNavigationTrace(withFilter);
    expect(result.exitCode).toBe(0);
    expect(result.filterSelected).toBe(true);
  });

  it('reports performance-not-opened before anything else', () => {
    const result = classifyNavigationTrace([NAV.session, NAV.bridge, NAV.route]);
    expect(result.exitCode).toBe(2);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED');
  });

  it('reports workbench-not-opened once performance mounted', () => {
    const result = classifyNavigationTrace([NAV.session, NAV.bridge, NAV.route, NAV.performance]);
    expect(result.exitCode).toBe(2);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_WORKBENCH_NOT_OPENED');
  });

  it('reports detail-not-opened when only the workbench mounted', () => {
    const result = classifyNavigationTrace([NAV.session, NAV.bridge, NAV.route, NAV.performance, NAV.workbench]);
    expect(result.exitCode).toBe(3);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV05_TRANSFER_FILTER_NOT_SELECTED');
  });

  it('rejects a non-ITSA4 target', () => {
    const jhsf3 = line('TRANSFER_EVIDENCE_DETAIL_LOADED', 'gap=evg_j ticker=JHSF3 status=200');
    const result = classifyNavigationTrace([...NAV_CHAIN.slice(0, 7), jhsf3, ...NAV_CHAIN.slice(8)]);
    expect(result.exitCode).toBe(12);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV05_UNEXPECTED_TARGET');
  });

  it('prefers the session that progressed furthest (no shadowing)', () => {
    const idleNewer = [
      line('CLIENT_WINDOW_SESSION_STARTED', '', 'cs-B'),
      line('CLIENT_TRACE_BRIDGE_PONG', '', 'cs-B'),
      line('CLIENT_INITIAL_ROUTE_RESOLVED', 'route=/', 'cs-B'),
    ];
    const result = classifyNavigationTrace([...NAV_CHAIN, ...idleNewer]);
    expect(result.sessionId).toBe('cs-A');
    expect(result.exitCode).toBe(0);
  });
});
