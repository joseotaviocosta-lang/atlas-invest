import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { buildDailyChanges } from '../../apps/atlas-app/src/features/briefing/briefing-model';

/**
 * APP-24E-R1 — Today consolidation.
 * Structural guards against the legacy dashboard returning, plus warning dedup.
 */

const todaySource = fs.readFileSync(
  path.join(__dirname, '../../apps/atlas-app/src/routes/TodayRoute.tsx'),
  'utf8',
);

describe('APP-24E-R1 — Today consolidation', () => {
  it('renders the briefing and removes the legacy dashboards', () => {
    expect(todaySource).toContain('<DailyBriefing />');
    expect(todaySource).not.toContain('TodayHeroCards');
    expect(todaySource).not.toContain('TodayOpportunitiesPreview');
    expect(todaySource).not.toContain('TodayQuickActions');
    expect(todaySource).not.toContain('TodayPortfolioHealth');
    expect(todaySource).not.toContain('RadarSection');
    expect(todaySource).not.toContain('PositionsTable');
    expect(todaySource).not.toContain('DocumentaryExceptionsBanner');
  });

  it('removes the duplicated Radar tab and keeps Aportes/Histórico', () => {
    expect(todaySource).not.toContain("id: 'radar'");
    expect(todaySource).toContain("id: 'aportes'");
    expect(todaySource).toContain("id: 'historico'");
  });

  it('keeps unique legacy content in Aportes', () => {
    expect(todaySource).toContain('TodayContributionSummary');
    expect(todaySource).toContain('DecisionBriefSection');
  });

  it('keeps macro context as the only extra Resumo block', () => {
    expect(todaySource).toContain('MacroIndicatorsGrid');
  });

  it('does not treat stale quotes as a daily change (single warning surface)', () => {
    const changes = buildDailyChanges({
      news: [],
      ownedTickers: new Set(['ITSA4']),
      stalePositions: 41,
      externalLimited: false,
      now: new Date(),
    });
    expect(changes).toHaveLength(0);
  });
});
