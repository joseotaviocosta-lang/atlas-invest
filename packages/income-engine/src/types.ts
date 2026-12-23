import type { Currency } from '@atlas/domain';

export const INCOME_EVENT_TYPES = ['DIVIDEND', 'JCP', 'FII_INCOME', 'OTHER_INCOME'] as const;
export type IncomeEventType = (typeof INCOME_EVENT_TYPES)[number];

export const INCOME_EVENT_STATUSES = [
  'ANNOUNCED',
  'ENTITLED',
  'PAYABLE',
  'PAID',
  'CANCELLED',
] as const;
export type IncomeEventStatus = (typeof INCOME_EVENT_STATUSES)[number];

export const PRODUCT_INCOME_STATUSES = ['PROVISIONED', 'RECEIVED'] as const;
export type ProductIncomeStatus = (typeof PRODUCT_INCOME_STATUSES)[number];

export const INCOME_DATA_QUALITY_STATUSES = [
  'COMPLETE',
  'PARTIAL',
  'INSUFFICIENT_DATA',
] as const;
export type IncomeDataQualityStatus = (typeof INCOME_DATA_QUALITY_STATUSES)[number];

export const PAYMENT_DATE_CLASSIFICATIONS = [
  'KNOWN_DATE',
  'CONFIRMED_PAYMENT_DATE_UNKNOWN',
] as const;
export type PaymentDateClassification = (typeof PAYMENT_DATE_CLASSIFICATIONS)[number];

export const INCOME_SOURCE_TYPES = [
  'B3_FILE',
  'XP_FILE',
  'AVENUE',
  'MANUAL',
  'PROVIDER',
  'LEDGER_TRANSACTION',
] as const;
export type IncomeSourceType = (typeof INCOME_SOURCE_TYPES)[number];

export interface IncomeEventProvenance {
  readonly sourceType: IncomeSourceType;
  readonly sourceName: string;
  readonly sourceReference?: string | null;
  readonly externalId?: string | null;
  readonly observedAt: string; // ISO-8601
  readonly metadata?: Readonly<Record<string, unknown>> | null;
}

export interface IncomeEventRevisionInput {
  readonly id: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker?: string | null;
  readonly identityKey: string;
  readonly revisionNumber: number;
  readonly incomeType: IncomeEventType;
  readonly status: IncomeEventStatus;
  readonly currency: Currency | string;
  readonly declaredDate?: string | null; // YYYY-MM-DD
  readonly recordDate?: string | null; // YYYY-MM-DD (Data COM)
  readonly exDate?: string | null; // YYYY-MM-DD
  readonly paymentDate?: string | null; // YYYY-MM-DD or null (unknown)
  readonly eligibleQuantity?: string | null; // canonical decimal string
  readonly amountPerUnit?: string | null; // canonical decimal string
  readonly grossAmount: string; // canonical decimal string
  readonly withholdingTax?: string | null; // canonical decimal string or null (never inferred)
  readonly netAmount: string; // canonical decimal string
  readonly paidTransactionId?: string | null;
  readonly provenance: IncomeEventProvenance;
  readonly createdAt?: string;
}

export interface LegacyPaidIncomeTransactionInput {
  readonly transactionId: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker?: string | null;
  readonly type: 'DIVIDEND' | 'JCP' | 'FII_INCOME';
  readonly tradeDate: string; // YYYY-MM-DD
  readonly settlementDate?: string | null;
  readonly grossAmount: string; // canonical decimal string
  readonly withholdingTax?: string | null; // optional tx.taxes (e.g. Avenue USD)
  readonly currency: Currency | string;
  readonly source: string;
  readonly provider?: string | null;
  readonly externalId?: string | null;
  readonly createdAt: string;
}

export interface CanonicalIncomeEvent {
  readonly eventId: string;
  readonly identityKey: string;
  readonly revisionNumber: number;
  readonly revisionCount: number;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker: string;
  readonly incomeType: IncomeEventType;
  readonly status: IncomeEventStatus;
  readonly productStatus: ProductIncomeStatus | null;
  readonly currency: Currency;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly paymentDate: string | null;
  readonly paymentDateClassification: PaymentDateClassification;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly paidTransactionId: string | null;
  readonly isLegacyTransaction: boolean;
  readonly provenance: IncomeEventProvenance;
  readonly eventQuality: IncomeDataQualityStatus;
}

export interface IncomeBreakdownBucket {
  readonly dividendsGross: string;
  readonly jcpGross: string;
  readonly jcpTax: string;
  readonly jcpNet: string;
  readonly fiiIncome: string;
  readonly otherIncome: string;
  readonly grossTotal: string;
  readonly taxTotal: string;
  readonly netTotal: string;
  readonly eventCount: number;
}

export interface MonthlyIncomeBucket {
  readonly year: number;
  readonly month: number;
  readonly competence: string; // YYYY-MM
  readonly receivedGross: string;
  readonly receivedTax: string;
  readonly receivedNet: string;
  readonly provisionedGross: string;
  readonly provisionedTax: string;
  readonly provisionedNet: string;
  readonly confirmedTotalNet: string;
  readonly received: IncomeBreakdownBucket;
  readonly provisioned: IncomeBreakdownBucket;
  readonly dataQuality: IncomeDataQualityStatus;
}

export type IncomeComparativeReason =
  | 'MISSING_CURRENT_PERIOD_COVERAGE'
  | 'MISSING_PRIOR_PERIOD_COVERAGE'
  | 'PARTIAL_BASE'
  | 'NON_EQUIVALENT_PERIODS'
  | 'ZERO_DENOMINATOR';

export interface IncomeSourceCoverageRange {
  readonly startDate: string; // YYYY-MM-DD (inclusive)
  readonly endDate: string; // YYYY-MM-DD (inclusive)
  readonly currency: Currency;
  readonly sourceType: IncomeSourceType;
  readonly completeness: 'COMPLETE' | 'PARTIAL';
  readonly dimensions?: readonly ('RECEIVED' | 'PROVISIONED')[];
  readonly sourceReference?: string;
}

export interface IncomeComparativeMetric {
  readonly currentPeriod: string;
  readonly priorPeriod: string;
  readonly currentNet: string;
  readonly priorNet: string;
  readonly deltaNet: string;
  readonly deltaPercent: string | null;
  readonly comparable: boolean;
  readonly dataQuality: IncomeDataQualityStatus;
  readonly reason: IncomeComparativeReason | null;
  readonly note: string | null;
}

export interface AssetIncomeContributor {
  readonly assetId: string;
  readonly ticker: string;
  readonly receivedGross: string;
  readonly receivedTax: string;
  readonly receivedNet: string;
  readonly sharePercent: string;
  readonly eventCount: number;
}

export interface ReceivableBalanceSummary {
  readonly currency: Currency;
  readonly grossTotal: string;
  readonly taxTotal: string;
  readonly netTotal: string;
  readonly datedCount: number;
  readonly unknownPaymentDateCount: number;
  readonly unknownPaymentDateNet: string;
}

export interface TtmIncomeSummary {
  readonly windowStart: string; // YYYY-MM
  readonly windowEnd: string; // YYYY-MM
  readonly grossIncome: string;
  readonly taxTotal: string;
  readonly netIncome: string;
  readonly monthlyAverageNet: string | null; // null if coverage insufficient
  readonly payingAssetsCount: number;
  readonly contributionByAsset: readonly AssetIncomeContributor[];
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface AnnualIncomeSummary {
  readonly year: number;
  readonly priorYear: number;
  readonly receivedYtdGross: string;
  readonly receivedYtdTax: string;
  readonly receivedYtdNet: string;
  readonly provisionedCurrentYearGross: string;
  readonly provisionedCurrentYearNet: string;
  readonly priorYearSamePeriodNet: string;
  readonly monthlyAverageNet: string | null;
  readonly highestMonth: { readonly competence: string; readonly netTotal: string } | null;
  readonly lowestMonth: { readonly competence: string; readonly netTotal: string } | null;
  readonly yoy: IncomeComparativeMetric;
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface UpcomingIncomeSummary {
  readonly currency: Currency;
  readonly receivableBalance: ReceivableBalanceSummary;
  readonly dated: readonly CanonicalIncomeEvent[];
  readonly paymentDateUnknown: readonly CanonicalIncomeEvent[];
  /**
   * APP-26E-HV01-R1 — additive read-only temporal partition of `dated` by the
   * civil reference date. `futureDated`: paymentDate >= referenceDate.
   * `pastDueUnconfirmed`: paymentDate < referenceDate and still PROVISIONED
   * (receipt NOT proven — never reclassified as PAID here). Nets are summed
   * server-side with exact decimal arithmetic; clients never aggregate.
   */
  readonly futureDated: readonly CanonicalIncomeEvent[];
  readonly pastDueUnconfirmed: readonly CanonicalIncomeEvent[];
  readonly futureDatedNetTotal: string;
  readonly pastDueUnconfirmedNetTotal: string;
}

export interface PortfolioIncomeAggregation {
  readonly engineVersion: string;
  readonly referenceDate: string;
  readonly scopeCurrency: Currency;
  readonly excludedForeignEventsCount: number;
  readonly excludedCurrencies: readonly string[];
  readonly canonicalEventsCount: number;
  readonly receivableBalance: ReceivableBalanceSummary;
  readonly summary: {
    readonly currentMonth: string;
    readonly monthReceived: IncomeBreakdownBucket;
    readonly monthProvisioned: IncomeBreakdownBucket;
    readonly monthConfirmedTotalNet: string;
    readonly ytdReceived: IncomeBreakdownBucket;
    readonly provisionedCurrentYear: IncomeBreakdownBucket;
    readonly trailing12Months: TtmIncomeSummary;
    readonly monthlyAverage12m: string | null;
    readonly dataQuality: IncomeDataQualityStatus;
  };
  readonly monthlySeries: readonly MonthlyIncomeBucket[];
  readonly annualSummary: AnnualIncomeSummary;
  readonly comparatives: {
    readonly monthOverMonth: IncomeComparativeMetric;
    readonly sameMonthYoY: IncomeComparativeMetric;
    readonly ytdYoY: IncomeComparativeMetric;
  };
  readonly topContributors: readonly AssetIncomeContributor[];
  readonly byIncomeType: IncomeBreakdownBucket;
  readonly upcoming: UpcomingIncomeSummary;
  readonly history: readonly CanonicalIncomeEvent[];
}

/**
 * APP-26E-HV01-R2 — canonical totals over the FULL filtered history set
 * (never just the current page), segregated by receipt bucket and currency.
 * `grossKnownTotal`/`taxKnownTotal` sum ONLY events whose source discriminates
 * gross/tax (withholdingTax !== null); undiscriminated sources (e.g. XP
 * provisioned values, B3 JCP net-credited) contribute to net totals only and
 * are counted in `undiscriminatedCount`. Unknown is never presented as zero:
 * grossKnown is null when no discriminated event exists in the bucket.
 */
export interface IncomeHistoryTotalsBucket {
  readonly currency: string;
  readonly netTotal: string;
  readonly grossKnownTotal: string | null;
  readonly taxKnownTotal: string | null;
  readonly eventCount: number;
  readonly undiscriminatedCount: number;
}

export interface IncomeHistoryTotals {
  readonly currency: string;
  readonly referenceDate: string;
  readonly received: IncomeHistoryTotalsBucket;
  readonly provisionedFuture: IncomeHistoryTotalsBucket;
  readonly provisionedPastDueUnconfirmed: IncomeHistoryTotalsBucket;
  readonly provisionedNoDate: IncomeHistoryTotalsBucket;
  readonly filteredCount: number;
  readonly excludedForeignEventsCount: number;
}

/**
 * APP-26F — Read-only income analytics DTOs (single canonical projection).
 * Every metric carries value-or-null, currency, period, quality and reason.
 * Amounts are exact decimal strings; percentages are decimal strings (4dp
 * HALF_UP for shares, 2dp for HHI/goal progress). Unknown is never zero.
 */
export type AnalyticsQuality = IncomeDataQualityStatus | 'NOT_APPLICABLE';

export interface AnalyticsMonthPoint {
  readonly competence: string; // YYYY-MM
  readonly receivedNet: string;
  readonly cumulativeReceivedNet: string;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface AnalyticsYearPoint {
  readonly year: number;
  /** Null when no payments were observed and coverage is insufficient (unknown, never zero). */
  readonly receivedNet: string | null;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly dataQuality: IncomeDataQualityStatus;
  readonly comparable: boolean;
  readonly comparisonReason: string | null;
  /** Percent change vs previous comparable year (4dp); null when not comparable. */
  readonly percentChange: string | null;
}

export interface AnalyticsRankingRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetClass: string;
  readonly receivedNet: string;
  readonly sharePercent: string | null;
  readonly paymentCount: number;
  readonly lastPaymentDate: string | null;
  readonly monthsWithPayment: number;
  /** Received-in-period / distinct months with payments in period (explicit denominator). */
  readonly registeredMonthlyAverageNet: string | null;
  readonly positionStatus: 'OPEN' | 'NOT_IN_CURRENT_POSITIONS' | 'UNKNOWN';
}

export type AnalyticsHeatmapCellState =
  | 'RECEIVED_COMPLETE'
  | 'RECEIVED_PARTIAL'
  | 'NONE_COMPLETE'
  | 'NONE_PARTIAL'
  | 'INSUFFICIENT';

export interface AnalyticsHeatmapRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetClass: string;
  readonly receivedNet: string;
  readonly cells: readonly {
    readonly competence: string;
    readonly state: AnalyticsHeatmapCellState;
    readonly net: string | null;
    readonly paymentCount: number;
  }[];
}

export interface AnalyticsCompositionBucket {
  readonly key: string;
  readonly label: string;
  readonly netTotal: string;
  readonly sharePercent: string | null;
  readonly eventCount: number;
}

export interface AnalyticsRegularityRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly paymentCount: number;
  readonly monthsWithPayment: number;
  readonly lastPaymentDate: string | null;
  readonly observedIntervalMonths: readonly number[];
}

export interface AnalyticsReturnIndicator {
  readonly key: 'YIELD_ON_COST' | 'DIVIDEND_YIELD_PORTFOLIO_MARKET_VALUE' | 'DIVIDEND_YIELD_PER_UNIT';
  readonly valuePercent: string | null;
  readonly status: 'AVAILABLE' | 'NOT_AVAILABLE';
  readonly reasonCode: string | null;
  readonly reason: string | null;
  readonly basis: string | null;
}

export interface IncomeAnalytics {
  readonly currency: string;
  readonly referenceDate: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly totalReceivedNet: string;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly monthlyAverage: {
    readonly kind: 'COMPLETE_AVERAGE' | 'REGISTERED_AVERAGE' | 'UNAVAILABLE';
    readonly value: string | null;
    readonly denominatorMonths: number;
    readonly coveredMonths: number;
    readonly totalMonthsInPeriod: number;
    readonly reasonCode: string | null;
    readonly formula: string;
  };
  readonly bestMonth: { readonly competence: string; readonly receivedNet: string; readonly dataQuality: IncomeDataQualityStatus } | null;
  readonly bestMonthLabel: 'Maior mês recebido' | 'Maior recebimento mensal observado' | null;
  readonly trailing12Months: {
    readonly windowStart: string;
    readonly windowEnd: string;
    readonly receivedNet: string;
    readonly dataQuality: IncomeDataQualityStatus;
    /** Canonical TTM average: COMPLETE -> total/12; PARTIAL -> total/coveredMonths (registered); INSUFFICIENT -> null. */
    readonly monthlyAverageNet: string | null;
    readonly monthlyAverageKind: 'COMPLETE_AVERAGE' | 'REGISTERED_AVERAGE' | 'UNAVAILABLE';
    readonly coveredMonths: number;
    readonly denominatorMonths: number;
  };
  readonly monthlySeries: readonly AnalyticsMonthPoint[];
  readonly annualSeries: readonly AnalyticsYearPoint[];
  readonly ranking: readonly AnalyticsRankingRow[];
  readonly compositionByType: readonly AnalyticsCompositionBucket[];
  readonly compositionByClass: readonly AnalyticsCompositionBucket[];
  readonly concentration: {
    readonly top1SharePercent: string | null;
    readonly top3SharePercent: string | null;
    readonly top5SharePercent: string | null;
    readonly top10SharePercent: string | null;
    readonly assetsFor50Percent: number | null;
    readonly assetsFor80Percent: number | null;
    readonly hhi: string | null;
    readonly basis: string;
  };
  readonly regularity: readonly AnalyticsRegularityRow[];
  readonly regularityHeatmap: {
    readonly competences: readonly string[];
    readonly rows: readonly AnalyticsHeatmapRow[];
  };
  readonly returns: readonly AnalyticsReturnIndicator[];
  readonly goals: {
    readonly monthlyGoalNet: string | null;
    readonly annualGoalNet: string | null;
    readonly progressPercent: string | null;
    readonly monthlyDifferenceNet: string | null;
    readonly progressBasisKind: 'COMPLETE_AVERAGE' | 'REGISTERED_AVERAGE' | 'UNAVAILABLE';
    readonly hypotheticalRatePercent: string | null;
    readonly hypotheticalWealthNeeded: string | null;
    readonly reasonCode: string | null;
  };
  readonly quality: {
    readonly completeMonths: number;
    readonly partialMonths: number;
    readonly insufficientMonths: number;
    readonly undiscriminatedGrossCount: number;
    readonly undatedProvisionedCount: number;
    readonly foreignExcludedCount: number;
    readonly overallDataQuality: IncomeDataQualityStatus;
  };
  readonly calendar: {
    readonly year: number;
    readonly months: readonly {
      readonly competence: string;
      /** Null when coverage is insufficient and no receipt was observed (unknown, never R$ 0,00). */
      readonly receivedNet: string | null;
      readonly receivedCount: number;
      readonly futureNet: string;
      readonly futureCount: number;
      readonly pastDueUnconfirmedNet: string;
      readonly pastDueCount: number;
      readonly dataQuality: IncomeDataQualityStatus;
      readonly events: readonly {
        readonly identityKey: string;
        readonly ticker: string;
        readonly incomeType: string;
        readonly paymentDate: string | null;
        readonly recordDate: string | null;
        readonly netAmount: string;
        readonly bucket: 'RECEIVED' | 'FUTURE' | 'PAST_DUE_UNCONFIRMED';
      }[];
    }[];
    readonly undated: readonly CanonicalIncomeEvent[];
  };
  readonly assetDetail: {
    readonly assetId: string;
    readonly ticker: string;
    readonly assetClass: string;
    readonly totalReceivedNet: string;
    readonly paymentCount: number;
    readonly lastPaymentDate: string | null;
    readonly compositionByType: readonly AnalyticsCompositionBucket[];
    readonly monthlySeries: readonly AnalyticsMonthPoint[];
    readonly annualSeries: readonly AnalyticsYearPoint[];
    readonly upcomingCanonical: readonly CanonicalIncomeEvent[];
    readonly undatedCanonical: readonly CanonicalIncomeEvent[];
    readonly yieldOnCostPercent: string | null;
    readonly yieldOnCostReason: string | null;
  } | null;
}

export interface IncomeAnalyticsOptions {
  readonly events: readonly CanonicalIncomeEvent[];
  readonly referenceDate: string; // YYYY-MM-DD civil
  readonly periodFrom: string; // YYYY-MM-DD inclusive (paymentDate dimension for received)
  readonly periodTo: string; // YYYY-MM-DD inclusive
  readonly scopeCurrency?: string;
  readonly assetClassById?: ReadonlyMap<string, string>;
  readonly assetId?: string;
  readonly calendarYear?: number;
  readonly goalMonthlyNet?: string | null;
  readonly hypotheticalRatePercent?: string | null;
  /** Explicit cost basis inputs when a caller can prove correspondence; absent -> YoC NOT_AVAILABLE. */
  readonly costByAssetId?: ReadonlyMap<string, { readonly totalCost: string | null; readonly currency: string }>;
  /** Open-position asset ids from canonical replay; absent -> ranking positionStatus UNKNOWN. */
  readonly openAssetIds?: ReadonlySet<string> | null;
  /** Canonical tickers for assets without income events (replay-only positions). */
  readonly tickerByAssetId?: ReadonlyMap<string, string>;
}

/**
 * APP-26G — Economic foundations (pure projection inputs + results).
 * Inputs are assembled by the application layer from canonical replay,
 * ledger corporate actions and persisted quotes. Engine never fetches.
 */
export interface AssetEconomicInput {
  readonly quantityNow: string | null;
  readonly averageCost: string | null;
  readonly totalCost: string | null;
  readonly costCurrency: string | null;
  /** APP-26H-R1/R01 — canonical asset currency (catalog), independent of the selected scope. */
  readonly assetCurrency?: string | null;
  /**
   * APP-26H-R1-HV01/HV07 — proven bridge between the historical eligible
   * quantity unit and the current economic unit. 'UNPROVEN' blocks DY (and YoC)
   * fail-closed; the would-be value is preserved only as audit.
   */
  readonly economicUnitCompatibility?: 'PROVEN' | 'UNPROVEN' | null;
  readonly costStatus: 'KNOWN' | 'INCOMPLETE' | null;
  readonly quote: {
    readonly close: string;
    readonly currency: string;
    readonly tradingDate: string; // YYYY-MM-DD (effective date as persisted)
    readonly provider: string;
    /** APP-26H-R1/R03 — capture instant (lastFetchedAt), never proof of effective date. */
    readonly capturedAt?: string | null;
    readonly providerSymbol?: string | null;
  } | null;
  readonly corporateEvents: readonly {
    readonly tradeDate: string;
    readonly kind: 'SPLIT' | 'REVERSE_SPLIT' | 'BONUS' | 'OTHER';
    readonly factor: string | null;
  }[];
}

export interface EconomicMetric {
  readonly key: string;
  readonly valuePercent: string | null;
  /** APP-26H-R1-HV01 — would-be value preserved ONLY as audit when valuePercent is null by unit incompatibility. */
  readonly previousUnverifiedValuePercent?: string | null;
  readonly quality: 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA' | 'NOT_APPLICABLE';
  readonly numerator: string | null;
  readonly denominator: string | null;
  readonly basis: string | null;
  readonly reasonCode: string | null;
  readonly reason: string | null;
}

/**
 * APP-26H/H03 — canonical quote temporal classification.
 * FRESH: tradingDate equals the expected last session (weekend roll-back only;
 * holidays are NOT modeled — MARKET_CALENDAR_UNAVAILABLE limitation documented).
 * EFFECTIVE_DATE_UNVERIFIED: structurally valid price whose effective market
 * date cannot be proven (weekend-dated or age 8-30d without calendar proof).
 */
export type QuoteFreshness =
  | 'FRESH'
  | 'STALE'
  | 'EFFECTIVE_DATE_UNVERIFIED'
  | 'MISSING'
  | 'INVALID'
  | 'FUTURE_DATED';

/**
 * APP-26H-R1/R03 — temporal dimension separated from structural validity and
 * from age. CURRENT_EXPECTED_SESSION: tradingDate == expected last session
 * (weekend roll-back only; holidays not modeled). RECENT_WITHIN_TOLERANCE:
 * weekday-proven date within the documented 4-day operational tolerance —
 * recent, never synonymous with proven-current. STALE: weekday-proven date
 * older than tolerance (proof of date is retained; age does not erase it).
 * EFFECTIVE_DATE_UNVERIFIED: weekend-dated persisted date (capture on a
 * weekend does not prove a weekend session).
 */
export type QuoteTemporalState =
  | 'CURRENT_EXPECTED_SESSION'
  | 'RECENT_WITHIN_TOLERANCE'
  | 'STALE'
  | 'EFFECTIVE_DATE_UNVERIFIED'
  | 'MISSING'
  | 'INVALID'
  | 'FUTURE_DATED';

export type EconomicGapCode =
  | 'COST_UNKNOWN'
  | 'NO_QUOTE'
  | 'QUOTE_STALE'
  | 'QUOTE_FRESHNESS_UNPROVEN'
  | 'QUOTE_INCONSISTENT'
  | 'OUT_OF_CURRENCY_SCOPE'
  | 'ECONOMIC_UNIT_UNPROVEN'
  | 'PER_UNIT_NOT_PROVEN'
  | 'CORPORATE_PENDING'
  | 'CLASSIFICATION_UNKNOWN'
  | 'POSITION_NOT_OPEN';

export interface AssetEconomicRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetClass: string;
  /** APP-26H-R2 — proposed (not applied) analytical class from the taxonomy audit, if any. */
  readonly proposedAssetClass: string | null;
  readonly classificationQuality: string | null;
  /** Scope currency of this snapshot (kept for compatibility). */
  readonly currency: string;
  /** APP-26H-R1/R01 — canonical asset currency (catalog). */
  readonly assetCurrency: string;
  /** APP-26H-R1/R01 — asset denominated in another currency than the selected scope. */
  readonly outOfCurrencyScope: boolean;
  readonly positionStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  readonly quantityNow: string | null;
  readonly averageCost: string | null;
  readonly totalCost: string | null;
  readonly costStatus: 'KNOWN' | 'INCOMPLETE' | 'UNKNOWN';
  readonly quoteClose: string | null;
  readonly quoteDate: string | null;
  readonly quoteProvider: string | null;
  readonly quoteFreshness: QuoteFreshness;
  /** APP-26H-R1/R03 — separated temporal dimension (see QuoteTemporalState). */
  readonly quoteTemporalState: QuoteTemporalState;
  readonly quoteAgeDays: number | null;
  /** True only for a weekday-dated quote <= reference; false for weekend-dated; null when missing/invalid/future. */
  readonly quoteEffectiveDateProven: boolean | null;
  readonly quoteCapturedAt: string | null;
  readonly quoteProviderSymbol: string | null;
  /** APP-26H-R1-HV01/HV06 — capture (knowledge) date is after the economic reference date. */
  readonly quoteCapturedAfterReference: boolean | null;
  readonly marketValue: string | null;
  readonly ttmReceivedNet: string;
  readonly ttmPerUnitNet: string | null;
  readonly perUnitBasis: string | null;
  readonly yieldOnCost: EconomicMetric;
  readonly dividendYield: EconomicMetric;
  readonly incomeOnMarketValue: EconomicMetric;
  readonly gapReasons: readonly EconomicGapCode[];
}

export interface PortfolioEconomicSnapshot {
  readonly currency: string;
  readonly referenceDate: string;
  readonly ttmWindowStart: string;
  readonly ttmWindowEnd: string;
  readonly ttmCoverageQuality: IncomeDataQualityStatus;
  readonly rows: readonly AssetEconomicRow[];
  readonly yieldOnCostConsolidated: EconomicMetric & {
    readonly eligibleAssetsCount: number;
    readonly excludedAssetsCount: number;
    readonly eligibleCostBase: string | null;
    readonly costCoveragePercent: string | null;
  };
  readonly incomeOnCurrentPatrimonyTotal: EconomicMetric;
  readonly incomeOnCurrentPatrimonyHeldAssets: EconomicMetric;
  readonly coverage: {
    readonly openPositionsCount: number;
    readonly costKnownCount: number;
    readonly costKnownByValuePercent: string | null;
    readonly quoteValidCount: number;
    readonly quoteUpdatedCount: number;
    readonly quoteStaleCount: number;
    readonly quoteUnverifiedCount: number;
    readonly quoteInconsistentCount: number;
    /** APP-26H-R1/R02 — in-scope open positions denominated in another currency (excluded from denominators above). */
    readonly outOfCurrencyScopeOpenCount: number;
    readonly quoteMissingCount: number;
    readonly quoteInvalidCount: number;
    readonly quoteFutureDatedCount: number;
    readonly quoteCurrentExpectedCount: number;
    readonly perUnitProvenCount: number;
    readonly corporateReconciledCount: number;
    readonly payingAssetsTtmCount: number;
    readonly classificationKnownCount: number;
    readonly assetsInScopeCount: number;
  };
}

export interface IncomeHistoryFilter {
  readonly year?: number;
  readonly month?: number;
  readonly assetId?: string;
  /** APP-26E-HV01-R2 — case-insensitive ticker substring (presentation search; identity remains the canonical event). */
  readonly ticker?: string;
  /** APP-26E-HV01-R2 — inclusive civil bounds on paymentDate (YYYY-MM-DD). Events without paymentDate are excluded when either bound is present. */
  readonly from?: string;
  readonly to?: string;
  readonly incomeType?: IncomeEventType;
  readonly status?: ProductIncomeStatus | 'ALL';
  readonly accountId?: string;
  readonly currency?: Currency | string;
  readonly cursor?: string | null;
  readonly limit?: number;
}

export interface IncomeHistoryPage {
  readonly data: readonly CanonicalIncomeEvent[];
  readonly meta: {
    readonly limit: number;
    readonly cursor: string | null;
    readonly nextCursor: string | null;
    readonly hasMore: boolean;
    readonly totalCount: number;
  };
}
