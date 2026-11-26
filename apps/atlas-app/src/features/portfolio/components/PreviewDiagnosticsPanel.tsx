import React, { useEffect, useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { getRuntimeConfig } from '../../../config/runtime';
import {
  ClientTraceEntry,
  getClientTraceEntries,
  getLatestPreviewTraceId,
  subscribeClientTrace,
} from '../../../lib/client-trace';

/**
 * APP-23D-R3B-R3-HV02 — pilot-only preview diagnostics.
 *
 * Collapsible, opt-in by runtime mode (owner/pilot desktop only). Shows only
 * booleans/status derived from the sanitised client trace: no tokens, no
 * fingerprints, no financial payload.
 */

const STAGES: Array<{ event: ClientTraceEntry['event']; label: string }> = [
  { event: 'PREVIEW_UI_RENDERED', label: 'Botão renderizado' },
  { event: 'PREVIEW_BUTTON_CLICKED', label: 'Clique recebido' },
  { event: 'PREVIEW_HANDLER_ENTERED', label: 'Handler executado' },
  { event: 'PREVIEW_GATE_PASSED', label: 'Gate liberado' },
  { event: 'PREVIEW_MUTATION_STARTED', label: 'Mutation iniciada' },
  { event: 'PREVIEW_API_CALL_STARTED', label: 'API chamada' },
  { event: 'PREVIEW_HTTP_REQUEST_DISPATCHED', label: 'Request enviada' },
  { event: 'PREVIEW_HTTP_RESPONSE_RECEIVED', label: 'Response recebida' },
  { event: 'PREVIEW_MUTATION_SUCCESS', label: 'Sucesso' },
];

export const PreviewDiagnosticsPanel: React.FC = () => {
  const [entries, setEntries] = useState<ClientTraceEntry[]>(getClientTraceEntries);
  const runtime = getRuntimeConfig();
  const enabled = runtime.runtimeMode === 'DESKTOP_LOCAL_OWNER';

  useEffect(() => {
    if (!enabled) return;
    const update = (): void => setEntries(getClientTraceEntries());
    const unsubscribe = subscribeClientTrace(update);
    update();
    return unsubscribe;
  }, [enabled]);

  if (!enabled) return null;

  const traceId = getLatestPreviewTraceId();
  const current = traceId ? entries.filter((entry) => entry.traceId === traceId) : [];
  const seen = new Set(current.map((entry) => entry.event));
  const lastFailure = [...current]
    .reverse()
    .find(
      (entry) =>
        entry.event === 'PREVIEW_MUTATION_ERROR' ||
        entry.event === 'PREVIEW_HTTP_ERROR' ||
        entry.event === 'PREVIEW_BLOCKED',
    );

  return (
    <details
      data-testid="preview-diagnostics"
      style={{
        marginTop: '12px',
        padding: '10px 12px',
        borderRadius: `${borderRadius.md}px`,
        border: `1px dashed ${colors.border}`,
        backgroundColor: colors.surfaceElevated,
      }}
    >
      <summary
        style={{
          cursor: 'pointer',
          minHeight: '32px',
          display: 'flex',
          alignItems: 'center',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: colors.textSecondary,
        }}
      >
        Diagnóstico da prévia{traceId ? ` · ${traceId}` : ''}
      </summary>
      {!traceId ? (
        <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
          Nenhuma tentativa de prévia registrada nesta sessão.
        </p>
      ) : (
        <ul
          data-testid="preview-diagnostics-stages"
          style={{ margin: '8px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px' }}
        >
          {STAGES.map((stage) => (
            <li
              key={stage.event}
              data-testid={`preview-diagnostics-${stage.event}`}
              data-observed={seen.has(stage.event) ? 'yes' : 'no'}
              style={{ fontSize: '0.75rem', color: seen.has(stage.event) ? colors.textPrimary : colors.textMuted }}
            >
              {seen.has(stage.event) ? '✓' : '—'} {stage.label}
            </li>
          ))}
          <li style={{ fontSize: '0.75rem', color: lastFailure ? colors.warning : colors.textMuted }}>
            Último erro: {lastFailure ? `${lastFailure.event} ${JSON.stringify(lastFailure.fields)}` : '—'}
          </li>
        </ul>
      )}
      {current.length > 0 && (
        <pre
          data-testid="preview-diagnostics-lines"
          style={{
            margin: '8px 0 0',
            maxHeight: '140px',
            overflow: 'auto',
            fontSize: '0.6875rem',
            lineHeight: 1.4,
            color: colors.textMuted,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}
        >
          {current.slice(-8).map((entry) => entry.line).join('\n')}
        </pre>
      )}
    </details>
  );
};
