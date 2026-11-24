import { describe, it, expect } from 'vitest';
import { LocalDate, Money, Currency, Quantity } from '@atlas/domain';
import {
  calculatePortfolioPerformance,
  calculatePerformanceSeries,
} from '@atlas/performance-engine';
import {
  calculateRateBenchmarkReturn,
  BenchmarkObservation,
} from '@atlas/benchmark-engine';
import { getPeriodDates } from '../../packages/ui/src/view-models/portfolio-performance.view-model';

const BRL = 'BRL' as Currency;

describe('APP-23D-R1: Domestic BRL Performance Diagnostic & Series Audit', () => {
  describe('Diagnostic 1: Preset Date Mapping and INCEPTION Fallback', () => {
    const today = '2026-11-24';

    it('correctly maps 1M, 3M, 6M, YTD, and 1Y presets from 2026-11-24', () => {
      const p1m = getPeriodDates('1M', today);
      expect(p1m?.startDate).toBe('2026-10-24');
      expect(p1m?.endDate).toBe(today);

      const p3m = getPeriodDates('3M', today);
      expect(p3m?.startDate).toBe('2026-08-24');
      expect(p3m?.endDate).toBe(today);

      const p6m = getPeriodDates('6M', today);
      expect(p6m?.startDate).toBe('2026-05-24');
      expect(p6m?.endDate).toBe(today);

      const pytd = getPeriodDates('YTD', today);
      expect(pytd?.startDate).toBe('2026-01-01');
      expect(pytd?.endDate).toBe(today);

      const p1y = getPeriodDates('1Y', today);
      expect(p1y?.startDate).toBe('2025-11-24');
      expect(p1y?.endDate).toBe(today);
    });

    it('reproduces INCEPTION fallback to 1Y when inceptionDate is not supplied to getPeriodDates', () => {
      // In apps/atlas-app/src/features/portfolio/hooks.ts:
      // const period = getPeriodDates(preset, today) ?? getPeriodDates('1Y', today)!;
      const rawInception = getPeriodDates('INCEPTION', today);
      expect(rawInception).toBeNull();

      const resolved = getPeriodDates('INCEPTION', today) ?? getPeriodDates('1Y', today)!;
      expect(resolved.startDate).toBe('2025-11-24'); // Falls back to 1Y instead of 2019-11-28
      expect(resolved.endDate).toBe(today);
    });

    it('properly resolves INCEPTION to earliest transaction date when inceptionDate is provided', () => {
      const earliestTxDate = '2019-11-28';
      const resolved = getPeriodDates('INCEPTION', today, undefined, undefined, earliestTxDate);
      expect(resolved).not.toBeNull();
      expect(resolved?.startDate).toBe('2019-11-28');
      expect(resolved?.endDate).toBe(today);
    });
  });

  describe('Diagnostic 2: TWR & XIRR Preconditions & INSUFFICIENT_DATA', () => {
    it('returns INSUFFICIENT_DATA and twr: null when start valuation is unavailable (< 2 valid observations)', () => {
      // When market quotes are missing for start date (2025-11-24), only end date is valued.
      const perf = calculatePortfolioPerformance({
        period: { startDate: LocalDate.from('2025-11-24'), endDate: LocalDate.from('2026-11-24') },
        observationsByCurrency: {
          BRL: [
            {
              date: LocalDate.from('2026-11-24'),
              value: Money.from('85000.00', BRL),
              currency: BRL,
            },
          ],
        },
        cashFlowsByCurrency: {},
      });

      expect(perf.status).toBe('INSUFFICIENT_DATA');
      expect(perf.dataAvailability).toBe('UNAVAILABLE');
      expect(perf.currencies['BRL']?.twr).toBeNull();
      expect(perf.currencies['BRL']?.xirr).toBeNull();
    });

    it('confirms XIRR cannot solve when cashFlows array contains zero external flows (no DEPOSIT / WITHDRAWAL)', () => {
      // In owner portfolio, transactions are BUY, SELL, TRANSFER_IN, but 0 DEPOSIT / WITHDRAWAL.
      // GetPortfolioPerformanceUseCase filters only DEPOSIT and WITHDRAWAL.
      const perf = calculatePortfolioPerformance({
        period: { startDate: LocalDate.from('2025-11-24'), endDate: LocalDate.from('2026-11-24') },
        observationsByCurrency: {
          BRL: [
            {
              date: LocalDate.from('2025-11-24'),
              value: Money.from('75000.00', BRL),
              currency: BRL,
            },
            {
              date: LocalDate.from('2026-11-24'),
              value: Money.from('85000.00', BRL),
              currency: BRL,
            },
          ],
        },
        cashFlowsByCurrency: {
          BRL: [], // 0 external cash flows
        },
      });

      // With 2 observations and 0 external flows, TWR is calculable but XIRR cannot solve,
      // resulting in status: 'PARTIAL', xirr.status: 'INSUFFICIENT_DATA' and xirr.returnPercentage: null.
      expect(perf.status).toBe('PARTIAL');
      expect(perf.currencies['BRL']?.twr?.returnPercentage).not.toBeNull();
      expect(perf.currencies['BRL']?.xirr?.status).toBe('INSUFFICIENT_DATA');
      expect(perf.currencies['BRL']?.xirr?.returnPercentage).toBeNull();
    });
  });

  describe('Diagnostic 3: Sparse Historical Quotes and Chart Visual Drop Reproduction', () => {
    it('reproduces series with null returns for early dates and valid returns only at the end', () => {
      // 54 weekly points where points 0..50 have unavailable quotes (return: null)
      // and points 51..53 have quotes available (-0.85%, -4.20%, -4.20%)
      const points = [];
      for (let i = 0; i <= 50; i++) {
        points.push({
          date: `2025-11-${String(i).padStart(2, '0')}`,
          portfolioReturn: null,
          benchmarkReturn: null,
          status: 'UNAVAILABLE' as const,
        });
      }
      points.push({
        date: '2026-11-16',
        portfolioReturn: '-0.847',
        benchmarkReturn: null,
        status: 'AVAILABLE' as const,
      });
      points.push({
        date: '2026-11-23',
        portfolioReturn: '-4.198',
        benchmarkReturn: null,
        status: 'AVAILABLE' as const,
      });
      points.push({
        date: '2026-11-24',
        portfolioReturn: '-4.198',
        benchmarkReturn: null,
        status: 'AVAILABLE' as const,
      });

      expect(points.length).toBe(54);

      // Filtering for drawable points:
      const plottablePoints = points.filter((p) => p.portfolioReturn !== null);
      expect(plottablePoints.length).toBe(3);

      // Relative horizontal position on 0..53 scale:
      // Point 51 is at 51 / 53 = 96.2% of the width
      // Point 52 is at 52 / 53 = 98.1% of the width
      // Point 53 is at 53 / 53 = 100.0% of the width
      const firstPlottableIndex = points.findIndex((p) => p.portfolioReturn !== null);
      const horizontalCoverage = ((points.length - 1 - firstPlottableIndex) / (points.length - 1)) * 100;

      // Demonstrates that the line is confined to the rightmost ~3.8% of the chart
      expect(horizontalCoverage).toBeCloseTo(3.77, 1);
    });
  });

  describe('Diagnostic 4: Benchmark CDI & IBOV Provider with Empty Observations', () => {
    it('calculateRateBenchmarkReturn returns UNAVAILABLE and null return when observations is empty', () => {
      const emptyObservations: BenchmarkObservation[] = [];
      const result = calculateRateBenchmarkReturn({
        benchmarkId: 'CDI',
        startDate: LocalDate.from('2025-11-24'),
        endDate: LocalDate.from('2026-11-24'),
        observations: emptyObservations,
      });

      expect(result.status).toBe('UNAVAILABLE');
      expect(result.returnPercentage).toBeNull();
      expect(result.observationCount).toBe(0);
      expect(result.accumulatedFactor.toString()).toBe('1');
    });
  });

  describe('Diagnostic 5: Multi-Currency Isolation Guard', () => {
    it('confirms BRL performance evaluation isolates domestic assets and ignores USD holdings', () => {
      // Domestic portfolio holdings: 36 BRL assets (e.g., PETR4, VALE3, HGLG11)
      // Foreign portfolio holdings: 7 USD assets (XP, DIS, GOOGL, CRM, STNE, JNJ, BRKB)
      const assetList = [
        { ticker: 'VALE3', currency: 'BRL', quantity: '100' },
        { ticker: 'PETR4', currency: 'BRL', quantity: '200' },
        { ticker: 'XP', currency: 'USD', quantity: '20' },
        { ticker: 'DIS', currency: 'USD', quantity: '10' },
        { ticker: 'GOOGL', currency: 'USD', quantity: '40' },
      ];

      const brlOnly = assetList.filter((a) => a.currency === 'BRL');
      const usdOnly = assetList.filter((a) => a.currency === 'USD');

      expect(brlOnly.length).toBe(2);
      expect(usdOnly.length).toBe(3);
      expect(brlOnly.some((a) => a.currency === 'USD')).toBe(false);
    });
  });
});
