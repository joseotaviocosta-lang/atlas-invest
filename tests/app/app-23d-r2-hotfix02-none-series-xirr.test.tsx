import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PerformanceSection } from '../../apps/atlas-app/src/features/portfolio/components/PerformanceSection';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';

/**
 * APP-23D-R2-HOTFIX-02 — component-level guarantees:
 *  - The portfolio (BRL) curve renders even when the series carries no
 *    benchmark metadata (the "Nenhum" response shape).
 *  - No benchmark card/legend/line is emitted without benchmark data.
 *  - XIRR unavailability renders the canonical structured reason.
 */
describe('APP-23D-R2-HOTFIX-02: PerformanceSection portfolio-only series', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function renderSection() {
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      portfolios: [],
      selectedPortfolio: {
        id: '00000000-0000-4000-8000-000000000002',
        name: 'Carteira Principal',
      } as any,
      selectedPortfolioId: '00000000-0000-4000-8000-000000000002',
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
              twr: '44.1582272315216097231261619283152883783',
              xirr: null,
              twrStatus: 'AVAILABLE',
              xirrStatus: 'INSUFFICIENT_DATA',
              xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS',
              status: 'PARTIAL',
              dataAvailability: 'PARTIAL',
              benchmark: null,
              differencePercentagePoints: null,
            },
          },
        },
      } as any,
      isLoading: false,
      isError: false,
    } as any);

    vi.spyOn(hooks, 'usePortfolioPerformanceSeries').mockReturnValue({
      data: {
        data: {
          portfolioId: '00000000-0000-4000-8000-000000000002',
          period: { startDate: '2025-11-24', endDate: '2026-11-24' },
          requestedGranularity: 'AUTO',
          status: 'PARTIAL',
          dataAvailability: 'PARTIAL',
          currencies: {
            BRL: {
              currency: 'BRL',
              granularity: 'DAILY',
              status: 'PARTIAL',
              dataAvailability: 'PARTIAL',
              benchmark: null,
              points: [
                {
                  date: '2025-11-24',
                  portfolioReturn: '0',
                  benchmarkReturn: null,
                  status: 'COMPLETE',
                },
                {
                  date: '2026-05-24',
                  portfolioReturn: '18.20',
                  benchmarkReturn: null,
                  status: 'COMPLETE',
                },
                {
                  date: '2026-11-24',
                  portfolioReturn: '44.1582272315216097231261619283152883783',
                  benchmarkReturn: null,
                  status: 'COMPLETE',
                },
              ],
            },
          },
        },
      } as any,
      isLoading: false,
      isFetching: false,
      isError: false,
    } as any);

    vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    } as any);

    const queryClient = new QueryClient();
    return renderToString(
      <QueryClientProvider client={queryClient}>
        <PerformanceSection portfolioId="00000000-0000-4000-8000-000000000002" />
      </QueryClientProvider>,
    );
  }

  it('renders the Carteira (BRL) chart with no benchmark line or card', () => {
    const html = renderSection();

    expect(html).toContain('data-testid="performance-series-chart-BRL"');
    expect(html).toContain('data-testid="portfolio-line"');
    expect(html).toContain('Evolução da performance da carteira em BRL');
    expect(html).toContain('Curva de rentabilidade ponderada no tempo da carteira');

    // NONE response shape: no benchmark overlay whatsoever.
    expect(html).not.toContain('data-testid="benchmark-line"');
    expect(html).not.toContain('Benchmark (CDI)');
    expect(html).not.toContain('Benchmark (IBOV)');
    expect(html).not.toContain('Alfa:');

    // Must never show the false empty-series message when points exist.
    expect(html).not.toContain('Dados de série temporal indisponíveis para este período.');
  });

  it('renders the canonical XIRR unavailability reason instead of the flow copy', () => {
    const html = renderSection();

    expect(html).toContain(
      'Indisponível: histórico de aportes e retiradas externas não está registrado.',
    );
    // The flow-weighted copy may only appear for an actual XIRR value.
    expect(html).not.toContain('Ponderado por fluxos e aportes');
  });
});
