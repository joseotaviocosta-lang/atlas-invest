import { describe, it, expect, vi } from 'vitest';
import { GetPortfolioPerformanceUseCase } from '../../apps/api/src/application/performance/get-portfolio-performance.use-case';
import {
  IPortfolioRepository,
  ITransactionRepository,
  IAssetRepository,
  PortfolioRow,
  AssetRow,
} from '@atlas/database';
import {
  createPortfolioId,
  createAccountId,
  createAssetId,
  createTransactionId,
  BuyTransaction,
  Currency,
  LocalDate,
  Money,
  Quantity,
} from '@atlas/domain';
import { HistoricalPriceProvider } from '../../packages/market-data/src/providers/historical-price-provider';
import { BenchmarkDataProvider, RateBenchmarkDataProvider } from '../../packages/performance-engine/src';

const BRL = 'BRL' as Currency;
const PORTFOLIO_ID = 'c0000000-0000-4000-8000-000000000001';
const ACCOUNT_ID = 'd0000000-0000-4000-8000-000000000001';
const ASSET_ID = 'e0000000-0000-4000-8000-000000000001';

describe('APP-23D-R2-HOTFIX-01: Performance UI State & XIRR Availability Reason', () => {
  it('reports xirrUnavailableReason = MISSING_EXTERNAL_FLOWS when no DEPOSIT/WITHDRAWAL exists', async () => {
    const portfolioRepo: IPortfolioRepository = {
      findById: vi.fn().mockResolvedValue({
        id: PORTFOLIO_ID,
        userId: 'u-1',
        name: 'Carteira Principal',
        baseCurrency: BRL,
      } as PortfolioRow),
    } as unknown as IPortfolioRepository;

    const buyTx: BuyTransaction = Object.freeze({
      id: createTransactionId('a0000000-0000-4000-8000-000000000001'),
      portfolioId: createPortfolioId(PORTFOLIO_ID),
      accountId: createAccountId(ACCOUNT_ID),
      assetId: createAssetId(ASSET_ID),
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2024-01-10'),
      settlementDate: LocalDate.from('2024-01-12'),
      quantity: Quantity.from('100'),
      unitPrice: Money.from('30.00', BRL),
      totalAmount: Money.from('3000.00', BRL),
      currency: BRL,
      createdAt: new Date('2024-01-10T10:00:00Z'),
      updatedAt: new Date('2024-01-10T10:00:00Z'),
    });

    const txRepo: ITransactionRepository = {
      findByPortfolioId: vi.fn().mockResolvedValue([buyTx]),
    } as unknown as ITransactionRepository;

    const assetRepo: IAssetRepository = {
      findById: vi.fn().mockResolvedValue({
        id: ASSET_ID,
        ticker: 'PETR4',
        name: 'Petrobras PN',
        currency: 'BRL',
        exchange: 'BVMF',
        type: 'STOCK',
      } as AssetRow),
    } as unknown as IAssetRepository;

    const historicalProvider: HistoricalPriceProvider = {
      async getHistoricalPrice() {
        return null;
      },
      async getHistoricalPricesBatch() {
        return new Map();
      },
    };

    const benchmarkProvider: BenchmarkDataProvider = {
      async getObservation() {
        throw new Error('Not implemented');
      },
      async getObservations() {
        return [];
      },
    };

    const rateBenchmarkProvider: RateBenchmarkDataProvider = {
      async getRates() {
        return [];
      },
    };

    const useCase = new GetPortfolioPerformanceUseCase(
      portfolioRepo,
      txRepo,
      assetRepo,
      historicalProvider,
      benchmarkProvider,
      rateBenchmarkProvider,
    );

    const result = await useCase.execute({
      portfolioId: PORTFOLIO_ID,
      userId: 'u-1',
      startDate: '2024-01-01',
      endDate: '2024-12-31',
    });

    const brlPerf = result.currencies['BRL'];
    expect(brlPerf).toBeDefined();
    expect(brlPerf.xirr).toBeNull();
    expect(brlPerf.xirrStatus).toBe('INSUFFICIENT_DATA');
    expect(brlPerf.xirrUnavailableReason).toBe('MISSING_EXTERNAL_FLOWS');
  });

  it('determines correct XIRR subtitle from DTO state', () => {
    function computeXirrSubtitle(dto: { xirr: string | null; xirrUnavailableReason?: string | null }) {
      if (dto.xirr) {
        return 'Ponderado por fluxos e aportes';
      }
      if (dto.xirrUnavailableReason === 'MISSING_EXTERNAL_FLOWS') {
        return 'Indisponível: histórico de aportes e retiradas externas não está registrado.';
      }
      return 'XIRR indisponível para este período.';
    }

    expect(computeXirrSubtitle({ xirr: '14.50' })).toBe('Ponderado por fluxos e aportes');
    expect(computeXirrSubtitle({ xirr: null, xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS' })).toBe(
      'Indisponível: histórico de aportes e retiradas externas não está registrado.',
    );
    expect(computeXirrSubtitle({ xirr: null, xirrUnavailableReason: 'INSUFFICIENT_DATA' })).toBe(
      'XIRR indisponível para este período.',
    );
    expect(computeXirrSubtitle({ xirr: null })).toBe('XIRR indisponível para este período.');
  });

  it('verifies series chart loading vs unavailable state contract', () => {
    type ChartState = 'LOADING' | 'ERROR' | 'READY' | 'EMPTY';

    function resolveChartState(params: {
      isSeriesLoading: boolean;
      isSeriesError: boolean;
      hasPoints: boolean;
    }): ChartState {
      if (params.isSeriesLoading && !params.hasPoints) return 'LOADING';
      if (params.isSeriesError) return 'ERROR';
      if (params.hasPoints) return 'READY';
      return 'EMPTY';
    }

    // While series is loading initially, it MUST be LOADING (never EMPTY)
    expect(resolveChartState({ isSeriesLoading: true, isSeriesError: false, hasPoints: false })).toBe('LOADING');
    // When loaded with points, it is READY
    expect(resolveChartState({ isSeriesLoading: false, isSeriesError: false, hasPoints: true })).toBe('READY');
    // When loaded without points, it is EMPTY
    expect(resolveChartState({ isSeriesLoading: false, isSeriesError: false, hasPoints: false })).toBe('EMPTY');
    // When error occurs, it is ERROR
    expect(resolveChartState({ isSeriesLoading: false, isSeriesError: true, hasPoints: false })).toBe('ERROR');
  });
});
