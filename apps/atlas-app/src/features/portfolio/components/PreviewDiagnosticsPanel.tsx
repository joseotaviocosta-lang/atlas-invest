import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { colors, borderRadius } from '@atlas/ui';
import { getRuntimeConfig } from '../../../config/runtime';
import {
  ClientTraceEntry,
  CLIENT_SESSION_ID,
  CLIENT_WINDOW_LABEL,
  currentRoute,
  getClientTraceEntries,
  getLatestPreviewTraceId,
  getTraceBridgeState,
  subscribeClientTrace,
} from '../../../lib/client-trace';
import { compareBuildIdentity, frontendIdentity, shortIdentity } from '../../../lib/frontend-identity';

/**
 * APP-23D-R3B-R3-HV04-R1 — pilot-only diagnostics.
 *
 * Environment (which frontend/runtime/session/window/route/bridge),
 * navigation (which screens actually mounted) and the HV02 preview stages.
 * No tokens, no long hashes, no financial payload.
 */

const PREVIEW_STAGES: Array<{ event: ClientTraceEntry['event']; label: string }> = [
  { event: 'PREVIEW_UI_RENDERED', label: 'Preview UI renderizada' },
  { event: 'PREVIEW_BUTTON_CLICKED', label: 'Clique recebido' },
  { event: 'PREVIEW_HANDLER_ENTERED', label: 'Handler executado' },
  { event: 'PREVIEW_GATE_PASSED', label: 'Gate liberado' },
  { event: 'PREVIEW_MUTATION_STARTED', label: 'Mutation iniciada' },
  { event: 'PREVIEW_API_CALL_STARTED', label: 'API chamada' },
  { event: 'PREVIEW_HTTP_REQUEST_DISPATCHED', label: 'Request enviada' },
  { event: 'PREVIEW_HTTP_RESPONSE_RECEIVED', label: 'Response recebida' },
  { event: 'PREVIEW_MUTATION_SUCCESS', label: 'Sucesso' },
];

const NAVIGATION_STAGES: Array<{ event: ClientTraceEntry['event']; label: string }> = [
  { event: 'PERFORMANCE_ROUTE_MOUNTED', label: 'Rentabilidade montada' },
  { event: 'EVIDENCE_WORKBENCH_ROUTE_MOUNTED', label: 'Workbench montado' },
  { event: 'EVIDENCE_WORKBENCH_FILTER_SELECTED', label: 'Transferências selecionado' },
  { event: 'TRANSFER_EVIDENCE_ROUTE_MOUNTED', label: 'Detalhe montado' },
  { event: 'TRANSFER_EVIDENCE_DETAIL_LOADED', label: 'Detalhe carregado' },
  { event: 'TRANSFER_COST_PREVIEW_VIEW_MOUNTED', label: 'Preview view montada' },
  { event: 'PREVIEW_UI_RENDERED', label: 'Preview UI renderizada' },
];

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <li style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '0.75rem' }}>
    <span style={{ color: colors.textMuted }}>{label}</span>
    <span style={{ color: colors.textPrimary, textAlign: 'right', wordBreak: 'break-all' }}>{value}</span>
  </li>
);

export const PreviewDiagnosticsPanel: React.FC = () => {
  const [entries, setEntries] = useState<ClientTraceEntry[]>(getClientTraceEntries);
  const [runtimeBuildId, setRuntimeBuildId] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState(false);
  const runtime = getRuntimeConfig();
  const enabled = runtime.runtimeMode === 'DESKTOP_LOCAL_OWNER';

  useEffect(() => {
    if (!enabled) return;
    const update = (): void => setEntries(getClientTraceEntries());
    const unsubscribe = subscribeClientTrace(update);
    update();
    return unsubscribe;
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !runtime.isTauri) return;
    let cancelled = false;
    void invoke<{ buildId?: string }>('runtime_get_diagnostics')
      .then((result) => {
        if (!cancelled) setRuntimeBuildId(result?.buildId ?? null);
      })
      .catch(() => {
        if (!cancelled) setRuntimeError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, runtime.isTauri]);

  if (!enabled) return null;

  const traceId = getLatestPreviewTraceId();
  const current = traceId ? entries.filter((entry) => entry.traceId === traceId) : [];
  const seen = new Set(entries.map((entry) => entry.event));
  const previewSeen = new Set(current.map((entry) => entry.event));
  const lastFailure = [...current]
    .reverse()
    .find(
      (entry) =>
        entry.event === 'PREVIEW_MUTATION_ERROR' ||
        entry.event === 'PREVIEW_HTTP_ERROR' ||
        entry.event === 'PREVIEW_BLOCKED',
    );
  const bridge = getTraceBridgeState();
  const buildMatch = compareBuildIdentity(
    frontendIdentity.buildId,
    runtimeError ? null : runtimeBuildId,
  );

  const status = (observed: boolean): React.ReactNode =>
    observed ? <span style={{ color: colors.positive }}>✓</span> : <span style={{ color: colors.textMuted }}>—</span>;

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
        Diagnóstico da prévia
        {traceId ? ` · ${traceId}` : ''}
      </summary>

      <section data-testid="preview-diagnostics-environment" style={{ marginTop: '10px' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '4px' }}>
          Ambiente
        </div>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <Row label="Frontend build" value={shortIdentity(frontendIdentity.buildId)} />
          <Row
            label="Runtime build"
            value={runtimeError ? 'indisponível' : runtimeBuildId ? shortIdentity(runtimeBuildId) : '…'}
          />
          <Row label="Build match" value={buildMatch} />
          <Row label="Sessão do cliente" value={`${CLIENT_SESSION_ID.slice(0, 13)}…`} />
          <Row label="Janela" value={CLIENT_WINDOW_LABEL} />
          <Row label="Rota atual" value={currentRoute()} />
          <Row
            label="Trace local"
            value={bridge === 'active' ? 'ativo' : bridge === 'unavailable' ? 'indisponível' : '…'}
          />
          <Row label="Fingerprint" value={shortIdentity(frontendIdentity.fingerprint)} />
        </ul>
      </section>

      <section data-testid="preview-diagnostics-navigation" style={{ marginTop: '10px' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '4px' }}>
          Navegação
        </div>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {NAVIGATION_STAGES.map((stage) => (
            <li
              key={stage.event}
              data-testid={`preview-diagnostics-nav-${stage.event}`}
              data-observed={seen.has(stage.event) ? 'yes' : 'no'}
              style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: colors.textPrimary }}
            >
              <span>{stage.label}</span>
              {status(seen.has(stage.event))}
            </li>
          ))}
        </ul>
      </section>

      <section data-testid="preview-diagnostics-preview" style={{ marginTop: '10px' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '4px' }}>
          Preview (última tentativa)
        </div>
        {!traceId ? (
          <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
            Nenhuma tentativa de prévia registrada nesta sessão.
          </p>
        ) : (
          <>
            <ul
              data-testid="preview-diagnostics-stages"
              style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px' }}
            >
              {PREVIEW_STAGES.map((stage) => (
                <li
                  key={stage.event}
                  data-testid={`preview-diagnostics-${stage.event}`}
                  data-observed={previewSeen.has(stage.event) ? 'yes' : 'no'}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.75rem',
                    color: colors.textPrimary,
                  }}
                >
                  <span>{stage.label}</span>
                  {status(previewSeen.has(stage.event))}
                </li>
              ))}
            </ul>
            <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: lastFailure ? colors.warning : colors.textMuted }}>
              Último erro: {lastFailure ? `${lastFailure.event} ${JSON.stringify(lastFailure.fields)}` : '—'}
            </p>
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
          </>
        )}
      </section>
    </details>
  );
};
