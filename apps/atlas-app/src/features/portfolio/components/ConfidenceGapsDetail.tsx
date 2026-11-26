import React from 'react';
import { colors, type PerformanceGapVM } from '@atlas/ui';

/**
 * APP-23D-R3B-R3-HOTFIX-02 — content of the "why is this partial?" disclosure.
 *
 * Extracted so the secondary entrypoint can be rendered/tested independently
 * of the collapsed disclosure, and so both entrypoints consume the exact same
 * destination (`evidenceGapHref`). Presentation only.
 */
export interface ConfidenceGapsDetailProps {
  gaps: PerformanceGapVM[];
  evidenceGapHref: string;
}

export const ConfidenceGapsDetail: React.FC<ConfidenceGapsDetailProps> = ({
  gaps,
  evidenceGapHref,
}) => (
  <>
    <ul
      data-testid="twr-confidence-reasons"
      style={{
        margin: 0,
        paddingLeft: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      {gaps.map((gap) => (
        <li
          key={`${gap.code}-${gap.fromDate}`}
          data-testid="twr-confidence-reason"
          style={{ fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}
        >
          <span>{gap.description}</span>{' '}
          <span style={{ color: colors.textMuted }}>({gap.periodLabel})</span>
          {gap.affectedTickers.length > 0 && (
            <span style={{ color: colors.textMuted }}>
              {' '}
              · {gap.affectedTickers.join(', ')}
            </span>
          )}
        </li>
      ))}
    </ul>
    <p style={{ margin: '10px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
      Esta é uma limitação de evidência histórica, não um erro de cálculo.
    </p>
    <a
      href={evidenceGapHref}
      data-testid="view-evidence-gaps"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '44px',
        marginTop: '12px',
        padding: '0 14px',
        borderRadius: '8px',
        border: `1px solid ${colors.accent}`,
        color: colors.accent,
        backgroundColor: colors.accentSubtle,
        fontSize: '0.8125rem',
        fontWeight: 600,
        textDecoration: 'none',
      }}
    >
      Ver pendências históricas
    </a>
  </>
);
