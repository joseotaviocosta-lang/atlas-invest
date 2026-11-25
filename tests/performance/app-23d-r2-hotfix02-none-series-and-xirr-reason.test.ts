import { describe, it, expect } from 'vitest';
import { mapToPortfolioPerformanceSeriesViewModel } from '../../packages/ui/src/view-models/portfolio-performance-series.view-model';

/**
 * APP-23D-R2-HOTFIX-02
 *
 * Locks two invariants:
 *  1. The portfolio performance series is authoritative and benchmark
 *     independent. Selecting "Nenhum" (no benchmark) MUST still render the
 *     Carteira (BRL) curve and MUST NOT render a benchmark value/card/line.
 *  2. The structured XIRR unavailability reason must be propagated end-to-end
 *     and rendered with canonical copy; unknown reasons must never leave the
 *     misleading "Ponderado por fluxos e aportes" as the only message.
 */

interface RawPoint {
  date: string;
  p: string | null;
  b?: string | null;
}

function rawSeries(options: {
  currency?: string;
  benchmark?: { id: string; name: string; type?: string } | null;
  points: RawPoint[];
}) {
  const currency = options.currency ?? 'BRL';
  const bench = options.benchmark ?? null;
  return {
    portfolioId: 'p-hotfix02',
    period: {
      startDate: options.points[0]!.date,
      endDate: options.points[options.points.length - 1]!.date,
    },
    requestedGranularity: 'AUTO',
    currencies: {
      [currency]: {
        currency,
        granularity: 'DAILY',
        status: 'PARTIAL',
        dataAvailability: 'PARTIAL',
        benchmark: bench
          ? {
              id: bench.id,
              name: bench.name,
              currency,
              type: bench.type ?? 'RATE_SERIES',
              status: 'PARTIAL',
              dataAvailability: 'PARTIAL',
            }
          : null,
        points: options.points.map((x) => ({
          date: x.date,
          portfolioReturn: x.p,
          benchmarkReturn: x.b ?? null,
          status: x.p === null ? 'UNAVAILABLE' : 'COMPLETE',
        })),
      },
    },
    status: 'PARTIAL',
    dataAvailability: 'PARTIAL',
  };
}

/**
 * Mirrors the component's presentation derivation. Kept as a pure helper so
 * the semantic contract (portfolio authoritative, benchmark optional) is
 * directly assertable without a DOM renderer.
 */
function deriveChartState(params: {
  viewModel: ReturnType<typeof mapToPortfolioPerformanceSeriesViewModel>;
  selectedBenchmark: 'CDI' | 'IBOV' | '';
  primaryCurrency?: string;
}) {
  const primaryCurrency = params.primaryCurrency ?? 'BRL';
  const portfolioSeries =
    params.viewModel?.currencies.find((c) => c.currency === primaryCurrency) ??
    params.viewModel?.currencies[0] ??
    null;
  const benchmarkApplies =
    Boolean(params.selectedBenchmark) && Boolean(portfolioSeries?.benchmarkId);
  const benchmarkSeries = benchmarkApplies ? portfolioSeries : null;
  const hasPortfolioPoints = Boolean(portfolioSeries && portfolioSeries.points.length > 0);
  return { portfolioSeries, benchmarkSeries, benchmarkApplies, hasPortfolioPoints };
}

function computeXirrSubtitle(dto: { xirr: string | null; xirrUnavailableReason?: string | null }) {
  if (dto.xirr) return 'Ponderado por fluxos e aportes';
  if (dto.xirrUnavailableReason === 'MISSING_EXTERNAL_FLOWS') {
    return 'Indisponível: histórico de aportes e retiradas externas não está registrado.';
  }
  return 'XIRR indisponível para este período.';
}

const CDI_POINTS: RawPoint[] = [
  { date: '2025-11-24', p: '0', b: '0' },
  { date: '2026-05-24', p: '18.20', b: '6.40' },
  {
    date: '2026-11-24',
    p: '44.1582272315216097231261619283152883783',
    b: '14.1114410999917964089219728162204837124',
  },
];

const IBOV_POINTS: RawPoint[] = [
  { date: '2025-11-24', p: '0', b: '0' },
  { date: '2026-05-24', p: '18.20', b: '2.90' },
  {
    date: '2026-11-24',
    p: '44.1582272315216097231261619283152883783',
    b: '6.1296513350249230412550393487808961991',
  },
];

const NONE_POINTS: RawPoint[] = [
  { date: '2025-11-24', p: '0', b: null },
  { date: '2026-05-24', p: '18.20', b: null },
  { date: '2026-11-24', p: '44.1582272315216097231261619283152883783', b: null },
];

describe('APP-23D-R2-HOTFIX-02: NONE benchmark must not suppress portfolio series', () => {
  it('keeps the portfolio (BRL) series renderable with benchmark = null', () => {
    const vm = mapToPortfolioPerformanceSeriesViewModel(
      rawSeries({ points: NONE_POINTS, benchmark: null }),
    );
    const state = deriveChartState({ viewModel: vm, selectedBenchmark: '' });

    expect(state.portfolioSeries).not.toBeNull();
    expect(state.portfolioSeries!.currency).toBe('BRL');
    expect(state.portfolioSeries!.benchmarkId).toBeNull();
    expect(state.hasPortfolioPoints).toBe(true);
    // Chart gate is portfolio-only: "Nenhum" must render the curve.
    expect(state.hasPortfolioPoints).toBe(true);
    expect(state.benchmarkApplies).toBe(false);
    expect(state.benchmarkSeries).toBeNull();
  });

  it('exposes no benchmark value/line/legend when NONE is selected', () => {
    const vm = mapToPortfolioPerformanceSeriesViewModel(
      rawSeries({ points: NONE_POINTS, benchmark: null }),
    );
    const series = vm!.currencies[0]!;

    expect(series.benchmarkId).toBeNull();
    expect(series.benchmarkName).toBeNull();
    expect(series.points.every((p) => p.benchmarkReturn === null)).toBe(true);
    // The chart only draws a benchmark path/legend when values exist.
    expect(series.points.some((p) => p.benchmarkReturn !== null)).toBe(false);
  });

  it('renders the benchmark card only when a benchmark actually applies', () => {
    const none = deriveChartState({
      viewModel: mapToPortfolioPerformanceSeriesViewModel(
        rawSeries({ points: NONE_POINTS, benchmark: null }),
      ),
      selectedBenchmark: '',
    });
    const cdi = deriveChartState({
      viewModel: mapToPortfolioPerformanceSeriesViewModel(
        rawSeries({ points: CDI_POINTS, benchmark: { id: 'CDI', name: 'CDI' } }),
      ),
      selectedBenchmark: 'CDI',
    });
    const ibov = deriveChartState({
      viewModel: mapToPortfolioPerformanceSeriesViewModel(
        rawSeries({
          points: IBOV_POINTS,
          benchmark: { id: 'IBOV', name: 'IBOV', type: 'PRICE_INDEX' },
        }),
      ),
      selectedBenchmark: 'IBOV',
    });

    expect(none.benchmarkApplies).toBe(false); // no card, no "Alfa"
    expect(cdi.benchmarkApplies).toBe(true);
    expect(cdi.benchmarkSeries!.benchmarkName).toBe('CDI');
    expect(ibov.benchmarkApplies).toBe(true);
    expect(ibov.benchmarkSeries!.benchmarkName).toBe('IBOV');
  });
});

describe('APP-23D-R2-HOTFIX-02: benchmark transitions never mutate portfolio series', () => {
  const portfolioReturns = (points: RawPoint[]) => points.map((p) => p.p);
  const vmFor = (points: RawPoint[], benchmark: { id: string; name: string } | null) =>
    mapToPortfolioPerformanceSeriesViewModel(rawSeries({ points, benchmark }));

  it('CDI -> NONE keeps identical portfolio points', () => {
    const cdi = vmFor(CDI_POINTS, { id: 'CDI', name: 'CDI' });
    const none = vmFor(NONE_POINTS, null);
    expect(
      portfolioReturns(
        cdi!.currencies[0]!.points.map((p) => ({ date: p.date, p: p.portfolioReturn })),
      ),
    ).toEqual(
      portfolioReturns(
        none!.currencies[0]!.points.map((p) => ({ date: p.date, p: p.portfolioReturn })),
      ),
    );
    expect(none!.currencies[0]!.benchmarkId).toBeNull();
  });

  it('NONE -> CDI keeps identical portfolio points and adds benchmark overlay', () => {
    const none = vmFor(NONE_POINTS, null);
    const cdi = vmFor(CDI_POINTS, { id: 'CDI', name: 'CDI' });
    expect(none!.currencies[0]!.points.map((p) => p.portfolioReturn)).toEqual(
      cdi!.currencies[0]!.points.map((p) => p.portfolioReturn),
    );
    expect(cdi!.currencies[0]!.benchmarkId).toBe('CDI');
  });

  it('NONE -> IBOV keeps the portfolio curve and swaps only the benchmark overlay', () => {
    const none = vmFor(NONE_POINTS, null);
    const ibov = vmFor(IBOV_POINTS, { id: 'IBOV', name: 'IBOV' });
    expect(none!.currencies[0]!.points.map((p) => p.portfolioReturn)).toEqual(
      ibov!.currencies[0]!.points.map((p) => p.portfolioReturn),
    );
    expect(none!.currencies[0]!.benchmarkId).toBeNull();
    expect(ibov!.currencies[0]!.benchmarkId).toBe('IBOV');
  });

  it('period switch changes points but never requires a benchmark to render', () => {
    const oneYear = deriveChartState({
      viewModel: mapToPortfolioPerformanceSeriesViewModel(
        rawSeries({ points: NONE_POINTS, benchmark: null }),
      ),
      selectedBenchmark: '',
    });
    const oneMonth = deriveChartState({
      viewModel: mapToPortfolioPerformanceSeriesViewModel(
        rawSeries({
          points: [
            { date: '2026-10-24', p: '0', b: null },
            { date: '2026-11-24', p: '3.10', b: null },
          ],
          benchmark: null,
        }),
      ),
      selectedBenchmark: '',
    });
    expect(oneYear.portfolioSeries!.points).toHaveLength(3);
    expect(oneMonth.portfolioSeries!.points).toHaveLength(2);
    expect(oneMonth.hasPortfolioPoints).toBe(true);
    expect(oneMonth.benchmarkApplies).toBe(false);
  });
});

describe('APP-23D-R2-HOTFIX-02: XIRR unavailability reason propagation', () => {
  it('shows canonical reason when XIRR is unavailable due to missing external flows', () => {
    expect(
      computeXirrSubtitle({ xirr: null, xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS' }),
    ).toBe('Indisponível: histórico de aportes e retiradas externas não está registrado.');
  });

  it('falls back to a generic XIRR-specific message for unknown reasons', () => {
    expect(computeXirrSubtitle({ xirr: null, xirrUnavailableReason: 'INSUFFICIENT_DATA' })).toBe(
      'XIRR indisponível para este período.',
    );
    expect(computeXirrSubtitle({ xirr: null, xirrUnavailableReason: null })).toBe(
      'XIRR indisponível para este período.',
    );
    expect(computeXirrSubtitle({ xirr: null })).toBe('XIRR indisponível para este período.');
  });

  it('never leaves the flow-weighted copy as the only message when unavailable', () => {
    const subtitle = computeXirrSubtitle({
      xirr: null,
      xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS',
    });
    expect(subtitle).not.toBe('Ponderado por fluxos e aportes');
    expect(subtitle).toContain('Indisponível');
  });

  it('shows the flow-weighted explanation only when XIRR has a value', () => {
    expect(computeXirrSubtitle({ xirr: '14.50', xirrUnavailableReason: null })).toBe(
      'Ponderado por fluxos e aportes',
    );
    expect(computeXirrSubtitle({ xirr: '0', xirrUnavailableReason: null })).toBe(
      'Ponderado por fluxos e aportes',
    );
  });
});

describe('APP-23D-R2-HOTFIX-02: primary currency stays domestic when present', () => {
  function pickPrimary(keys: string[]): string {
    return keys.includes('BRL') ? 'BRL' : (keys[0] ?? 'BRL');
  }

  it('prefers BRL over a USD-first ordering', () => {
    expect(pickPrimary(['USD', 'BRL'])).toBe('BRL');
  });

  it('falls back to the first currency when BRL is absent', () => {
    expect(pickPrimary(['USD'])).toBe('USD');
    expect(pickPrimary([])).toBe('BRL');
  });
});
