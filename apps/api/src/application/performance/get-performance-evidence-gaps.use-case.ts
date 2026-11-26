import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { IPortfolioRepository, ITransactionRepository, IAssetRepository } from '@atlas/database';
import { Currency, LocalDate } from '@atlas/domain';
import { HistoricalMarketDataProvider } from '@atlas/market-data';
import { PORTFOLIO_REPOSITORY, TRANSACTION_REPOSITORY, ASSET_REPOSITORY } from '../../database/tokens';
import { HISTORICAL_MARKET_DATA_PROVIDER } from '../../market-data/tokens';
import { PerformanceConfidenceService } from './performance-confidence.service';
import { PortfolioLedgerService } from '../portfolios/portfolio-ledger.service';
import { HistoricalValuationBuilder } from './historical-valuation.builder';
import { clampPeriodToInception } from './performance-calculation-context';
import {
  buildPerformanceEvidenceGaps,
  PerformanceEvidencePreset,
  PerformancePresetGaps,
} from './performance-evidence-gap';
import { PortfolioPerformanceEvidenceGapsReadModel } from './evidence-gaps-read-models';

const PRESETS: PerformanceEvidencePreset[] = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];
const EVIDENCE_GAPS_CACHE_TTL_MS = 60_000;
const EVIDENCE_GAPS_CACHE_MAX_ENTRIES = 16;

function todayCivil(): LocalDate {
  const now = new Date();
  return LocalDate.fromParts(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function subtractMonths(date: LocalDate, months: number): LocalDate {
  let year = date.year;
  let month = date.month - months;
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  const day = Math.min(date.day, lastDayOfMonth(year, month));
  return LocalDate.fromParts(year, month, day);
}

function subtractYears(date: LocalDate, years: number): LocalDate {
  const year = date.year - years;
  const day = Math.min(date.day, lastDayOfMonth(year, date.month));
  return LocalDate.fromParts(year, date.month, day);
}

function resolvePresetPeriod(
  preset: PerformanceEvidencePreset,
  today: LocalDate,
  inception: LocalDate,
): { start: LocalDate; end: LocalDate } {
  switch (preset) {
    case '1M':
      return { start: subtractMonths(today, 1), end: today };
    case '3M':
      return { start: subtractMonths(today, 3), end: today };
    case '6M':
      return { start: subtractMonths(today, 6), end: today };
    case 'YTD':
      return { start: LocalDate.fromParts(today.year, 1, 1), end: today };
    case '1Y':
      return { start: subtractYears(today, 1), end: today };
    case 'INCEPTION':
    default:
      return { start: inception, end: today };
  }
}

const EMPTY_SUMMARY = {
  open: 0,
  blocking: 0,
  warning: 0,
  info: 0,
  evidencePending: 0,
  affectedAssets: 0,
  affectedPeriods: 0,
};

@Injectable()
export class GetPerformanceEvidenceGapsUseCase {
  private readonly cache = new Map<
    string,
    { expiresAt: number; data: PortfolioPerformanceEvidenceGapsReadModel }
  >();

  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(HISTORICAL_MARKET_DATA_PROVIDER)
    private readonly historicalProvider: HistoricalMarketDataProvider,
    @Inject(PerformanceConfidenceService)
    private readonly performanceConfidenceService: PerformanceConfidenceService,
    @Optional()
    @Inject(PortfolioLedgerService)
    private readonly ledger?: PortfolioLedgerService,
  ) {}

  async execute(params: {
    portfolioId: string;
    userId: string;
  }): Promise<PortfolioPerformanceEvidenceGapsReadModel> {
    const portfolio = await this.portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      // Anti-enumeration: inaccessible portfolios are indistinguishable from missing.
      throw new NotFoundException({
        message: `Portfolio with id '${params.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    const today = todayCivil();
    const ledger = this.ledger
      ? await this.ledger.load({ portfolioId: params.portfolioId })
      : {
          transactions: await this.transactionRepository.findByPortfolioId(params.portfolioId),
          syntheticTransactionIds: new Set<string>(),
          applied: [] as Array<{
            eventId: string;
            assetId: string;
            declaredTotalCost: string;
            acquisitionDate: string;
            evidenceStrength: string | null;
            documentaryStatus: string | null;
            policyVersion: string | null;
            recordedAt: string | null;
          }>,
          reconstructionDigest: 'none',
        };
    const cacheKey = `${params.portfolioId}|${today.toString()}|${ledger.reconstructionDigest}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.data;

    const transactions = ledger.transactions;
    const domestic = transactions.filter((tx) => tx.currency === 'BRL');
    if (domestic.length === 0) {
      return { portfolioId: params.portfolioId, summary: { ...EMPTY_SUMMARY }, gaps: [] };
    }
    const inception = [...domestic]
      .sort((a, b) => a.tradeDate.compare(b.tradeDate))[0]!
      .tradeDate;

    const periods = PRESETS.map((preset) => {
      const raw = resolvePresetPeriod(preset, today, inception);
      const clamped = clampPeriodToInception(transactions, raw.start, raw.end);
      return { preset, start: clamped.effectiveStart, end: clamped.effectiveEnd };
    });

    const uniqueDates = new Map<string, LocalDate>();
    for (const period of periods) {
      uniqueDates.set(period.start.toString(), period.start);
      uniqueDates.set(period.end.toString(), period.end);
    }
    const valuationDates = [...uniqueDates.values()].sort((a, b) => a.compare(b));
    const builder = new HistoricalValuationBuilder(
      this.transactionRepository,
      this.assetRepository,
      this.historicalProvider,
    );
    const valuations = await builder.buildObservations({
      portfolioId: params.portfolioId,
      dates: valuationDates,
      currency: 'BRL' as Currency,
    });
    const statusByDate = new Map<string, 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE'>();
    for (const valuation of valuations) {
      statusByDate.set(valuation.date.toString(), valuation.status);
    }

    // The six derivations are independent reads. Run them concurrently; the
    // service's anomaly scan is single-flight, so this does not multiply the
    // expensive history walk.
    const perPreset: PerformancePresetGaps[] = await Promise.all(
      periods.map(async (period) => {
        const startKey = period.start.toString();
        const endKey = period.end.toString();
        const openingStatus = statusByDate.get(startKey) ?? 'UNAVAILABLE';
        const endingStatus = statusByDate.get(endKey) ?? 'UNAVAILABLE';
        const periodDates = Array.from(new Set([startKey, endKey]));
        const partialDates = periodDates.filter((date) => statusByDate.get(date) === 'PARTIAL');
        const unavailableDates = periodDates.filter(
          (date) => statusByDate.get(date) === 'UNAVAILABLE',
        );
        const twrAvailable = openingStatus !== 'UNAVAILABLE' && endingStatus !== 'UNAVAILABLE';

        const confidence = await this.performanceConfidenceService.derive({
          portfolioId: params.portfolioId,
          transactions,
          start: period.start,
          end: period.end,
          currency: 'BRL' as Currency,
          isInception: startKey === inception.toString(),
          reconstruction: {
            syntheticTransactionIds: ledger.syntheticTransactionIds,
          },
          coverage: {
            totalDates: periodDates.length,
            partialDates,
            unavailableDates,
            openingStatus,
            endingStatus,
          },
          // The workbench consumes the gap derivation, not the TWR value. The
          // sentinel only communicates that the summary TWR is calculable.
          twrValue: twrAvailable ? 'period-available' : null,
        });
        return { preset: period.preset, gaps: confidence.gaps };
      }),
    );

    const result = buildPerformanceEvidenceGaps(perPreset);
    const byAsset = new Map(
      ledger.applied.map((item) => [item.assetId, item] as const),
    );
    const gaps = result.gaps.map((gap) => {
      const applied = gap.affectedAssetIds
        .map((assetId) => byAsset.get(assetId) ?? null)
        .find((item): item is NonNullable<typeof item> => item !== null);
      if (!applied || gap.code !== 'TRANSFER_IN_COST_INCOMPLETE') return gap;
      return {
        ...gap,
        reconstruction: {
          eventId: applied.eventId,
          appliedCost: applied.declaredTotalCost,
          acquisitionDate: applied.acquisitionDate,
          evidenceStrength: applied.evidenceStrength ?? 'OWNER_DECLARATION_ONLY',
          documentaryStatus: applied.documentaryStatus ?? 'PRIMARY_DOCUMENT_ABSENT',
          policyVersion: applied.policyVersion ?? 'OWNER_DECLARATION_COST_POLICY_V1',
          recordedAt: applied.recordedAt ?? '',
        },
      };
    });
    const data: PortfolioPerformanceEvidenceGapsReadModel = {
      portfolioId: params.portfolioId,
      summary: result.summary,
      gaps,
    };

    this.cache.set(cacheKey, { expiresAt: now + EVIDENCE_GAPS_CACHE_TTL_MS, data });
    if (this.cache.size > EVIDENCE_GAPS_CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    return data;
  }
}

