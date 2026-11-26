import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as fs from 'fs';
import * as path from 'path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PerformanceSection } from '../../apps/atlas-app/src/features/portfolio/components/PerformanceSection';
import {
  HistoricalEvidenceEntrypoint,
  evidenceGapsHref,
} from '../../apps/atlas-app/src/features/portfolio/components/HistoricalEvidenceEntrypoint';
import { ConfidenceGapsDetail } from '../../apps/atlas-app/src/features/portfolio/components/ConfidenceGapsDetail';
import { mapPerformanceConfidence } from '@atlas/ui';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';

/**
 * APP-23D-R3B-R3-HOTFIX-02 — historical evidence entrypoint discoverability.
 *
 * The workbench must be reachable without expanding the secondary
 * "Por que esta rentabilidade é parcial?" disclosure, while the original path
 * keeps working and both resolve to the same R3A route.
 */

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

type Gap = {
  id?: string;
  traceIds?: string[];
  code: string;
  severity: 'INFO' | 'WARNING' | 'BLOCKING';
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  affectedAssetIds: string[];
  affectedTickers: string[];
  impacts: string[];
};

type Confidence = { status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE'; gaps: Gap[] };

function gap(overrides: Partial<Gap> = {}): Gap {
  return {
    code: 'TRANSFER_IN_COST_INCOMPLETE',
    severity: 'WARNING',
    fromDate: '2025-12-31',
    toDate: '2025-12-31',
    ongoing: false,
    affectedAssetIds: ['asset-itsa4'],
    affectedTickers: ['ITSA4'],
    impacts: ['TWR', 'SERIES'],
    ...overrides,
  };
}

function renderSection(options: { twr: string | null; twrConfidence: Confidence }) {
  vi.restoreAllMocks();

  vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
    portfolios: [],
    selectedPortfolio: { id: PORTFOLIO_ID, name: 'Carteira Principal' } as never,
    selectedPortfolioId: PORTFOLIO_ID,
    setSelectedPortfolioId: vi.fn(),
    isLoadingPortfolios: false,
    isErrorPortfolios: false,
    refetchPortfolios: vi.fn(),
  });

  vi.spyOn(hooks, 'usePortfolioPerformance').mockReturnValue({
    data: {
      data: {
        currencies: {
          BRL: {
            currency: 'BRL',
            twr: options.twr,
            xirr: null,
            twrStatus: options.twr ? 'COMPLETE' : 'INSUFFICIENT_DATA',
            xirrStatus: 'INSUFFICIENT_DATA',
            xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS',
            twrConfidence: options.twrConfidence,
            xirrConfidence: { status: 'UNAVAILABLE', reason: 'MISSING_EXTERNAL_CASH_FLOWS' },
            status: 'PARTIAL',
            dataAvailability: 'PARTIAL',
            benchmark: null,
            differencePercentagePoints: null,
          },
        },
      },
    } as never,
    isLoading: false,
    isError: false,
  } as never);

  vi.spyOn(hooks, 'usePortfolioPerformanceSeries').mockReturnValue({
    data: {
      data: {
        portfolioId: PORTFOLIO_ID,
        period: { startDate: '2019-11-28', endDate: '2026-11-24' },
        requestedGranularity: 'AUTO',
        status: 'PARTIAL',
        dataAvailability: 'PARTIAL',
        currencies: {
          BRL: {
            currency: 'BRL',
            granularity: 'MONTHLY',
            status: 'PARTIAL',
            dataAvailability: 'PARTIAL',
            benchmark: null,
            seriesConfidence: { status: 'COMPLETE', gaps: [] },
            points: [
              { date: '2019-11-28', portfolioReturn: '0', benchmarkReturn: null, status: 'COMPLETE' },
              { date: '2026-11-24', portfolioReturn: '7713.79', benchmarkReturn: null, status: 'COMPLETE' },
            ],
          },
        },
      },
    } as never,
    isLoading: false,
    isFetching: false,
    isError: false,
  } as never);

  vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  } as never);

  const queryClient = new QueryClient();
  return renderToString(
    <QueryClientProvider client={queryClient}>
      <PerformanceSection portfolioId={PORTFOLIO_ID} />
    </QueryClientProvider>,
  );
}

function hrefs(html: string): string[] {
  return [...html.matchAll(/href="(#\/portfolio\/evidence-gaps[^"]*)"/g)].map((m) => m[1]);
}

describe('APP-23D-R3B-R3-HOTFIX-02 — primary evidence entrypoint', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a visible entrypoint when TWR confidence is PARTIAL (§27)', () => {
    const html = renderSection({
      twr: '7713.790235604413206410878161419188079054',
      twrConfidence: {
        status: 'PARTIAL',
        gaps: [gap({ traceIds: ['evg_3e4ae2299545c8e8'] })],
      },
    });

    expect(html).toContain('data-testid="evidence-entrypoint"');
    expect(html).toContain('data-testid="evidence-entrypoint-primary"');
    expect(html).toContain('Pendências históricas');
    expect(html).toContain('Ver pendências históricas');
    expect(html).toContain('Revisar pendências');
    expect(html).toContain(
      'Veja os dados históricos que ainda limitam a confiança desta rentabilidade.',
    );
  });

  it('keeps the entrypoint visible for UNAVAILABLE confidence with gaps (§11)', () => {
    const html = renderSection({
      twr: null,
      twrConfidence: {
        status: 'UNAVAILABLE',
        gaps: [gap({ code: 'PARTIAL_VALUATION_COVERAGE', severity: 'BLOCKING' })],
      },
    });

    expect(html).toContain('data-testid="evidence-entrypoint-primary"');
    expect(html).toContain('Ver pendências históricas');
  });

  it('hides the entrypoint when there are no confidence gaps (§10)', () => {
    const html = renderSection({
      twr: '12.34',
      twrConfidence: { status: 'COMPLETE', gaps: [] },
    });

    expect(html).not.toContain('data-testid="evidence-entrypoint"');
    expect(html).not.toContain('Ver pendências históricas');
  });

  it('keeps the existing disclosure entrypoint working (§29)', () => {
    const html = renderSection({
      twr: '7713.79',
      twrConfidence: { status: 'PARTIAL', gaps: [gap({ traceIds: ['evg_3e4ae2299545c8e8'] })] },
    });

    // The disclosure is still collapsed by default (no auto-expand, §17).
    expect(html).toContain('Por que esta rentabilidade é parcial?');
    expect(html).toContain('data-testid="twr-confidence-details"');
    expect(html).toContain('aria-expanded="false"');

    // Its content (the original entrypoint) is intact when opened.
    const vms = mapPerformanceConfidence({
      status: 'PARTIAL',
      gaps: [gap({ traceIds: ['evg_3e4ae2299545c8e8'] })],
    } as never);
    const detail = renderToString(
      <ConfidenceGapsDetail
        gaps={vms!.gaps}
        evidenceGapHref={evidenceGapsHref('evg_3e4ae2299545c8e8')}
      />,
    );
    expect(detail).toContain('data-testid="view-evidence-gaps"');
    expect(detail).toContain('Ver pendências históricas');
    expect(detail).toContain('data-testid="twr-confidence-reasons"');
    expect(detail).toContain('Esta é uma limitação de evidência histórica, não um erro de cálculo.');
  });

  it('routes both entrypoints to the identical R3A workbench destination (§28, §30)', () => {
    const html = renderSection({
      twr: '7713.79',
      twrConfidence: { status: 'PARTIAL', gaps: [gap({ traceIds: ['evg_3e4ae2299545c8e8'] })] },
    });

    // The primary entrypoint (visible without expanding the disclosure).
    const found = hrefs(html);
    expect(found).toHaveLength(1);
    expect(found[0]).toBe('#/portfolio/evidence-gaps?gap=evg_3e4ae2299545c8e8');

    // The secondary entrypoint (inside the disclosure) resolves to the exact
    // same destination, by construction (same evidenceGapHref).
    const vms = mapPerformanceConfidence({
      status: 'PARTIAL',
      gaps: [gap({ traceIds: ['evg_3e4ae2299545c8e8'] })],
    } as never);
    const legacyHref = evidenceGapsHref('evg_3e4ae2299545c8e8');
    const detail = renderToString(
      <ConfidenceGapsDetail gaps={vms!.gaps} evidenceGapHref={legacyHref} />,
    );
    expect(hrefs(detail)).toEqual([found[0]]);
  });

  it('falls back to the canonical workbench route without a gap hint', () => {
    expect(evidenceGapsHref(null)).toBe('#/portfolio/evidence-gaps');
    expect(evidenceGapsHref(undefined)).toBe('#/portfolio/evidence-gaps');
    expect(evidenceGapsHref('evg_abc')).toBe('#/portfolio/evidence-gaps?gap=evg_abc');
  });

  it('is a real keyboard-navigable link with accessible text (§21)', () => {
    const html = renderToString(<HistoricalEvidenceEntrypoint href="#/portfolio/evidence-gaps" />);

    expect(html).toMatch(/<a[^>]+href="#\/portfolio\/evidence-gaps"/);
    expect(html).toContain('data-testid="evidence-entrypoint-primary"');
    expect(html).toContain('Ver pendências históricas');
    expect(html).not.toContain('tabindex="-1"');
    // Touch target requirement (44px) is expressed as min-height.
    expect(html).toContain('min-height:44px');
    // Never colour-only: the label is textual.
    expect(html).not.toMatch(/<a[^>]*aria-hidden="true"/);
  });

  it('never exposes a financial confirmation action (§18, §32)', () => {
    const html = renderSection({
      twr: '7713.79',
      twrConfidence: { status: 'PARTIAL', gaps: [gap({ traceIds: ['evg_x'] })] },
    });

    expect(html).not.toContain('Confirmar custo declarado');
    expect(html).not.toContain('data-testid="transfer-cost-confirm"');
    expect(html).not.toContain('data-testid="transfer-cost-acknowledgement"');
  });

  it('does not add a second workbench implementation (§35)', () => {
    const appSource = fs.readFileSync(
      path.resolve(__dirname, '../../apps/atlas-app/src/App.tsx'),
      'utf8',
    );
    const routeDeclarations = appSource.match(/path="portfolio\/evidence-gaps"/g) ?? [];
    expect(routeDeclarations).toHaveLength(1);

    const routeSource = fs.readFileSync(
      path.resolve(__dirname, '../../apps/atlas-app/src/routes/PortfolioEvidenceGapsRoute.tsx'),
      'utf8',
    );
    // Back navigation returns to the portfolio (Rentabilidade) surface.
    expect(routeSource).toContain('to="/portfolio"');
    expect(routeSource).toContain('back-to-portfolio');
  });
});
