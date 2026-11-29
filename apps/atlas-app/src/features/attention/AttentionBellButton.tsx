import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { colors, borderRadius } from '@atlas/ui';
import {
  useAttentionCount,
  useAttentionSignals,
  useDismissAttention,
  useMarkAttentionSeen,
} from './api';

/**
 * APP-24D — attention signal bell (unread count + compact panel).
 * Clicking a signal marks it seen and opens the asset; dismiss preserves history.
 */

function relativeTime(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '—';
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} d`;
}

export const AttentionBellButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { data: countRes } = useAttentionCount();
  const { data: signalsRes, isLoading } = useAttentionSignals({ unread: false, limit: 20 });
  const markSeen = useMarkAttentionSeen();
  const dismiss = useDismissAttention();
  const unread = countRes?.data?.unread ?? 0;
  const signals = signalsRes?.data ?? [];

  const handleOpen = (signalId: string, assetId: string | null): void => {
    markSeen.mutate(signalId);
    setOpen(false);
    if (assetId) navigate(`/assets/${encodeURIComponent(assetId)}`);
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Alertas de atenção${unread > 0 ? ` (${unread} não lidos)` : ''}`}
        data-testid="attention-bell"
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: '44px',
          minHeight: '44px',
          background: 'transparent',
          border: 'none',
          color: colors.textSecondary,
          cursor: 'pointer',
        }}
      >
        <span aria-hidden="true" style={{ fontSize: '1.125rem' }}>◎</span>
        {unread > 0 && (
          <span
            data-testid="attention-bell-count"
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              minWidth: '16px',
              height: '16px',
              padding: '0 4px',
              borderRadius: '999px',
              backgroundColor: colors.negative,
              color: '#FFFFFF',
              fontSize: '0.625rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="attention-panel"
          style={{
            position: 'absolute',
            top: '48px',
            right: 0,
            width: '360px',
            maxWidth: '90vw',
            maxHeight: '420px',
            overflowY: 'auto',
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
            borderRadius: `${borderRadius.lg}px`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
            zIndex: 60,
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary, marginBottom: '6px' }}>
            Sinais de atenção
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '4px' }}>
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              style={{ fontSize: '0.6875rem', color: colors.accent, textDecoration: 'none' }}
            >
              Configurar alertas
            </Link>
          </div>
          {isLoading ? (
            <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>Carregando…</div>
          ) : signals.length === 0 ? (
            <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>Nenhum sinal no momento.</div>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {signals.map((signal) => (
                <li key={signal.id} style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => handleOpen(signal.id, signal.assetId)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: signal.seenAt ? colors.textSecondary : colors.textPrimary }}>
                      {signal.title}
                    </div>
                    <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                      {signal.summary} · {relativeTime(signal.occurredAt)}
                      {signal.severity === 'HIGH_ATTENTION' ? ' · alta atenção' : ''}
                    </div>
                  </button>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => dismiss.mutate(signal.id)}
                      style={{ background: 'none', border: 'none', color: colors.textMuted, fontSize: '0.6875rem', cursor: 'pointer' }}
                    >
                      Dispensar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
