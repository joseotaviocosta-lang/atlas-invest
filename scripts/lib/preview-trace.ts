/**
 * APP-23D-R3B-R3-HOTFIX-05 — preview trace classifier (pure).
 *
 * Selects the session that actually attempted a preview (not blindly the
 * newest one), checks the causal chain, and can reconcile an absent chain with
 * independent server evidence instead of claiming "never clicked".
 */

import { groupBySession, ParsedTraceLine, parseTraceLines } from './trace-parse';

export interface ServerPreviewEvidence {
  timestamp: string;
  status: string;
  file: string;
  gapId?: string;
}

export interface PreviewTraceStage {
  event: string;
  label: string;
  exitCode: number;
  failure: string;
}

export const PREVIEW_STAGES: PreviewTraceStage[] = [
  {
    event: 'PREVIEW_BUTTON_CLICKED',
    label: 'Clique no botão',
    exitCode: 2,
    failure: 'CLIENT_CLICK_NOT_RECEIVED',
  },
  {
    event: 'PREVIEW_HANDLER_ENTERED',
    label: 'Handler executado',
    exitCode: 3,
    failure: 'CLIENT_EVENT_HANDLER_FAILURE',
  },
  {
    event: 'PREVIEW_GATE_PASSED',
    label: 'Gate liberado',
    exitCode: 4,
    failure: 'CLIENT_PREVIEW_GATE_BLOCKED',
  },
  {
    event: 'PREVIEW_MUTATION_STARTED',
    label: 'Mutation iniciada',
    exitCode: 5,
    failure: 'CLIENT_MUTATION_DISPATCH_FAILURE',
  },
  {
    event: 'PREVIEW_API_CALL_STARTED',
    label: 'API chamada',
    exitCode: 6,
    failure: 'CLIENT_API_WRAPPER_NOT_INVOKED',
  },
  {
    event: 'PREVIEW_HTTP_REQUEST_DISPATCHED',
    label: 'Request despachada',
    exitCode: 7,
    failure: 'CLIENT_HTTP_TRANSPORT_PRE_DISPATCH_FAILURE',
  },
];

export interface PreviewTraceClassification {
  verdict: string;
  exitCode: number;
  sessionId: string | null;
  traceId: string | null;
  build: string | null;
  fingerprint: string | null;
  window: string | null;
  observed: string[];
  lastObserved: string | null;
  firstMissing: string | null;
  server: ServerPreviewEvidence | null;
  sessions: string[];
  clickFound: boolean;
  errorLine: string | null;
}

export interface ClassifyOptions {
  serverPreview?: ServerPreviewEvidence | null;
}

export function classifyPreviewTrace(
  lines: string[],
  options: ClassifyOptions = {},
): PreviewTraceClassification {
  const entries = parseTraceLines(lines);
  const sessions = groupBySession(entries);
  const server = options.serverPreview ?? null;

  const sessionHasClick = (session: { entries: ParsedTraceLine[] }): boolean =>
    session.entries.some((entry) => entry.event === 'PREVIEW_BUTTON_CLICKED');

  // Contract: prefer the session that actually contains a preview attempt;
  // a newer idle session must never shadow a valid earlier attempt.
  const withClick = sessions.filter(sessionHasClick);
  const selected = withClick.length > 0 ? withClick[withClick.length - 1] : sessions[sessions.length - 1];
  const sessionEntries = selected?.entries ?? [];

  const lastClick = [...sessionEntries].reverse().find((entry) => entry.event === 'PREVIEW_BUTTON_CLICKED');
  const traceId = lastClick?.traceId ?? null;
  const attempt = traceId
    ? sessionEntries.filter((entry) => entry.traceId === traceId)
    : sessionEntries;

  const seen = new Set(attempt.map((entry) => entry.event));
  const errorLine =
    [...attempt].reverse().find(
      (entry) => entry.event === 'PREVIEW_HTTP_ERROR' || entry.event === 'PREVIEW_MUTATION_ERROR',
    )?.raw ?? null;

  const base: PreviewTraceClassification = {
    verdict: '',
    exitCode: 0,
    sessionId: selected?.session ?? null,
    traceId,
    build: selected?.entries.find((entry) => entry.build)?.build ?? null,
    fingerprint: selected?.entries.find((entry) => entry.fingerprint)?.fingerprint ?? null,
    window: selected?.entries.find((entry) => entry.window)?.window ?? null,
    observed: [...new Set(attempt.map((entry) => entry.event))],
    lastObserved: attempt[attempt.length - 1]?.event ?? null,
    firstMissing: null,
    server,
    sessions: sessions.map((session) => session.session),
    clickFound: Boolean(lastClick),
    errorLine,
  };

  if (!lastClick) {
    // Never claim "never clicked" without checking the independent evidence.
    if (server && server.status === '200') {
      return {
        ...base,
        verdict: 'APP_23D_R3B_R3_HOTFIX05_PREVIEW_EXECUTED_TRACE_INCOMPLETE',
        exitCode: 11,
        firstMissing: 'PREVIEW_BUTTON_CLICKED',
      };
    }
    return {
      ...base,
      verdict: 'APP_23D_R3B_R3_HV02_CLIENT_CLICK_NOT_RECEIVED',
      exitCode: 2,
      firstMissing: 'PREVIEW_BUTTON_CLICKED',
    };
  }

  for (const stage of PREVIEW_STAGES) {
    if (!seen.has(stage.event)) {
      return {
        ...base,
        verdict: `APP_23D_R3B_R3_HV02_${stage.failure}`,
        exitCode: stage.exitCode,
        firstMissing: stage.event,
      };
    }
  }

  if (errorLine) {
    return {
      ...base,
      verdict: 'APP_23D_R3B_R3_HV02_PREVIEW_ERROR_OBSERVED',
      exitCode: 10,
      firstMissing: null,
    };
  }

  const hasResponse = seen.has('PREVIEW_HTTP_RESPONSE_RECEIVED');
  const hasSuccess = seen.has('PREVIEW_MUTATION_SUCCESS');

  if (!hasResponse) {
    const serverSawIt = server !== null;
    return {
      ...base,
      verdict: serverSawIt
        ? 'APP_23D_R3B_R3_HV02_CLIENT_RESPONSE_HANDLING_FAILURE'
        : 'APP_23D_R3B_R3_HV02_CLIENT_SERVER_TRANSPORT_GAP',
      exitCode: serverSawIt ? 9 : 8,
      firstMissing: 'PREVIEW_HTTP_RESPONSE_RECEIVED',
    };
  }

  if (server && server.status !== '200') {
    return {
      ...base,
      verdict: 'APP_23D_R3B_R3_HV02_CLIENT_SERVER_TRANSPORT_GAP',
      exitCode: 8,
      firstMissing: null,
    };
  }

  if (!hasSuccess) {
    return {
      ...base,
      verdict: 'APP_23D_R3B_R3_HV02_CLIENT_RESPONSE_HANDLING_FAILURE',
      exitCode: 9,
      firstMissing: 'PREVIEW_MUTATION_SUCCESS',
    };
  }

  return {
    ...base,
    verdict: 'APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED',
    exitCode: 0,
    firstMissing: null,
  };
}
