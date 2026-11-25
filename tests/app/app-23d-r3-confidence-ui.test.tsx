import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PerformanceSection } from '../../apps/atlas-app/src/features/portfolio/components/PerformanceSection';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';

/**
 * APP-23D-R3 — Desktop confidence UX:
 *  - PARTIAL TWR keeps the value but always shows a visible badge + reason.
 *  - UNAVAILABLE TWR hides the number and explains why.
 *  - COMPLETE TWR is explicitly labelled trustworthy.
 *  - The chart remains visible for a PARTIAL series (with a banner).
 *  - Raw internal gap codes never leak into the primary UX.
 */

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

type Confidence = {
  status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
  gaps: Array<{
    code: string;
    severity: 'INFO' | 'WARNING' | 'BLOCKING';
    fromDate: string;
    toDate: string | null;
    ongoing: boolean;
    affectedAssetIds: string[];
    affectedTickers: string[];
    impacts: string[];
    detail?: string;
  }>;
};

function renderSection(options: {
  twr: string | null;
  twrConfidence?: Confidence;
  seriesConfidence?: Confidence;
  benchmark?: unknown;
}) {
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
            twrConfidence: options.twrConfidence ?? { status: 'COMPLETE', gaps: [] },
            xirrConfidence: { status: 'UNAVAILABLE', reason: 'MISSING_EXTERNAL_CASH_FLOWS' },
            status: 'PARTIAL',
            dataAvailability: 'PARTIAL',
            benchmark: options.benchmark ?? null,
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
            seriesConfidence: options.seriesConfidence ?? { status: 'COMPLETE', gaps: [] },
            points: [
              { date: '2019-11-28', portfolioReturn: '0', benchmarkReturn: null, status: 'COMPLETE' },
              { date: '2026-09-30', portfolioReturn: '8466.10', benchmarkReturn: null, status: 'PARTIAL' },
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

describe('APP-23D-R3: PerformanceSection confidence UX', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the value together with a visible PARTIAL badge and reasons', () => {
    const html = renderSection({
      twr: '7713.790235604413206410878161419188079054',
      twrConfidence: {
        status: 'PARTIAL',
        gaps: [
          {
            code: 'MISSING_EXTERNAL_CASH_FLOWS',
            severity: 'WARNING',
            fromDate: '2019-11-28',
            toDate: null,
            ongoing: true,
            affectedAssetIds: [],
            affectedTickers: [],
            impacts: ['TWR', 'SERIES'],
          },
          {
            code: 'TRANSFER_IN_COST_INCOMPLETE',
            severity: 'WARNING',
            fromDate: '2025-12-31',
            toDate: '2025-12-31',
            ongoing: false,
            affectedAssetIds: ['asset-1'],
            affectedTickers: ['ITSA4'],
            impacts: ['TWR', 'SERIES'],
          },
        ],
      },
      seriesConfidence: {
        status: 'PARTIAL',
        gaps: [
          {
            code: 'PARTIAL_VALUATION_COVERAGE',
            severity: 'WARNING',
            fromDate: '2020-01-31',
            toDate: '2020-02-29',
            ongoing: false,
            affectedAssetIds: [],
            affectedTickers: [],
            impacts: ['SERIES'],
          },
        ],
      },
    });

    expect(html).toContain('data-testid="twr-confidence-badge"');
    expect(html).toContain('Parcial');
    expect(html).toContain('Parcial: Aportes e retiradas externas não registrados');
    expect(html).toContain('Por que esta rentabilidade é parcial?');
    expect(html).toContain('data-testid="twr-confidence-details"');
    expect(html).toContain('data-testid="twr-confidence-details-toggle"');

    // Chart remains visible for a PARTIAL series, with a contextual banner.
    expect(html).toContain('data-testid="performance-series-chart-BRL"');
    expect(html).toContain('data-testid="series-confidence-banner"');
    expect(html).toContain('Série parcial');

    // Raw internal codes never leak into primary UX.
    expect(html).not.toContain('MISSING_EXTERNAL_CASH_FLOWS');
    expect(html).not.toContain('TRANSFER_IN_COST_INCOMPLETE');
    expect(html).not.toContain('PARTIAL_VALUATION_COVERAGE');
  });

  it('hides the number and shows Indisponível + reason when confidence is UNAVAILABLE', () => {
    const html = renderSection({
      twr: null,
      twrConfidence: {
        status: 'UNAVAILABLE',
        gaps: [
          {
            code: 'PARTIAL_VALUATION_COVERAGE',
            severity: 'BLOCKING',
            fromDate: '2026-06-01',
            toDate: '2026-08-31',
            ongoing: false,
            affectedAssetIds: [],
            affectedTickers: [],
            impacts: ['TWR'],
          },
        ],
      },
      seriesConfidence: {
        status: 'UNAVAILABLE',
        gaps: [],
      },
    });

    expect(html).toContain('data-testid="twr-confidence-badge"');
    expect(html).toContain('Indisponível');
    expect(html).toContain('Algumas datas do período usam avaliação parcial por falta de cotações.');
    expect(html).toContain('Por que esta rentabilidade é indisponível?');
    expect(html).not.toContain('7713.790235604413206410878161419188079054');
  });

  it('labels a clean TWR as Confiável and omits the reasons panel', () => {
    const html = renderSection({
      twr: '12.34',
      twrConfidence: { status: 'COMPLETE', gaps: [] },
      seriesConfidence: { status: 'COMPLETE', gaps: [] },
    });

    expect(html).toContain('data-testid="twr-confidence-badge"');
    expect(html).toContain('Confiável');
    expect(html).toContain('Métrica pura de alocação');
    expect(html).not.toContain('data-testid="twr-confidence-details"');
    expect(html).not.toContain('data-testid="series-confidence-banner"');
  });

  it('keeps the XIRR unavailability reason and badge without changing its calculation', () => {
    const html = renderSection({
      twr: '12.34',
      twrConfidence: { status: 'COMPLETE', gaps: [] },
    });

    expect(html).toContain(
      'Indisponível: histórico de aportes e retiradas externas não está registrado.',
    );
    expect(html).toContain('data-testid="xirr-confidence-badge"');
    expect(html).not.toContain('Ponderado por fluxos e aportes');
  });
});
