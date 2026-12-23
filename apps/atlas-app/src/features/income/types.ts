/**
 * APP-26E — Desktop income DTOs (mirror of canonical API contracts).
 * All monetary values are server decimal strings; the UI never computes them.
 */
export interface IncomeBreakdownDto {
  readonly netTotal: string;
  readonly grossTotal: string;
  readonly eventCount: number;
}

export interface IncomeComparativeDto {
  readonly currentPeriod: string;
  readonly priorPeriod: string;
  readonly currentNet: string;
  readonly priorNet: string;
  readonly deltaNet: string;
  readonly deltaPercent: string | null;
  readonly comparable: boolean;
  readonly dataQuality: string;
  readonly reason: string | null;
  readonly note: string | null;
}

export interface IncomeSummaryDto {
  readonly engineVersion: string;
  readonly referenceDate: string;
  readonly scopeCurrency: string;
  readonly excludedForeignEventsCount: number;
  readonly excludedCurrencies: readonly string[];
  readonly receivableBalance: {
    readonly netTotal: string;
    readonly grossTotal: string;
    readonly datedCount: number;
    readonly unknownPaymentDateCount: number;
    readonly unknownPaymentDateNet: string;
  };
  readonly currentMonth: string;
  readonly monthReceived: IncomeBreakdownDto;
  readonly ytdReceived: IncomeBreakdownDto;
  readonly trailing12Months: {
    readonly netIncome: string;
    readonly dataQuality: string;
    readonly windowStart: string;
    readonly windowEnd: string;
    readonly monthlyAverageNet: string | null;
    readonly payingAssetsCount: number;
  };
  readonly annualSummary: { readonly year: number; readonly dataQuality: string };
  readonly comparatives: {
    readonly monthOverMonth: IncomeComparativeDto;
    readonly sameMonthYoY: IncomeComparativeDto;
    readonly ytdYoY: IncomeComparativeDto;
  };
  readonly dataQuality: string;
}

export interface IncomeMonthDto {
  readonly competence: string;
  readonly year: number;
  readonly month: number;
  readonly receivedNet: string;
  readonly provisionedNet: string;
  readonly confirmedTotalNet: string;
  readonly received: IncomeBreakdownDto;
  readonly provisioned: IncomeBreakdownDto;
  readonly dataQuality: string;
}

export interface IncomeMonthlyDto {
  readonly year: number;
  readonly months: readonly IncomeMonthDto[];
  readonly dataQuality: string;
}

export interface IncomeEventDto {
  readonly identityKey: string;
  readonly ticker: string;
  readonly incomeType: string;
  readonly status: string;
  readonly productStatus: string | null;
  readonly currency: string;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly declaredDate: string | null;
  readonly exDate: string | null;
  readonly latestRevisionNumber: number;
  readonly provenance?: {
    readonly sourceType: string;
    readonly sourceName: string;
    readonly sourceReference?: string | null;
    readonly externalId?: string | null;
  };
}

export interface IncomeUpcomingDto {
  readonly referenceDate: string;
  readonly receivableBalance: {
    readonly netTotal: string;
    readonly datedCount: number;
    readonly unknownPaymentDateCount: number;
    readonly unknownPaymentDateNet: string;
  };
  readonly dated: readonly IncomeEventDto[];
  readonly paymentDateUnknown: readonly IncomeEventDto[];
  /** APP-26E-HV01-R1 server temporal partition (falls back to referenceDate split when absent). */
  readonly futureDated?: readonly IncomeEventDto[];
  readonly pastDueUnconfirmed?: readonly IncomeEventDto[];
  readonly futureDatedNetTotal?: string;
  readonly pastDueUnconfirmedNetTotal?: string;
}

export interface IncomeHistoryDto {
  readonly data: readonly IncomeEventDto[];
  readonly meta: { readonly totalCount: number; readonly hasMore: boolean; readonly nextCursor: string | null; readonly limit: number };
}

export interface IncomeHistoryTotalsBucketDto {
  readonly currency: string;
  readonly netTotal: string;
  readonly grossKnownTotal: string | null;
  readonly taxKnownTotal: string | null;
  readonly eventCount: number;
  readonly undiscriminatedCount: number;
}

export interface IncomeHistoryTotalsDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly received: IncomeHistoryTotalsBucketDto;
  readonly provisionedFuture: IncomeHistoryTotalsBucketDto;
  readonly provisionedPastDueUnconfirmed: IncomeHistoryTotalsBucketDto;
  readonly provisionedNoDate: IncomeHistoryTotalsBucketDto;
  readonly filteredCount: number;
  readonly excludedForeignEventsCount: number;
}

export interface AssistedCandidateDto {
  readonly candidateId: string;
  readonly observationFingerprint: string;
  readonly assetId: string;
  readonly ticker: string;
  readonly candidateType: string;
  readonly temporalClassification: string;
  readonly proposedCanonicalStatus: string | null;
  readonly incomeType: string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly rawRate: string | null;
  readonly eligibleQuantity: string | null;
  readonly grossAmount: string | null;
  readonly netAmount: string | null;
  readonly currency: string;
  readonly approvable: boolean;
  readonly blockingReasons: readonly string[];
  readonly sourceProvider: string;
  readonly sourceAuthorityTier: number;
  readonly previewFingerprint: string;
  readonly economicIdentityKey: string | null;
  readonly canonicalIdentityKey?: string | null;
  readonly applicationStatus: string | null;
  readonly latestDecision?: { readonly status?: string } | null;
}

// ---- APP-26F analytics DTOs (mirror of @atlas/income-engine analytics) ----
export interface AnalyticsMonthDto {
  readonly competence: string;
  readonly receivedNet: string;
  readonly cumulativeReceivedNet: string;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly dataQuality: string;
}
export interface AnalyticsYearDto {
  readonly year: number;
  readonly receivedNet: string | null;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly dataQuality: string;
  readonly comparable: boolean;
  readonly comparisonReason: string | null;
  readonly percentChange: string | null;
}
export interface AnalyticsRankingRowDto {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetClass: string;
  readonly receivedNet: string;
  readonly sharePercent: string | null;
  readonly paymentCount: number;
  readonly lastPaymentDate: string | null;
  readonly monthsWithPayment: number;
  readonly registeredMonthlyAverageNet: string | null;
  readonly positionStatus: string;
}
export interface AnalyticsHeatmapDto {
  readonly competences: readonly string[];
  readonly rows: readonly {
    readonly assetId: string;
    readonly ticker: string;
    readonly assetClass: string;
    readonly receivedNet: string;
    readonly cells: readonly {
      readonly competence: string;
      readonly state: string;
      readonly net: string | null;
      readonly paymentCount: number;
    }[];
  }[];
}
export interface AnalyticsCompositionBucketDto {
  readonly key: string;
  readonly label: string;
  readonly netTotal: string;
  readonly sharePercent: string | null;
  readonly eventCount: number;
}
export interface AnalyticsRegularityRowDto {
  readonly assetId: string;
  readonly ticker: string;
  readonly paymentCount: number;
  readonly monthsWithPayment: number;
  readonly lastPaymentDate: string | null;
  readonly observedIntervalMonths: readonly number[];
}
export interface AnalyticsReturnDto {
  readonly key: string;
  readonly valuePercent: string | null;
  readonly status: string;
  readonly reasonCode: string | null;
  readonly reason: string | null;
  readonly basis: string | null;
}
export interface AnalyticsSummaryDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly totalReceivedNet: string;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly monthlyAverage: {
    readonly kind: string;
    readonly value: string | null;
    readonly denominatorMonths: number;
    readonly coveredMonths: number;
    readonly totalMonthsInPeriod: number;
    readonly reasonCode: string | null;
    readonly formula: string;
  };
  readonly bestMonth: { readonly competence: string; readonly receivedNet: string; readonly dataQuality: string } | null;
  readonly bestMonthLabel: string | null;
  readonly trailing12Months: {
    readonly windowStart: string;
    readonly windowEnd: string;
    readonly receivedNet: string;
    readonly dataQuality: string;
    readonly monthlyAverageNet: string | null;
    readonly monthlyAverageKind: string;
    readonly coveredMonths: number;
    readonly denominatorMonths: number;
  };
  readonly returns: readonly AnalyticsReturnDto[];
  readonly goals: {
    readonly monthlyGoalNet: string | null;
    readonly annualGoalNet: string | null;
    readonly progressPercent: string | null;
    readonly monthlyDifferenceNet: string | null;
    readonly progressBasisKind: string;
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
    readonly overallDataQuality: string;
  };
}
export interface AnalyticsTimelineDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly monthlySeries: readonly AnalyticsMonthDto[];
  readonly annualSeries: readonly AnalyticsYearDto[];
}
export interface AnalyticsRankingDto {
  readonly currency: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly totalReceivedNet: string;
  readonly ranking: readonly AnalyticsRankingRowDto[];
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
  readonly regularity: readonly AnalyticsRegularityRowDto[];
  readonly regularityHeatmap: AnalyticsHeatmapDto;
}
export interface AnalyticsCompositionDto {
  readonly currency: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly totalReceivedNet: string;
  readonly compositionByType: readonly AnalyticsCompositionBucketDto[];
  readonly compositionByClass: readonly AnalyticsCompositionBucketDto[];
}
export interface AnalyticsCalendarEventDto {
  readonly identityKey: string;
  readonly ticker: string;
  readonly incomeType: string;
  readonly paymentDate: string | null;
  readonly recordDate: string | null;
  readonly netAmount: string;
  readonly bucket: string;
}
export interface AnalyticsCalendarDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly calendar: {
    readonly year: number;
    readonly months: readonly {
      readonly competence: string;
      readonly receivedNet: string | null;
      readonly receivedCount: number;
      readonly futureNet: string;
      readonly futureCount: number;
      readonly pastDueUnconfirmedNet: string;
      readonly pastDueCount: number;
      readonly dataQuality: string;
      readonly events: readonly AnalyticsCalendarEventDto[];
    }[];
    readonly undated: readonly IncomeEventDto[];
  };
}
export interface AnalyticsAssetDetailDto {
  readonly currency: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly assetDetail: {
    readonly assetId: string;
    readonly ticker: string;
    readonly assetClass: string;
    readonly totalReceivedNet: string;
    readonly paymentCount: number;
    readonly lastPaymentDate: string | null;
    readonly compositionByType: readonly AnalyticsCompositionBucketDto[];
    readonly monthlySeries: readonly AnalyticsMonthDto[];
    readonly annualSeries: readonly AnalyticsYearDto[];
    readonly upcomingCanonical: readonly IncomeEventDto[];
    readonly undatedCanonical: readonly IncomeEventDto[];
    readonly yieldOnCostPercent: string | null;
    readonly yieldOnCostReason: string | null;
  } | null;
}

// ---- APP-26G economic DTOs ----
export interface EconomicMetricDto {
  readonly key: string;
  readonly valuePercent: string | null;
  readonly previousUnverifiedValuePercent?: string | null;
  readonly quality: string;
  readonly numerator: string | null;
  readonly denominator: string | null;
  readonly basis: string | null;
  readonly reasonCode: string | null;
  readonly reason: string | null;
}
export interface AssetEconomicRowDto {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetClass: string;
  readonly proposedAssetClass?: string | null;
  readonly classificationQuality?: string | null;
  readonly currency: string;
  readonly assetCurrency?: string;
  readonly outOfCurrencyScope?: boolean;
  readonly positionStatus: string;
  readonly quantityNow: string | null;
  readonly averageCost: string | null;
  readonly totalCost: string | null;
  readonly costStatus: string;
  readonly quoteClose: string | null;
  readonly quoteDate: string | null;
  readonly quoteProvider: string | null;
  readonly quoteFreshness: string;
  readonly quoteTemporalState?: string;
  readonly quoteAgeDays?: number | null;
  readonly quoteEffectiveDateProven?: boolean | null;
  readonly quoteCapturedAt?: string | null;
  readonly quoteProviderSymbol?: string | null;
  readonly marketValue: string | null;
  readonly ttmReceivedNet: string;
  readonly ttmPerUnitNet: string | null;
  readonly perUnitBasis: string | null;
  readonly yieldOnCost: EconomicMetricDto;
  readonly dividendYield: EconomicMetricDto;
  readonly incomeOnMarketValue: EconomicMetricDto;
  readonly gapReasons: readonly string[];
}
export interface EconomicSummaryDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly ttmWindowStart: string;
  readonly ttmWindowEnd: string;
  readonly ttmCoverageQuality: string;
  readonly yieldOnCostConsolidated: EconomicMetricDto & {
    readonly eligibleAssetsCount: number;
    readonly excludedAssetsCount: number;
    readonly eligibleCostBase: string | null;
    readonly costCoveragePercent: string | null;
  };
  readonly incomeOnCurrentPatrimonyTotal: EconomicMetricDto;
  readonly incomeOnCurrentPatrimonyHeldAssets: EconomicMetricDto;
  readonly coverage: {
    readonly openPositionsCount: number;
    readonly costKnownCount: number;
    readonly costKnownByValuePercent: string | null;
    readonly quoteValidCount: number;
    readonly quoteUpdatedCount: number;
    readonly quoteStaleCount: number;
    readonly quoteInconsistentCount: number;
    readonly outOfCurrencyScopeOpenCount?: number;
    readonly quoteMissingCount?: number;
    readonly quoteInvalidCount?: number;
    readonly quoteFutureDatedCount?: number;
    readonly quoteCurrentExpectedCount?: number;
    readonly perUnitProvenCount: number;
    readonly corporateReconciledCount: number;
    readonly payingAssetsTtmCount: number;
    readonly classificationKnownCount: number;
    readonly assetsInScopeCount: number;
  };
}
/** APP-26H-R1-HV01 — derived pending market-quote recovery queue item. */
export interface PendingMarketQuoteItemDto {
  readonly assetId: string;
  readonly ticker: string;
  readonly assetCurrency: string;
  readonly exchange: string;
  readonly expectedProvider: string;
  readonly quantityNow: string | null;
  readonly preservedQuote: {
    readonly close: string;
    readonly currency: string;
    readonly tradingDate: string;
    readonly provider: string;
    readonly capturedAt: string | null;
  } | null;
  readonly freshness: string;
  readonly temporalState: string;
  readonly reasonCode: string;
  readonly lastAttemptAt: string | null;
  readonly attemptCount: number | null;
  readonly nextAction: string;
}
/** APP-26K financial goal evaluation DTO (server-computed; client only formats). */
export interface FinancialGoalEvaluationDto {
  readonly status: string;
  readonly label: string;
  readonly evaluation: {
    readonly reachedFirstCrossing: boolean;
    readonly reachedSustainable: boolean;
    readonly firstCrossingPeriod: string | null;
    readonly sustainablePeriod: string | null;
    readonly monthsToFirstCrossing: number | null;
    readonly monthsToSustainable: number | null;
    readonly initialMetric: string | null;
    readonly finalMetric: string | null;
    readonly finalIncome: string | null;
    readonly finalTrailing12Average: string | null;
    readonly gapAtEnd: string | null;
    readonly fingerprint: string;
    readonly limitations: readonly string[];
    readonly months: readonly {
      readonly period: string;
      readonly income: string;
      readonly trailing12Average: string | null;
      readonly virtualWealth: string;
      readonly firstCrossing: boolean;
      readonly sustainable: boolean;
    }[];
  };
  readonly simulationTotals: {
    readonly finalVirtualWealth: string;
    readonly cumulativeIncome: string;
    readonly cumulativeReinvested: string;
    readonly cumulativeContributions: string;
    readonly finalCash: string;
  };
  readonly coverage: {
    readonly eligiblePurchaseAssets: number;
    readonly longHorizonAssumptionDependent: boolean;
  };
}

export interface FinancialGoalCompareDto {
  readonly byContribution: readonly {
    readonly label: string;
    readonly reachedFirstCrossing: boolean;
    readonly reachedSustainable: boolean;
    readonly firstCrossingPeriod: string | null;
    readonly sustainablePeriod: string | null;
    readonly finalMetric: string | null;
    readonly gapAtEnd: string | null;
  }[];
  readonly byRate: readonly {
    readonly label: string;
    readonly reachedFirstCrossing: boolean;
    readonly reachedSustainable: boolean;
    readonly firstCrossingPeriod: string | null;
    readonly sustainablePeriod: string | null;
    readonly finalMetric: string | null;
    readonly gapAtEnd: string | null;
  }[];
  readonly label: string;
}

/** APP-26J reinvestment simulation DTO (server-computed; client only formats). */
export interface ReinvestmentSimulationDto {
  readonly kind: string;
  readonly engineVersion: string;
  readonly assumptions: Record<string, unknown>;
  readonly inputFingerprint: string;
  readonly months: readonly {
    readonly period: string;
    readonly income: string;
    readonly reinvested: string;
    readonly withdrawn: string;
    readonly contribution: string;
    readonly closingCash: string;
    readonly virtualWealth: string;
    readonly investedValue: string;
  }[];
  readonly assets: readonly {
    readonly ticker: string;
    readonly appliedClass: string;
    readonly initialQuantity: string;
    readonly finalQuantity: string;
    readonly unitsAdded: string;
    readonly referencePrice: string | null;
    readonly totalIncomeSimulated: string;
    readonly finalMarketValue: string;
    readonly purchaseEligible: boolean;
    readonly limitations: readonly string[];
  }[];
  readonly totals: {
    readonly initialInvestedValue: string;
    readonly finalInvestedValue: string;
    readonly finalCash: string;
    readonly finalVirtualWealth: string;
    readonly cumulativeIncome: string;
    readonly cumulativeReinvested: string;
    readonly cumulativeWithdrawn: string;
    readonly cumulativeContributions: string;
    readonly lastMonthIncome: string | null;
    readonly avgMonthlyIncomeLast12: string | null;
  };
  readonly coverage: {
    readonly eligiblePurchaseAssets: number;
    readonly incomeScalingAssets: number;
    readonly excludedAssets: number;
    readonly renormalized?: boolean;
    readonly longHorizonAssumptionDependent: boolean;
    readonly limitations: readonly string[];
  };
}

export interface ReinvestmentComparisonDto {
  readonly referenceDate: string;
  readonly currency: string;
  readonly scenarios: readonly {
    readonly ratePercent: string;
    readonly finalVirtualWealth: string;
    readonly cumulativeIncome: string;
    readonly cumulativeReinvested: string;
    readonly cumulativeWithdrawn: string;
    readonly finalCash: string;
  }[];
  readonly incremental100vs0Wealth: string;
  readonly label: string;
}

/** APP-26I passive income projection DTO (server-computed; client only formats). */
export interface PassiveIncomeProjectionDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly horizonMonths: number;
  readonly projectionStart: string;
  readonly historicalWindowStart: string;
  readonly assets: readonly {
    readonly assetId: string;
    readonly ticker: string;
    readonly appliedClass: string;
    readonly positionStatus: string;
    readonly method: string;
    readonly quality: string;
    readonly historicalWindow: { readonly start: string; readonly end: string; readonly coveredMonths: number; readonly paymentCount: number };
    readonly announcedKnownTotal: string;
    readonly announcedUnknownCount: number;
    readonly projectedByScenario: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
    readonly monthlyByScenario: readonly { readonly period: string; readonly announced: string | null; readonly announcedUnknown: number; readonly conservative: string | null; readonly base: string | null; readonly upper: string | null }[];
    readonly limitations: readonly string[];
  }[];
  readonly timeline: readonly {
    readonly period: string;
    readonly realized: string | null;
    readonly announced: string | null;
    readonly announcedUnknownCount: number;
    readonly projected: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
    readonly coverage: string;
  }[];
  readonly summary: {
    readonly eligibleAssets: number;
    readonly projectedAssets: number;
    readonly insufficientAssets: number;
    readonly announcedKnownTotal: string;
    readonly announcedUnknownCount: number;
    readonly projectedTotals: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
    readonly realizedLast12Months: string;
    readonly coverageByQuality: Readonly<Record<string, number>>;
  };
  readonly limitations: readonly string[];
}

/** APP-26H-R3 income coverage DTO (server-computed; client only formats). */
export interface IncomeCoverageDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly providers: readonly string[];
  readonly observationCount: number;
  readonly assets: readonly {
    readonly ticker: string;
    readonly appliedClass: string;
    readonly hasCanonicalPaid: boolean;
    readonly hasProviderCoverage: boolean;
    readonly hasFutureCoverage: boolean;
    readonly hasAuthoritativeCoverage: boolean;
    readonly coverageStatus: string;
    readonly gapReasons: readonly string[];
    readonly futureEventCount: number;
    readonly pastDueEventCount: number;
    readonly conflictCount: number;
    readonly lastCanonicalPaymentDate: string | null;
  }[];
  readonly summary: {
    readonly totalAssets: number;
    readonly withCanonicalPaid: number;
    readonly withProviderCoverage: number;
    readonly completeForScope: number;
    readonly partial: number;
    readonly none: number;
    readonly futureEvents: number;
    readonly pastDueUnconfirmed: number;
    readonly conflicts: number;
    readonly duplicatesAvoided: number;
  };
}

/** APP-26H-R2 taxonomy quality/preview DTO (server-computed; client only formats). */
export interface TaxonomyQualityDto {
  readonly referenceDate: string;
  readonly classificationPolicy: string;
  readonly counts: {
    readonly totalAssets: number;
    readonly loadedClassifications: number;
    readonly authoritativeConfirmed: number;
    readonly proposedEconomicReclassifications: number;
    readonly legacyUnreviewed: number;
    readonly exclusiveStatus?: {
      readonly AUTHORITATIVE_CONFIRMED: number;
      readonly PROPOSED_ECONOMIC: number;
      readonly CONFIRMED_WITH_LIMITATIONS_ONLY: number;
      readonly LEGACY_CLASSIFICATION: number;
    };
  };
  readonly periods?: readonly {
    readonly key: string;
    readonly label: string;
    readonly applied: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
    readonly simulated: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
    readonly totalAppliedBRL: string;
    readonly totalSimulatedBRL: string;
  }[];
  readonly proposals: readonly {
    readonly ticker: string;
    readonly appliedClass: string;
    readonly proposedClass: string;
    readonly regulatoryCategory: string | null;
    readonly legalNature: string | null;
    readonly strategy: string | null;
    readonly quality: string;
    readonly reviewStatus: string;
    readonly rationale: string;
  }[];
  readonly preview: {
    readonly applied: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
    readonly simulated: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
  };
  readonly items: readonly {
    readonly ticker: string;
    readonly currency: string;
    readonly appliedClass: string;
    readonly proposedClass: string | null;
    readonly classificationQuality: string;
  }[];
}

export interface PendingMarketQuotesDto {
  readonly items: readonly PendingMarketQuoteItemDto[];
  readonly totalOpen: number;
}

export interface EconomicAssetsDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly rows: readonly AssetEconomicRowDto[];
}
export interface EconomicAssetDetailDto {
  readonly currency: string;
  readonly referenceDate: string;
  readonly row: AssetEconomicRowDto | null;
}

export interface AssistedCandidatesCoverageDto {
  readonly status: string;
  readonly requestedCount: number;
  readonly succeededTickers: readonly string[];
  readonly failedTickers: readonly { ticker: string; code: string; semantics: string }[];
}

export interface AssistedCandidatesDto {
  readonly referenceDate: string;
  readonly writeEnabled: boolean;
  readonly writeMode: string;
  readonly coverage: {
    readonly status: string;
    readonly requestedCount: number;
    readonly succeededTickers: readonly string[];
    readonly failedTickers: readonly { ticker: string; code: string; semantics: string }[];
  };
  readonly breakdown: {
    readonly currency: string;
    readonly entitledReceivableNet: string;
    readonly futureRecordAnnouncedNet: string;
    readonly pastDueUnconfirmedNet: string;
    readonly confirmedReceivedNet: string;
    readonly counts: {
      readonly approvableNew: number;
      readonly approvableRevision: number;
      readonly blocked: number;
      readonly futureRecordDate: number;
      readonly pastDueUnconfirmed: number;
      readonly entitled: number;
      readonly confirmedReceived: number;
    };
  };
  readonly candidates: readonly AssistedCandidateDto[];
}
