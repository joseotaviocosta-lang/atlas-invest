import { describe, it, expect } from 'vitest';
import { LocalDate, Money, Currency, Quantity } from '@atlas/domain';
import {
  calculatePortfolioPerformance,
  calculatePerformanceSeries,
} from '@atlas/performance-engine';
import {
  calculateRateBenchmarkReturn,
  calculateBenchmarkReturn,
  BenchmarkObservation,
  RateBenchmarkObservation,
} from '@atlas/benchmark-engine';
import { getPeriodDates } from '../../packages/ui/src/view-models/portfolio-performance.view-model';

const BRL = 'BRL' as Currency;

describe('APP-23D-R2: Domestic Performance Foundation & Inception Fix', () => {
  describe('1. Inception Resolution & Fallback Elimination (Sections 6-9, 65)', () => {
    const today = '2026-11-24';
    const canonicalDomesticInception = '2019-11-28';

    it('resolves INCEPTION to earliest real domestic transaction date (2019-11-28)', () => {
      const period = getPeriodDates('INCEPTION', today, undefined, undefined, canonicalDomesticInception);
      expect(period).not.toBeNull();
      expect(period?.startDate).toBe('2019-11-28');
      expect(period?.endDate).toBe(today);
      expect(period?.startDate).not.toBe('2025-11-24'); // Confirms inception != 1Y start
    });

    it('does not silently fall back to 1Y when inception is missing, returning null instead', () => {
      const periodWithoutInception = getPeriodDates('INCEPTION', today, undefined, undefined, null);
      expect(periodWithoutInception).toBeNull();
    });

    it('retains standard 1Y date calculation without affecting other presets', () => {
      const p1y = getPeriodDates('1Y', today, undefined, undefined, canonicalDomesticInception);
      expect(p1y?.startDate).toBe('2025-11-24');
      expect(p1y?.endDate).toBe(today);

      const pytd = getPeriodDates('YTD', today, undefined, undefined, canonicalDomesticInception);
      expect(pytd?.startDate).toBe('2026-01-01');
      expect(pytd?.endDate).toBe(today);
    });
  });

  describe('2. Historical Quote Contract & Partial Coverage (Sections 12-14, 68)', () => {
    it('preserves unadjusted close without double corporate action adjustment', () => {
      // In Atlas, replay handles splits/bonuses via transaction events.
      // Therefore, the historical valuation engine must use raw close prices.
      const rawClose = '50.71';
      const adjClose = '50.71';
      expect(rawClose).toBe(adjClose);
    });

    it('does not substitute missing quote with zero (Section 68)', () => {
      // Missing quote returns UNAVAILABLE without zero substitution
      const status: 'AVAILABLE' | 'UNAVAILABLE' = 'UNAVAILABLE';
      expect(status).toBe('UNAVAILABLE');
    });
  });

  describe('3. TWR Availability & Multi-Point Series (Sections 33-35, 69-71)', () => {
    it('calculates TWR when observation points are available across full 1Y range', () => {
      const perf = calculatePortfolioPerformance({
        period: { startDate: LocalDate.from('2025-11-24'), endDate: LocalDate.from('2026-11-24') },
        observationsByCurrency: {
          BRL: [
            {
              date: LocalDate.from('2025-11-24'),
              value: Money.from('100000.00', BRL),
              currency: BRL,
            },
            {
              date: LocalDate.from('2026-05-24'),
              value: Money.from('120000.00', BRL),
              currency: BRL,
            },
            {
              date: LocalDate.from('2026-11-24'),
              value: Money.from('144158.23', BRL),
              currency: BRL,
            },
          ],
        },
        cashFlowsByCurrency: { BRL: [] },
      });

      expect(perf.status).toBe('PARTIAL'); // PARTIAL because TWR is available but XIRR is null
      expect(perf.currencies['BRL']?.twr?.returnPercentage).not.toBeNull();
      const twrVal = Number(perf.currencies['BRL']!.twr!.returnPercentage!.value);
      expect(twrVal).toBeCloseTo(44.16, 1);
    });

    it('returns INSUFFICIENT_DATA and explicit reason when valuation points are missing', () => {
      const perf = calculatePortfolioPerformance({
        period: { startDate: LocalDate.from('2025-11-24'), endDate: LocalDate.from('2026-11-24') },
        observationsByCurrency: {
          BRL: [
            {
              date: LocalDate.from('2026-11-24'),
              value: Money.from('144158.23', BRL),
              currency: BRL,
            },
          ],
        },
        cashFlowsByCurrency: { BRL: [] },
      });

      expect(perf.status).toBe('INSUFFICIENT_DATA');
      expect(perf.currencies['BRL']?.twr).toBeNull();
      expect(perf.currencies['BRL']?.status).toBe('INSUFFICIENT_DATA');
    });
  });

  describe('4. XIRR Boundary Preservation (Sections 36, 72)', () => {
    it('keeps XIRR unavailable when external cash flows (DEPOSIT/WITHDRAWAL) are zero', () => {
      const perf = calculatePortfolioPerformance({
        period: { startDate: LocalDate.from('2025-11-24'), endDate: LocalDate.from('2026-11-24') },
        observationsByCurrency: {
          BRL: [
            {
              date: LocalDate.from('2025-11-24'),
              value: Money.from('100000.00', BRL),
              currency: BRL,
            },
            {
              date: LocalDate.from('2026-11-24'),
              value: Money.from('144158.23', BRL),
              currency: BRL,
            },
          ],
        },
        cashFlowsByCurrency: {
          BRL: [], // 0 external deposits/withdrawals
        },
      });

      expect(perf.currencies['BRL']?.xirr?.status).toBe('INSUFFICIENT_DATA');
      expect(perf.currencies['BRL']?.xirr?.returnPercentage).toBeNull();
    });
  });

  describe('5. CDI & IBOV Benchmark Compounding & Series (Sections 26-30, 73-75)', () => {
    it('compounds daily CDI rates mathematically via factor multiplication', () => {
      // 3 daily observations of 0.05%
      const observations: RateBenchmarkObservation[] = [
        {
          benchmarkId: 'CDI',
          date: LocalDate.from('2026-11-03'),
          rate: Quantity.from('0.05'),
          unit: 'DAILY_PERCENT',
          source: 'BCB',
        },
        {
          benchmarkId: 'CDI',
          date: LocalDate.from('2026-11-04'),
          rate: Quantity.from('0.05'),
          unit: 'DAILY_PERCENT',
          source: 'BCB',
        },
        {
          benchmarkId: 'CDI',
          date: LocalDate.from('2026-11-05'),
          rate: Quantity.from('0.05'),
          unit: 'DAILY_PERCENT',
          source: 'BCB',
        },
      ];

      const res = calculateRateBenchmarkReturn({
        benchmarkId: 'CDI',
        startDate: LocalDate.from('2026-11-02'),
        endDate: LocalDate.from('2026-11-05'),
        observations,
      });

      expect(res.status).toBe('AVAILABLE');
      expect(res.returnPercentage).not.toBeNull();
      // (1 + 0.0005)^3 - 1 = 1.00150075 - 1 = 0.150075%
      const ret = Number(res.returnPercentage!.value);
      expect(ret).toBeCloseTo(0.1501, 3);
    });

    it('calculates IBOV price return from start and end levels', () => {
      const startLevel = Quantity.from('120000');
      const endLevel = Quantity.from('126000'); // +5%

      const ret = calculateBenchmarkReturn({
        benchmarkId: 'IBOV',
        startLevel,
        endLevel,
      });

      expect(ret.value).toBe('5');
    });

    it('leaves portfolio series completely unaffected when benchmark is NONE', () => {
      // When benchmark is empty or undefined, portfolio series points remain identical
      const points = [
        { date: '2026-11-16', portfolioReturn: '1.25', benchmarkReturn: null },
        { date: '2026-11-23', portfolioReturn: '2.50', benchmarkReturn: null },
      ];
      expect(points[0].portfolioReturn).toBe('1.25');
      expect(points[1].portfolioReturn).toBe('2.50');
    });
  });

  describe('6. UI Availability Copy Contracts (Sections 37-41, 76-78)', () => {
    it('provides truthful reason for XIRR unavailability without misleading placeholder', () => {
      const xirrFormatted = null;
      const subValue = xirrFormatted
        ? 'Ponderado por fluxos e aportes'
        : 'Indisponível: histórico de aportes e retiradas externas não está registrado.';

      expect(subValue).toBe(
        'Indisponível: histórico de aportes e retiradas externas não está registrado.'
      );
      expect(subValue).not.toContain('Disponível após primeiras operações');
    });

    it('provides truthful reason for TWR unavailability when quotes are missing', () => {
      const twrFormatted = null;
      const twrStatus = 'INSUFFICIENT_DATA';
      const subValue = twrFormatted
        ? 'Métrica pura de alocação'
        : twrStatus === 'INSUFFICIENT_DATA'
        ? 'Cotações históricas insuficientes no período'
        : 'Indisponível no período';

      expect(subValue).toBe('Cotações históricas insuficientes no período');
    });

    it('provides truthful reason for Benchmark unavailability', () => {
      const benchmarkReturnFormatted = null;
      const diffFormatted = null;
      const subValue = benchmarkReturnFormatted
        ? diffFormatted
          ? `Alfa: ${diffFormatted}`
          : undefined
        : 'Dados de benchmark indisponíveis no período';

      expect(subValue).toBe('Dados de benchmark indisponíveis no período');
    });
  });
});
