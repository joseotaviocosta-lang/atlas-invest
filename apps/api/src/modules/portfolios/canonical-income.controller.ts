import { Body, Controller, Get, Header, HttpCode, HttpStatus, Inject, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { IncomeEventType, ProductIncomeStatus } from '@atlas/income-engine';
import {
  GetCanonicalIncomeUseCase,
  type IncomeAnalyticsParams,
  type IncomeAnalyticsPreset,
} from '../../application/portfolios/get-canonical-income.use-case';
import { UUIDParamPipe } from '../../common/pipes';
import { AuthenticatedPrincipal, CurrentPrincipal } from '../../auth';

/**
 * APP-26B — Canonical Income Read Models (Strictly Read-Only).
 *
 * Exposes:
 * - GET /api/v1/portfolios/:portfolioId/income/summary
 * - GET /api/v1/portfolios/:portfolioId/income/monthly
 * - GET /api/v1/portfolios/:portfolioId/income/upcoming
 * - GET /api/v1/portfolios/:portfolioId/income/history
 */
@ApiTags('PortfolioIncome')
@ApiBearerAuth()
@Controller('api/v1/portfolios/:portfolioId/income')
export class CanonicalIncomeController {
  constructor(
    @Inject(GetCanonicalIncomeUseCase)
    private readonly canonicalIncome: GetCanonicalIncomeUseCase,
  ) {}

  @Get('summary')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get canonical income summary (received vs provisioned, YTD, TTM, data quality)',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({ name: 'currency', required: false, description: 'Currency scope (default BRL)' })
  @ApiQuery({ name: 'referenceDate', required: false, description: 'Reference date YYYY-MM-DD' })
  @ApiQuery({ name: 'accountId', required: false, description: 'Optional account UUID filter' })
  @ApiResponse({ status: 200, description: 'Canonical income summary' })
  async getSummary(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('accountId') accountId?: string,
  ) {
    const agg = await this.canonicalIncome.getAggregation({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      accountId,
    });
    return {
      data: {
        engineVersion: agg.engineVersion,
        referenceDate: agg.referenceDate,
        scopeCurrency: agg.scopeCurrency,
        excludedForeignEventsCount: agg.excludedForeignEventsCount,
        excludedCurrencies: agg.excludedCurrencies,
        receivableBalance: agg.receivableBalance,
        ...agg.summary,
        annualSummary: agg.annualSummary,
        comparatives: agg.comparatives,
        topContributors: agg.topContributors,
        byIncomeType: agg.byIncomeType,
      },
    };
  }

  @Get('monthly')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get canonical monthly income series (Jan-Dec) with received vs provisioned',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({ name: 'year', required: false, description: 'Calendar year YYYY' })
  @ApiQuery({ name: 'currency', required: false, description: 'Currency scope (default BRL)' })
  @ApiQuery({ name: 'referenceDate', required: false, description: 'Reference date YYYY-MM-DD' })
  @ApiQuery({ name: 'accountId', required: false, description: 'Optional account UUID filter' })
  @ApiResponse({ status: 200, description: 'Monthly income series' })
  async getMonthly(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('year') yearRaw?: string,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('accountId') accountId?: string,
  ) {
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined;
    const agg = await this.canonicalIncome.getAggregation({
      portfolioId,
      userId: principal.userId,
      year: Number.isFinite(year) ? year : undefined,
      currency,
      referenceDate,
      accountId,
    });
    return {
      data: {
        engineVersion: agg.engineVersion,
        referenceDate: agg.referenceDate,
        scopeCurrency: agg.scopeCurrency,
        year: agg.monthlySeries[0]?.year ?? agg.annualSummary.year,
        months: agg.monthlySeries,
        comparatives: agg.comparatives,
        dataQuality: agg.summary.dataQuality,
      },
    };
  }

  @Get('upcoming')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get confirmed unpaid (provisioned) upcoming income events and receivable balance',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({ name: 'currency', required: false, description: 'Currency scope (default BRL)' })
  @ApiQuery({ name: 'referenceDate', required: false, description: 'Reference date YYYY-MM-DD' })
  @ApiQuery({ name: 'accountId', required: false, description: 'Optional account UUID filter' })
  @ApiResponse({ status: 200, description: 'Upcoming confirmed provisioned events' })
  async getUpcoming(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('accountId') accountId?: string,
  ) {
    const agg = await this.canonicalIncome.getAggregation({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      accountId,
    });
    return {
      data: {
        engineVersion: agg.engineVersion,
        referenceDate: agg.referenceDate,
        ...agg.upcoming,
      },
    };
  }

  // ---- APP-26F read-only analytics (single canonical projection) ----
  private analyticsParams(
    portfolioId: string,
    principal: AuthenticatedPrincipal,
    q: {
      currency?: string;
      preset?: string;
      from?: string;
      to?: string;
      referenceDate?: string;
      assetId?: string;
      calendarYear?: string;
      goalMonthlyNet?: string;
      hypotheticalRatePercent?: string;
    },
  ): IncomeAnalyticsParams {
    const calYear = q.calendarYear ? Number.parseInt(q.calendarYear, 10) : undefined;
    return {
      portfolioId,
      userId: principal.userId,
      currency: q.currency,
      preset: (q.preset as IncomeAnalyticsPreset | undefined) ?? 'currentYear',
      from: q.from || undefined,
      to: q.to || undefined,
      referenceDate: q.referenceDate || undefined,
      assetId: q.assetId || undefined,
      calendarYear: Number.isFinite(calYear) ? calYear : undefined,
      goalMonthlyNet: q.goalMonthlyNet ?? null,
      hypotheticalRatePercent: q.hypotheticalRatePercent ?? null,
    };
  }

  @Get('analytics/summary')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F analytics summary (KPIs, TTM fixed window, returns, goals, quality)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Canonical analytics summary projection' })
  async getAnalyticsSummary(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('calendarYear') calendarYear?: string,
    @Query('goalMonthlyNet') goalMonthlyNet?: string,
    @Query('hypotheticalRatePercent') hypotheticalRatePercent?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate, calendarYear, goalMonthlyNet, hypotheticalRatePercent }),
    );
    return {
      data: {
        currency: a.currency,
        referenceDate: a.referenceDate,
        periodFrom: a.periodFrom,
        periodTo: a.periodTo,
        totalReceivedNet: a.totalReceivedNet,
        paymentCount: a.paymentCount,
        payingAssetsCount: a.payingAssetsCount,
        monthlyAverage: a.monthlyAverage,
        bestMonth: a.bestMonth,
        bestMonthLabel: a.bestMonthLabel,
        trailing12Months: a.trailing12Months,
        returns: a.returns,
        goals: a.goals,
        quality: a.quality,
      },
    };
  }

  @Get('analytics/timeline')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F analytics timeline (monthly, cumulative, annual evolution)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Monthly/cumulative/annual received series' })
  async getAnalyticsTimeline(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate }),
    );
    return {
      data: {
        currency: a.currency,
        referenceDate: a.referenceDate,
        periodFrom: a.periodFrom,
        periodTo: a.periodTo,
        monthlySeries: a.monthlySeries,
        annualSeries: a.annualSeries,
      },
    };
  }

  @Get('analytics/ranking')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F payer ranking, concentration and observed regularity' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Received-income ranking with shares and concentration' })
  async getAnalyticsRanking(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate }),
    );
    return {
      data: {
        currency: a.currency,
        periodFrom: a.periodFrom,
        periodTo: a.periodTo,
        totalReceivedNet: a.totalReceivedNet,
        ranking: a.ranking,
        concentration: a.concentration,
        regularity: a.regularity,
        regularityHeatmap: a.regularityHeatmap,
      },
    };
  }

  @Get('analytics/composition')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F income composition by type and by canonical asset class' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Composition buckets reconciling with the period total' })
  async getAnalyticsComposition(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate }),
    );
    return {
      data: {
        currency: a.currency,
        periodFrom: a.periodFrom,
        periodTo: a.periodTo,
        totalReceivedNet: a.totalReceivedNet,
        compositionByType: a.compositionByType,
        compositionByClass: a.compositionByClass,
      },
    };
  }

  @Get('analytics/calendar')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F canonical payment calendar for a civil year' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Monthly received/future/past-due buckets plus undated block' })
  async getAnalyticsCalendar(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('calendarYear') calendarYear?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, calendarYear, referenceDate }),
    );
    return { data: { currency: a.currency, referenceDate: a.referenceDate, calendar: a.calendar } };
  }

  @Get('analytics/assets/:assetId')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26F per-asset received-income detail' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiParam({ name: 'assetId', description: 'Canonical asset UUID' })
  @ApiResponse({ status: 200, description: 'Per-asset analytics detail (404 when the asset has no canonical income in scope)' })
  async getAnalyticsAsset(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('assetId', UUIDParamPipe) assetId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const a = await this.canonicalIncome.getAnalytics(
      this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate, assetId }),
    );
    return { data: { currency: a.currency, periodFrom: a.periodFrom, periodTo: a.periodTo, assetDetail: a.assetDetail } };
  }

  @Get('analytics/export.xlsx')
  @ApiOperation({ summary: 'APP-26F analytics XLSX export (Resumo/Evolução/Ranking/Composição/Regularidade/Calendário/Qualidade)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Analytics workbook' })
  async exportAnalyticsXlsx(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('calendarYear') calendarYear?: string,
    @Res() res?: Response,
  ) {
    const buffer = await this.canonicalIncome.exportAnalyticsXlsx({
      ...this.analyticsParams(portfolioId, principal, { currency, preset, from, to, referenceDate, calendarYear }),
      generatedAt: new Date().toISOString(),
    });
    const response = res!;
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', 'attachment; filename="atlas-proventos-analises.xlsx"');
    response.setHeader('Cache-Control', 'private, no-store');
    response.status(HttpStatus.OK).send(buffer);
  }

  // ---- APP-26G economic foundations (read-only) ----
  @Get('analytics/economic-summary')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26G economic indicators (Yield on Cost, income on current patrimony) with coverage' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Portfolio economic snapshot' })
  async getEconomicSummary(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const eco = await this.canonicalIncome.getEconomicAnalytics({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    return {
      data: {
        currency: eco.currency,
        referenceDate: eco.referenceDate,
        ttmWindowStart: eco.ttmWindowStart,
        ttmWindowEnd: eco.ttmWindowEnd,
        ttmCoverageQuality: eco.ttmCoverageQuality,
        yieldOnCostConsolidated: eco.yieldOnCostConsolidated,
        incomeOnCurrentPatrimonyTotal: eco.incomeOnCurrentPatrimonyTotal,
        incomeOnCurrentPatrimonyHeldAssets: eco.incomeOnCurrentPatrimonyHeldAssets,
        coverage: eco.coverage,
      },
    };
  }

  @Get('analytics/economic-assets')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26G per-asset economic rows (cost, quote, YoC, DY, income-on-patrimony)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Per-asset economic rows' })
  async getEconomicAssets(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const eco = await this.canonicalIncome.getEconomicAnalytics({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    return { data: { currency: eco.currency, referenceDate: eco.referenceDate, rows: eco.rows } };
  }

  @Get('analytics/economic-assets/:assetId')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26G single-asset economic detail with provenance' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiParam({ name: 'assetId', description: 'Canonical asset UUID' })
  @ApiResponse({ status: 200, description: 'Single-asset economic row (null when asset has no economic scope)' })
  async getEconomicAsset(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('assetId', UUIDParamPipe) assetId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const eco = await this.canonicalIncome.getEconomicAnalytics({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    const row = eco.rows.find((r) => r.assetId === assetId) ?? null;
    return { data: { currency: eco.currency, referenceDate: eco.referenceDate, row } };
  }

  @Get('analytics/economic-coverage')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26G economic data-quality coverage panel' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Economic coverage counts with explicit denominators' })
  async getEconomicCoverage(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const eco = await this.canonicalIncome.getEconomicAnalytics({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    return {
      data: {
        currency: eco.currency,
        referenceDate: eco.referenceDate,
        ttmCoverageQuality: eco.ttmCoverageQuality,
        coverage: eco.coverage,
      },
    };
  }

  @Get('taxonomy/quality')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26H-R2 asset taxonomy quality and classification preview (read-only)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Taxonomy quality counts, proposals and before/after preview' })
  async getTaxonomyQuality(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const data = await this.canonicalIncome.getTaxonomyQuality({
      portfolioId,
      userId: principal.userId,
      referenceDate,
    });
    return { data };
  }

  @Get('coverage')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26H-R3 income provider coverage matrix (read-only)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Per-asset income coverage with explicit gaps' })
  async getIncomeCoverage(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const data = await this.canonicalIncome.getIncomeCoverage({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    return { data };
  }

  @Get('projection')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26I passive income projection (REALIZED/ANNOUNCED/PROJECTED, read-only)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Deterministic projection with explicit coverage' })
  async getPassiveIncomeProjection(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('horizonMonths') horizonMonths?: string,
  ) {
    const data = await this.canonicalIncome.getPassiveIncomeProjection({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      horizonMonths: horizonMonths ? Number(horizonMonths) : undefined,
    });
    return { data };
  }

  @Get('projection/backtest')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26I no-look-ahead projection backtest' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Backtest MAE/bias/MAPE vs canonical paid' })
  async getProjectionBacktest(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('horizonMonths') horizonMonths?: string,
  ) {
    if (!referenceDate) {
      return { data: { error: 'referenceDate is required for backtest' } };
    }
    const data = await this.canonicalIncome.getProjectionBacktest({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      horizonMonths: horizonMonths ? Number(horizonMonths) : undefined,
    });
    return { data };
  }

  @Get('reinvestment/simulation')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26J deterministic reinvestment simulation (read-only, hypothetical)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Simulated evolution with explicit assumptions' })
  async getReinvestmentSimulation(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('horizonMonths') horizonMonths?: string,
    @Query('scenario') scenario?: string,
    @Query('reinvestmentRatePercent') reinvestmentRatePercent?: string,
    @Query('monthlyContribution') monthlyContribution?: string,
    @Query('contributionTiming') contributionTiming?: string,
    @Query('strategy') strategy?: string,
    @Query('granularity') granularity?: string,
    @Query('feeRatePercent') feeRatePercent?: string,
    @Query('annualPriceGrowthPercent') annualPriceGrowthPercent?: string,
    @Query('annualIncomeGrowthPercent') annualIncomeGrowthPercent?: string,
    @Query('pricePolicy') pricePolicy?: string,
    @Query('customWeights') customWeights?: string,
  ) {
    const data = await this.canonicalIncome.getReinvestmentSimulation({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      horizonMonths: horizonMonths ? Number(horizonMonths) : undefined,
      scenario,
      reinvestmentRatePercent,
      monthlyContribution,
      contributionTiming,
      strategy,
      granularity,
      feeRatePercent,
      annualPriceGrowthPercent,
      annualIncomeGrowthPercent,
      pricePolicy,
      customWeights,
    });
    return { data };
  }

  @Get('reinvestment/comparison')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26J reinvestment comparison 0/50/100 under identical assumptions' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Comparative simulated scenarios' })
  async getReinvestmentComparison(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('horizonMonths') horizonMonths?: string,
    @Query('scenario') scenario?: string,
    @Query('monthlyContribution') monthlyContribution?: string,
    @Query('strategy') strategy?: string,
    @Query('granularity') granularity?: string,
    @Query('pricePolicy') pricePolicy?: string,
  ) {
    const data = await this.canonicalIncome.getReinvestmentComparison({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
      horizonMonths: horizonMonths ? Number(horizonMonths) : undefined,
      scenario,
      monthlyContribution,
      strategy,
      granularity,
      pricePolicy,
    });
    return { data };
  }

  @Post('goals/evaluate')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26K deterministic financial goal evaluation (pure calculation, no persistence)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Goal evaluation over simulated path' })
  async evaluateFinancialGoal(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: {
      goal: {
        goalType: string;
        targetAmount: string;
        currency: string;
        referenceDate: string;
        maxHorizonMonths: number;
        sustainabilityRule: string;
        consecutiveMonths?: number;
        incomeMetric?: string;
      };
      scenario?: string;
      reinvestmentRatePercent?: string;
      monthlyContribution?: string;
      strategy?: string;
      granularity?: string;
      pricePolicy?: string;
    },
  ) {
    const data = await this.canonicalIncome.evaluateFinancialGoal({
      portfolioId,
      userId: principal.userId,
      goal: {
        goalType: body.goal.goalType as never,
        targetAmount: body.goal.targetAmount,
        currency: body.goal.currency,
        referenceDate: body.goal.referenceDate,
        maxHorizonMonths: body.goal.maxHorizonMonths,
        sustainabilityRule: body.goal.sustainabilityRule as never,
        consecutiveMonths: body.goal.consecutiveMonths,
        incomeMetric: (body.goal.incomeMetric ?? 'TOTAL_SIMULATED') as never,
      },
      scenario: body.scenario,
      reinvestmentRatePercent: body.reinvestmentRatePercent,
      monthlyContribution: body.monthlyContribution,
      strategy: body.strategy,
      granularity: body.granularity,
      pricePolicy: body.pricePolicy,
    });
    return { data };
  }

  @Post('goals/compare')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26K goal sensitivity comparison (contributions x rates)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Comparative goal scenarios' })
  async compareFinancialGoals(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: {
      goal: {
        goalType: string;
        targetAmount: string;
        currency: string;
        referenceDate: string;
        maxHorizonMonths: number;
        sustainabilityRule: string;
        consecutiveMonths?: number;
        incomeMetric?: string;
      };
      scenario?: string;
      pricePolicy?: string;
      granularity?: string;
      strategy?: string;
    },
  ) {
    const data = await this.canonicalIncome.compareFinancialGoals({
      portfolioId,
      userId: principal.userId,
      goal: {
        goalType: body.goal.goalType as never,
        targetAmount: body.goal.targetAmount,
        currency: body.goal.currency,
        referenceDate: body.goal.referenceDate,
        maxHorizonMonths: body.goal.maxHorizonMonths,
        sustainabilityRule: body.goal.sustainabilityRule as never,
        consecutiveMonths: body.goal.consecutiveMonths,
        incomeMetric: (body.goal.incomeMetric ?? 'TOTAL_SIMULATED') as never,
      },
      scenario: body.scenario,
      pricePolicy: body.pricePolicy,
      granularity: body.granularity,
      strategy: body.strategy,
    });
    return { data };
  }

  @Get('goals/eligibility')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'APP-26K goal eligibility and price-mode coverage' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Eligibility summary' })
  async getFinancialGoalEligibility(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const data = await this.canonicalIncome.getFinancialGoalEligibility({
      portfolioId,
      userId: principal.userId,
      currency,
      referenceDate,
    });
    return { data };
  }

  @Get('history/totals')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get canonical totals over the full filtered income history (never a single page)',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({ name: 'currency', required: false })
  @ApiQuery({ name: 'referenceDate', required: false })
  @ApiQuery({ name: 'ticker', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'Inclusive paymentDate lower bound YYYY-MM-DD' })
  @ApiQuery({ name: 'to', required: false, description: 'Inclusive paymentDate upper bound YYYY-MM-DD' })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'month', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'accountId', required: false })
  @ApiResponse({ status: 200, description: 'Canonical filtered-history totals' })
  async getHistoryTotals(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('ticker') ticker?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('year') yearRaw?: string,
    @Query('month') monthRaw?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('accountId') accountId?: string,
  ) {
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined;
    const month = monthRaw ? Number.parseInt(monthRaw, 10) : undefined;
    const totals = await this.canonicalIncome.getHistoryTotals({
      portfolioId,
      userId: principal.userId,
      referenceDate,
      filter: {
        year: Number.isFinite(year) ? year : undefined,
        month: Number.isFinite(month) ? month : undefined,
        ticker: ticker || undefined,
        from: from || undefined,
        to: to || undefined,
        incomeType: (type as IncomeEventType) || undefined,
        status: (status as ProductIncomeStatus | 'ALL') || undefined,
        accountId: accountId || undefined,
        currency: currency ? currency.toUpperCase() : 'BRL',
      },
    });
    return { data: totals };
  }

  @Get('history/export.xlsx')
  @ApiOperation({ summary: 'Export the full filtered canonical income history as XLSX (Resumo + Proventos)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'XLSX workbook' })
  async exportHistoryXlsx(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('currency') currency?: string,
    @Query('referenceDate') referenceDate?: string,
    @Query('ticker') ticker?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('year') yearRaw?: string,
    @Query('month') monthRaw?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('accountId') accountId?: string,
    @Res() res?: Response,
  ) {
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined;
    const month = monthRaw ? Number.parseInt(monthRaw, 10) : undefined;
    const buffer = await this.canonicalIncome.exportHistoryXlsx({
      portfolioId,
      userId: principal.userId,
      portfolioName: null,
      referenceDate,
      generatedAt: new Date().toISOString(),
      filter: {
        year: Number.isFinite(year) ? year : undefined,
        month: Number.isFinite(month) ? month : undefined,
        ticker: ticker || undefined,
        from: from || undefined,
        to: to || undefined,
        incomeType: (type as IncomeEventType) || undefined,
        status: (status as ProductIncomeStatus | 'ALL') || undefined,
        accountId: accountId || undefined,
        currency: currency ? currency.toUpperCase() : 'BRL',
      },
    });
    const response = res!;
    response.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    response.setHeader('Content-Disposition', 'attachment; filename="atlas-proventos-historico.xlsx"');
    response.setHeader('Cache-Control', 'private, no-store');
    response.status(HttpStatus.OK).send(buffer);
  }

  @Get('history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get cursor-paginated canonical income history with provenance and filters',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'month', required: false })
  @ApiQuery({ name: 'assetId', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false, description: 'RECEIVED | PROVISIONED | ALL' })
  @ApiQuery({ name: 'accountId', required: false })
  @ApiQuery({ name: 'currency', required: false })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Paginated canonical income history' })
  async getHistory(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('year') yearRaw?: string,
    @Query('month') monthRaw?: string,
    @Query('assetId') assetId?: string,
    @Query('ticker') ticker?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('accountId') accountId?: string,
    @Query('currency') currency?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined;
    const month = monthRaw ? Number.parseInt(monthRaw, 10) : undefined;
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;
    return this.canonicalIncome.getHistory({
      portfolioId,
      userId: principal.userId,
      filter: {
        year: Number.isFinite(year) ? year : undefined,
        month: Number.isFinite(month) ? month : undefined,
        assetId: assetId || undefined,
        ticker: ticker || undefined,
        from: from || undefined,
        to: to || undefined,
        incomeType: (type as IncomeEventType) || undefined,
        status: (status as ProductIncomeStatus | 'ALL') || undefined,
        accountId: accountId || undefined,
        currency: currency ? currency.toUpperCase() : 'BRL',
        cursor: cursor || null,
        limit: Number.isFinite(limit) ? limit : undefined,
      },
    });
  }
}
