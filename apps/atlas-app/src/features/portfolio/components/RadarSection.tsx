import React, { useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { Badge } from '../../../components/ui';
import { OpportunityRadarSection } from './OpportunityRadarSection';
import { DailyNewsDigestSection } from './DailyNewsDigestSection';
import { usePortfolioNews } from '../usePortfolioNews';

interface RadarSectionProps {
  portfolioId: string | null;
}

/**
 * Secondary navigation inside the Radar tab (APP-22E §39-§42).
 *
 * Oportunidades stays the default tab; Notícias carries an unseen-count badge
 * so new documents are discoverable without scrolling past the whole ranking.
 * Both panels share the same react-query caches (no duplicate fetches).
 */
export const RadarSection: React.FC<RadarSectionProps> = ({ portfolioId }) => {
  const [activeSubtab, setActiveSubtab] = useState<'oportunidades' | 'noticias'>('oportunidades');
  const { data: newsRes } = usePortfolioNews(portfolioId);

  const newsState = newsRes?.data?.newsState;
  const digest = newsRes?.data?.digest;
  const metrics = newsRes?.data?.metrics;
  const newCount =
    newsState?.newEventsCount ?? digest?.newEventsCount ?? metrics?.newEventsCount ?? 0;
  const updatedCount =
    newsState?.updatedEventsCount ?? digest?.updatedEventsCount ?? metrics?.updatedEventsCount ?? 0;
  const unseenTotal = newCount + updatedCount;

  return (
    <div data-testid="radar-section">
      <div
        role="tablist"
        aria-label="Radar: oportunidades ou notícias"
        style={{
          display: 'inline-flex',
          backgroundColor: colors.surfaceElevated,
          borderRadius: `${borderRadius.md}px`,
          padding: '4px',
          border: `1px solid ${colors.border}`,
          gap: '4px',
          marginBottom: '16px',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubtab === 'oportunidades'}
          onClick={() => setActiveSubtab('oportunidades')}
          data-testid="radar-subtab-oportunidades"
          style={{
            padding: '6px 14px',
            borderRadius: `${borderRadius.sm}px`,
            border: 'none',
            backgroundColor: activeSubtab === 'oportunidades' ? colors.surface : 'transparent',
            color: activeSubtab === 'oportunidades' ? colors.textPrimary : colors.textSecondary,
            fontWeight: activeSubtab === 'oportunidades' ? 700 : 500,
            fontSize: '0.8125rem',
            cursor: 'pointer',
            minHeight: '36px',
          }}
        >
          Oportunidades
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubtab === 'noticias'}
          onClick={() => setActiveSubtab('noticias')}
          data-testid="radar-subtab-noticias"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 14px',
            borderRadius: `${borderRadius.sm}px`,
            border: 'none',
            backgroundColor: activeSubtab === 'noticias' ? colors.surface : 'transparent',
            color: activeSubtab === 'noticias' ? colors.textPrimary : colors.textSecondary,
            fontWeight: activeSubtab === 'noticias' ? 700 : 500,
            fontSize: '0.8125rem',
            cursor: 'pointer',
            minHeight: '36px',
          }}
        >
          Notícias
          {unseenTotal > 0 && (
            <Badge variant="primary" data-testid="radar-news-badge">
              {unseenTotal > 99 ? '99+' : `${unseenTotal}`}
            </Badge>
          )}
        </button>
      </div>

      <div
        role="tabpanel"
        hidden={activeSubtab !== 'oportunidades'}
        aria-label="Oportunidades do Radar"
      >
        {activeSubtab === 'oportunidades' && <OpportunityRadarSection portfolioId={portfolioId} />}
      </div>
      <div role="tabpanel" hidden={activeSubtab !== 'noticias'} aria-label="Notícias da carteira">
        {activeSubtab === 'noticias' && <DailyNewsDigestSection portfolioId={portfolioId} />}
      </div>
    </div>
  );
};
