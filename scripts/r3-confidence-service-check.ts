/* eslint-disable no-console */
/**
 * APP-23D-R3 — read-only check of the production confidence service against
 * the real owner ledger/quotes, using the same context builder as the series
 * endpoint. Performs no writes.
 */
import { PrismaClient } from '@prisma/client';
import { Currency, LocalDate } from '@atlas/domain';
import {
  AssetRepository,
  PrismaMarketQuoteRepository,
  TransactionRepository,
} from '@atlas/database';
import {
  calculatePerformanceSeries,
  resolveSeriesGranularity,
  selectDisplayDates,
} from '@atlas/performance-engine';
import {
  PerformanceCalculationContextBuilder,
  clampPeriodToInception,
} from '../apps/api/src/application/performance/performance-calculation-context';
import { PersistedHistoricalMarketDataProvider } from '../apps/api/src/market-data/persisted-historical-market-data.provider';
import { PerformanceConfidenceService } from '../apps/api/src/application/performance/performance-confidence.service';
import {
  getPeriodDates,
  getTodayLocalDateString,
  PerformancePeriodPreset,
} from '@atlas/ui';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const txRepo = new TransactionRepository(prisma);
const assetRepo = new AssetRepository(prisma);
const quoteRepo = new PrismaMarketQuoteRepository(prisma);
const provider = new PersistedHistoricalMarketDataProvider(quoteRepo);
const service = new PerformanceConfidenceService(assetRepo, provider);
const PRESETS: PerformancePeriodPreset[] = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];

async function main(): Promise<void> {
  const today = getTodayLocalDateString();
  const transactions = await txRepo.findByPortfolioId(PORTFOLIO_ID);
  const brl = transactions.filter((t) => t.currency === 'BRL');
  const inceptionDate = [...brl]
    .sort((a, b) => a.tradeDate.compare(b.tradeDate))[0]!
    .tradeDate.toString();
  console.log('today =', today, ' inceptionDate =', inceptionDate);

  const contextBuilder = new PerformanceCalculationContextBuilder(txRepo, assetRepo, provider);

  for (const preset of PRESETS) {
    const period = getPeriodDates(preset, today, undefined, undefined, inceptionDate);
    if (!period) continue;
    const clamped = clampPeriodToInception(
      transactions,
      LocalDate.from(period.startDate),
      LocalDate.from(period.endDate),
    );
    const { effectiveStart, effectiveEnd } = clamped;
    const granularity = resolveSeriesGranularity({
      startDate: effectiveStart,
      endDate: effectiveEnd,
      requested: 'AUTO',
    });
    const displayDates = selectDisplayDates({
      startDate: effectiveStart,
      endDate: effectiveEnd,
      granularity,
    });
    const flowDates = transactions
      .filter((t) => t.type === 'DEPOSIT' || t.type === 'WITHDRAWAL')
      .map((t) => t.tradeDate)
      .filter((d) => d.compare(effectiveStart) >= 0 && d.compare(effectiveEnd) <= 0);
    const calcKeys = new Set([...displayDates.map((d) => d.toString()), ...flowDates.map((d) => d.toString())]);
    const calcDates = Array.from(calcKeys)
      .map((s) => LocalDate.from(s))
      .sort((a, b) => a.compare(b));

    const context = await contextBuilder.build({
      portfolioId: PORTFOLIO_ID,
      transactions,
      start: effectiveStart,
      end: effectiveEnd,
      calcDates,
    });
    const ctx = context.perCurrency.find((c) => c.currency === 'BRL');
    if (!ctx) continue;

    const series = calculatePerformanceSeries({
      observations: ctx.observations as never,
      cashFlows: ctx.cashFlows as never,
      period: { startDate: effectiveStart, endDate: effectiveEnd },
      currency: 'BRL' as Currency,
      displayDates,
      granularity,
      availabilityByDate: ctx.availabilityByDate,
    });

    const coverageDates = Object.keys(ctx.availabilityByDate);
    const toStatus = (v: string | undefined): 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE' =>
      v === 'AVAILABLE' ? 'COMPLETE' : v === 'PARTIAL' ? 'PARTIAL' : 'UNAVAILABLE';
    const lastPoint = series.points[series.points.length - 1];
    const confidence = await service.derive({
      portfolioId: PORTFOLIO_ID,
      transactions,
      start: effectiveStart,
      end: effectiveEnd,
      currency: 'BRL' as Currency,
      isInception: effectiveStart.toString() === inceptionDate,
      coverage: {
        totalDates: coverageDates.length,
        partialDates: coverageDates.filter((d) => ctx.availabilityByDate[d] === 'PARTIAL'),
        unavailableDates: coverageDates.filter((d) => ctx.availabilityByDate[d] === 'UNAVAILABLE'),
        openingStatus: toStatus(ctx.availabilityByDate[effectiveStart.toString()]),
        endingStatus: toStatus(ctx.availabilityByDate[effectiveEnd.toString()]),
      },
      twrValue: lastPoint?.cumulativeReturn?.value ?? null,
    });

    const fmt = (c: { status: string; gaps: readonly { code: string; severity: string }[] }): string =>
      `${c.status} [${c.gaps.map((g) => `${g.code}:${g.severity}`).join(', ')}]`;
    console.log(`\n### ${preset} (${effectiveStart.toString()} -> ${effectiveEnd.toString()}) points=${series.points.length}`);
    console.log('  twr =', lastPoint?.cumulativeReturn?.value ?? null);
    console.log('  twrConfidence =', fmt(confidence.twr));
    console.log('  seriesConfidence =', fmt(confidence.series));
    console.log('  openingConfidence =', fmt(confidence.opening));
    console.log(
      '  gap detail =',
      JSON.stringify(confidence.gaps.map((g) => ({ code: g.code, severity: g.severity, from: g.fromDate, to: g.toDate, assets: g.affectedTickers, impacts: g.impacts }))),
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
