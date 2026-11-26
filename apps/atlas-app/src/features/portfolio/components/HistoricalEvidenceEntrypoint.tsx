import React from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { Badge, Card } from '../../../components/ui';

/**
 * APP-23D-R3B-R3-HOTFIX-02 — primary entrypoint to the R3A evidence workbench.
 *
 * Discoverability fix only: the financial flow (preview → acknowledgement →
 * confirmation) is unchanged and still requires the human to walk it. This
 * component adds a *visible* navigation affordance next to the confidence
 * summary so the workbench no longer depends on expanding the secondary
 * "Por que esta rentabilidade é parcial?" disclosure.
 *
 * It is a pure presentational anchor: no hooks, no data fetching, no mutation.
 */

/** Canonical destination shared by both entrypoints (R3A workbench). */
export function evidenceGapsHref(gapTraceId?: string | null): string {
  return gapTraceId
    ? `#/portfolio/evidence-gaps?gap=${encodeURIComponent(gapTraceId)}`
    : '#/portfolio/evidence-gaps';
}

export interface HistoricalEvidenceEntrypointProps {
  href: string;
}

export const HistoricalEvidenceEntrypoint: React.FC<HistoricalEvidenceEntrypointProps> = ({
  href,
}) => (
  <Card>
    <div
      data-testid="evidence-entrypoint"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
            Pendências históricas
          </h4>
          <Badge variant="neutral" data-testid="evidence-entrypoint-badge">
            Revisar pendências
          </Badge>
        </div>
        <p
          style={{
            margin: '4px 0 0',
            fontSize: '0.8125rem',
            color: colors.textSecondary,
            lineHeight: 1.5,
          }}
        >
          Veja os dados históricos que ainda limitam a confiança desta rentabilidade.
        </p>
      </div>
      <a
        href={href}
        data-testid="evidence-entrypoint-primary"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '44px',
          padding: '0 16px',
          borderRadius: `${borderRadius.md}px`,
          border: `1px solid ${colors.accent}`,
          color: colors.accent,
          backgroundColor: colors.accentSubtle,
          fontSize: '0.875rem',
          fontWeight: 600,
          textDecoration: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        Ver pendências históricas
      </a>
    </div>
  </Card>
);
