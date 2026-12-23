/**
 * Canonical types and DTOs for Portfolio read models in Atlas Desktop.
 * Strictly adheres to decimal strings for all monetary/quantity values.
 */

export interface ValuationMoneyJSON {
  amount: string;
  currency: string;
}

export interface PortfolioDto {
  id: string;
  name: string;
  type?: string;
  description?: string;
  baseCurrency?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PositionQuoteDto {
  assetId: string;
  price: string;
  currency: string;
  asOf: string;
  receivedAt: string;
  source: string;
  status: string;
  freshness: string;
  providerSymbol: string;
}

export interface PositionValuationDto {
  assetId: string;
  accountId: string | null;
  ticker?: string | null;
  assetType?: string | null;
  quantity: string;
  currency: string;
  totalCost: ValuationMoneyJSON | null;
  averageCost: ValuationMoneyJSON | null;
  costBasisStatus: 'KNOWN' | 'INCOMPLETE';
  quote: PositionQuoteDto | null;
  marketValue: ValuationMoneyJSON | null;
  unrealizedGainLoss: ValuationMoneyJSON | null;
  unrealizedGainLossPercent: string | null;
  status: string;
  quoteFreshness: string | null;
  quoteStatus: string | null;
}

export interface CurrencyValuationTotalsDto {
  currency: string;
  marketValue: ValuationMoneyJSON;
  costBasis: ValuationMoneyJSON;
  knownCost: ValuationMoneyJSON;
  unrealizedGainLoss: ValuationMoneyJSON | null;
  unrealizedGainLossPercent: string | null;
  valuedPositionsCount: number;
  unvaluedPositionsCount: number;
  stalePositionsCount: number;
}

export interface PortfolioValuationData {
  portfolioId: string;
  asOf: string | null;
  engineVersion: string;
  valuationVersion: string;
  positions: PositionValuationDto[];
  totalsByCurrency: Record<string, CurrencyValuationTotalsDto>;
  completeness: string;
  summary: {
    totalPositions: number;
    valuedPositions: number;
    unvaluedPositions: number;
    unavailablePositions: number;
    incompleteCostPositions: number;
    stalePositions: number;
    mismatchPositions: number;
    valuationCoveragePercent: string;
    currencies: string[];
  };
  quoteSummary: {
    totalQuotesRequested: number;
    quotesAvailable: number;
    quotesUnavailable: number;
    quotesStale: number;
    marketDataState?: string;
    provider?: string;
  };
}

export interface PortfolioValuationResponse {
  data: PortfolioValuationData;
}

export interface AllocationItem {
  assetId: string;
  ticker?: string;
  assetType?: string;
  currency: string;
  marketValue: ValuationMoneyJSON;
  allocationPercent: string;
  quoteFreshness: string | null;
}

export interface AssetClassAllocationItem {
  assetClass: string;
  currency: string;
  marketValue: ValuationMoneyJSON;
  allocationPercent: string;
  assetCount: number;
}

export interface UnvaluedAssetItem {
  assetId: string;
  ticker?: string;
  assetType?: string;
  currency: string;
  reason: string;
}

export interface CurrencyAllocationBucket {
  currency: string;
  totalMarketValue: ValuationMoneyJSON;
  byAsset: AllocationItem[];
  byAssetClass: AssetClassAllocationItem[];
  unvaluedAssets: UnvaluedAssetItem[];
}

export interface PortfolioAllocationData {
  portfolioId: string;
  asOf: string | null;
  status: 'COMPLETE' | 'PARTIAL' | 'EMPTY';
  valuationCoveragePercent: string;
  currencies: Record<string, CurrencyAllocationBucket>;
}

export interface PortfolioAllocationResponse {
  data: PortfolioAllocationData;
}

export type PerformanceConfidenceStatusDto = 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
export type PerformanceGapSeverityDto = 'INFO' | 'WARNING' | 'BLOCKING';

export interface PerformanceGapDto {
  id?: string;
  traceIds?: string[];
  code: string;
  severity: PerformanceGapSeverityDto;
  fromDate: string;
  toDate: string | null;
  evidenceFromDate?: string;
  evidenceToDate?: string | null;
  ongoing: boolean;
  affectedAssetIds: string[];
  affectedTickers: string[];
  impacts: string[];
  detail?: string;
}

export interface PerformanceConfidenceDto {
  status: PerformanceConfidenceStatusDto;
  gaps: PerformanceGapDto[];
}

export interface PerformanceXirrConfidenceDto {
  status: PerformanceConfidenceStatusDto;
  reason: string | null;
}

export interface CurrencyPerformanceDto {
  currency: string;
  twr: string | null;
  xirr: string | null;
  twrStatus: string;
  xirrStatus: string;
  xirrUnavailableReason?: string | null;
  twrConfidence?: PerformanceConfidenceDto;
  openingConfidence?: PerformanceConfidenceDto;
  xirrConfidence?: PerformanceXirrConfidenceDto;
  status: string;
  dataAvailability: string;
  benchmark?: {
    id: string;
    name: string;
    currency: string;
    return: string | null;
    status: string;
    dataAvailability: string;
  } | null;
  differencePercentagePoints?: string | null;
}

export interface PortfolioPerformanceData {
  portfolioId: string;
  period: { startDate: string; endDate: string };
  currencies: Record<string, CurrencyPerformanceDto>;
  status: string;
  dataAvailability: string;
}

export interface PortfolioPerformanceResponse {
  data: PortfolioPerformanceData;
}

export interface PortfolioHistoryItemDto {
  id: string;
  type: string;
  tradeDate: string;
  currency: string;
  accountId?: string;
  assetId?: string;
  ticker?: string;
  quantity?: string;
  unitPrice?: string | ValuationMoneyJSON;
  totalAmount?: string | ValuationMoneyJSON;
  notes?: string;
}

export interface PortfolioHistoryResponse {
  data: PortfolioHistoryItemDto[];
  meta?: {
    limit: number;
    cursor?: string;
    nextCursor?: string | null;
    hasMore: boolean;
  };
}

export interface IngestionReceiptDto {
  portfolioId?: string;
  requestedAt: string;
  completedAt: string;
  quotesRequested: number;
  quotesUpdated: number;
  quotesFailed: number;
  quotesStale: number;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'EMPTY';
  message?: string;
  // APP-26H-R1-HV01 — real backend receipt fields when present
  rateLimitedAssets?: string[];
  deferredAssets?: string[];
  quotesInserted?: number;
  requestedAssets?: number;
}

// ---------------------------------------------------------------------------
// Opportunity Radar (APP-16F / APP-16H / APP-16I / APP-16I-R1 / APP-16I-R2)
// ---------------------------------------------------------------------------

export type FiiDividendEventStatusDto = 'ANNOUNCED' | 'HISTORICAL_PATTERN' | 'PAID' | 'UNKNOWN';
export type FiiDividendEligibilityStatusDto =
  'ELIGIBLE' | 'RECORD_DATE_TODAY' | 'EX_DIVIDEND' | 'UNKNOWN';
export type FiiReinvestmentChainTypeDto = 'AVAILABLE_CASH_CHAIN' | 'PLANNED_FUTURE_CHAIN';

export interface FiiCashSourceEventDto {
  ticker: string;
  paymentDate: string;
  amountPerShare: number | null;
  source: string;
  paidRecently: boolean;
  estimatedCashReceived?: number | null;
}

export interface FiiDividendCalendarEventDto {
  ticker: string;
  recordDate: string | null;
  exDate: string | null;
  paymentDate: string | null;
  amountPerShare: number | null;
  eventStatus: FiiDividendEventStatusDto;
  source: string;
  announcedAt?: string | null;
  eligibilityStatus: FiiDividendEligibilityStatusDto;
  daysUntilRecordDate: number | null;
  daysUntilPayment: number | null;
  sameMonthReinvestmentCandidate?: boolean;
  reinvestmentSourceTicker?: string | null;
  reinvestmentChainType?: FiiReinvestmentChainTypeDto | null;
  cashAvailableNow?: boolean;
  futureCashExpected?: boolean;
  reinvestmentChainTargetTicker?: string | null;
  reinvestmentEstimatedCash?: number | null;
  reinvestmentOtherSourcesCount?: number;
  isPaymentPending?: boolean;
}

export interface FiiReinvestmentChainDto {
  sourceTicker: string;
  sourcePaymentDate: string;
  targetTicker: string;
  targetRecordDate: string;
  daysGap: number;
  sameMonth: boolean;
  chainType: FiiReinvestmentChainTypeDto;
  cashAvailableNow: boolean;
  futureCashExpected: boolean;
  estimatedCashReceived?: number | null;
}

export interface OpportunityNewsItemDto {
  id: string;
  headline: string;
  source: string;
  publishedAt: string;
  canonicalUrl?: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'MIXED' | 'UNKNOWN';
  relevance: number;
}

export interface OpportunityScoreComponentsDto {
  portfolioFit: number;
  valuation: number | null;
  momentum: number | null;
  priceOpportunity: number | null;
  news: number | null;
  outlook: number | null;
  dividendCalendarFit?: number | null;
}

export interface OpportunityDataProvenanceDto {
  sources: string[];
  coveragePercent: number;
  knownDimensionsCount: number;
  totalDimensionsCount: number;
  hasDividendCalendar?: boolean;
}

export interface NewsSourceRefDto {
  name: string;
  url: string;
  publishedAt?: string;
}

export type PortfolioNewsEventStateType = 'NEW' | 'UPDATED' | 'SEEN' | 'UNCHANGED';

export type NewsEventUpdateReason =
  | 'OFFICIAL_SOURCE_ADDED'
  | 'MATERIALITY_CHANGED'
  | 'SENTIMENT_CHANGED'
  | 'NEW_DOCUMENT_VERSION'
  | 'NEW_MATERIAL_INFORMATION'
  | 'SOURCE_SET_CHANGED';

export interface PortfolioNewsEventDto {
  id: string;
  canonicalEventId: string;
  headline: string;
  summary: string;
  publishedAt: string;
  updatedAt?: string;
  importance: 1 | 2 | 3 | 4 | 5;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'UNKNOWN';
  sentimentScore: number;
  sentimentMethod: string;
  eventType: string;
  assets: string[];
  primaryTickers: string[];
  secondaryTickers: string[];
  sources: NewsSourceRefDto[];
  provider: string;
  sourceType: string;
  official: boolean;
  freshness: 'BREAKING' | 'VERY_RECENT' | 'RECENT' | 'CURRENT' | 'CONTEXT' | 'EXPIRED';
  decayWeight: number;
  materiality?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
  materialityScore?: number;
  materialityReason?: string;
  state?: PortfolioNewsEventStateType;
  firstSeenAt?: string;
  lastObservedAt?: string;
  lastSeenByUserAt?: string | null;
  eventVersionFingerprint?: string;
  isNew?: boolean;
  isUpdated?: boolean;
  isSeen?: boolean;
  updateReasons?: NewsEventUpdateReason[];
}

export interface DailyNewsDigestItemDto {
  id: string;
  canonicalEventId: string;
  ticker: string;
  assets: string[];
  headline: string;
  summary: string;
  eventType: string;
  materiality: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
  materialityScore: number;
  materialityReason: string;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'UNKNOWN';
  sentimentScore: number;
  official: boolean;
  publishedAt: string;
  sourceName: string;
  canonicalUrl?: string;
  sourcesCount: number;
  sources: NewsSourceRefDto[];
  radarImpact?: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  state?: PortfolioNewsEventStateType;
  isNew?: boolean;
  isUpdated?: boolean;
  isSeen?: boolean;
  updateReasons?: NewsEventUpdateReason[];
}

export interface PortfolioDailyNewsDigestDto {
  date: string;
  totalEvents: number;
  materialEventsCount: number;
  attentionEventsCount?: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  routineCount: number;
  affectedAssetsCount: number;
  affectedAssets: string[];
  items: DailyNewsDigestItemDto[];
  newEventsCount?: number;
  newMaterialEventsCount?: number;
  updatedEventsCount?: number;
  seenEventsCount?: number;
}

export interface PortfolioNewsInboxMetricsDto {
  breakingCount: number;
  recentCount: number;
  officialCount: number;
  highImportanceCount: number;
  materialCount?: number;
  criticalCount?: number;
  highCount?: number;
  mediumCount?: number;
  routineCount?: number;
  newEventsCount?: number;
  newMaterialEventsCount?: number;
  updatedEventsCount?: number;
  seenEventsCount?: number;
  totalAuditedAssets: number;
  assetsWithNews: number;
  assetsWithoutNews: number;
  officialCoverageCount?: number;
  providerStatus: {
    brapiNewsAvailable: boolean;
    brapiNewsStatus: string;
    officialStatus?: string;
    cvmStatus?: string;
    fnetStatus?: string;
    fallbackActive: boolean;
    providersUsed: string[];
  };
}

export interface PortfolioNewsAlertCandidateDto {
  portfolioId: string;
  canonicalEventId: string;
  eventVersionFingerprint: string;
  alertIdentityKey: string;
  state: 'NEW' | 'UPDATED';
  materiality: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
  ticker: string;
  headline: string;
  materialityReason?: string;
  official: boolean;
  officialSourceLabel?: string;
  publishedAt: string;
}

export interface PortfolioNewsAlertsMetaDto {
  baselineInitializedAt: string | null;
  pendingEligibleCount: number;
  eligibleEvents: PortfolioNewsAlertCandidateDto[];
}

export type PortfolioNewsAlertHistoryStatusDto =
  'DELIVERED' | 'DELIVERY_FAILED' | 'PERMISSION_DENIED' | 'UNSUPPORTED' | 'UNAVAILABLE';

export type PortfolioNewsAlertTypeDto =
  | 'CRITICAL_NEW'
  | 'CRITICAL_UPDATE'
  | 'MATERIAL_NEW'
  | 'MATERIAL_UPDATE'
  | 'MATERIAL_BATCH_SUMMARY';

export interface PortfolioNewsAlertAuditItemDto {
  canonicalEventId: string;
  eventVersionFingerprint: string;
  ticker?: string;
  eventState?: 'NEW' | 'UPDATED';
  materiality?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
  alertType?: PortfolioNewsAlertTypeDto;
  headlineSnapshot?: string;
  materialityReasonSnapshot?: string | null;
  sourceLabelSnapshot?: string | null;
  claimedAt?: string | null;
  attemptedAt?: string;
  deliveredAt?: string | null;
  notificationId?: string | null;
  batchEventCount?: number;
  batchTickers?: string[];
  alertAttemptId?: string;
  deliveryStatus?: PortfolioNewsAlertHistoryStatusDto;
  failureReason?: string | null;
}

export interface PortfolioNewsAlertHistoryItemDto {
  id: string;
  alertAttemptId: string;
  ticker: string;
  canonicalEventId: string;
  eventVersionFingerprint: string;
  eventState: 'NEW' | 'UPDATED';
  materiality: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
  alertType: PortfolioNewsAlertTypeDto;
  deliveryStatus: PortfolioNewsAlertHistoryStatusDto;
  headline: string;
  materialityReason: string | null;
  sourceLabel: string | null;
  notificationId: string | null;
  batchEventCount: number;
  batchTickers: string[];
  claimedAt: string | null;
  attemptedAt: string;
  deliveredAt: string | null;
  failureReason: string | null;
}

export interface PortfolioNewsAlertHistoryMetricsDto {
  totalCount: number;
  deliveredCount: number;
  failedCount: number;
  criticalCount: number;
  highCount: number;
}

export interface PortfolioNewsAlertHistoryResponseDto {
  items: PortfolioNewsAlertHistoryItemDto[];
  nextCursor: string | null;
  hasMore: boolean;
  metrics: PortfolioNewsAlertHistoryMetricsDto;
  historyAvailableSince: string | null;
}

export interface PortfolioNewsStateSummaryDto {
  initialized: boolean;
  initializedAt: string | null;
  lastRefreshedAt: string | null;
  alertsInitializedAt?: string | null;
  newEventsCount: number;
  newMaterialEventsCount: number;
  updatedEventsCount: number;
  seenEventsCount: number;
}

export interface PortfolioNewsInboxResponseDto {
  events: PortfolioNewsEventDto[];
  totalEvents: number;
  byAssetCount: Record<string, number>;
  metrics: PortfolioNewsInboxMetricsDto;
  digest?: PortfolioDailyNewsDigestDto;
  assetDailyStatus?: Record<string, string>;
  newsState?: PortfolioNewsStateSummaryDto;
  alertsMeta?: PortfolioNewsAlertsMetaDto;
  asOf: string;
}

export interface OpportunityRadarItemDto {
  ticker: string;
  name: string;
  assetId: string;
  assetType: 'STOCK' | 'FII';
  currentPrice: string;
  dailyChangePercent: number | null;
  portfolioWeight: number;
  portfolioQuantity: string;
  marketValue: string;
  score: number;
  marketScore?: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';
  components: OpportunityScoreComponentsDto;
  positives: string[];
  risks: string[];
  news: OpportunityNewsItemDto[];
  effectiveNewsEvents?: PortfolioNewsEventDto[];
  dividendCalendar?: FiiDividendCalendarEventDto;
  recentPaidDividends?: FiiCashSourceEventDto[];
  dataFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
  dataProvenance?: OpportunityDataProvenanceDto;
  updatedAt: string;
}

export interface ExternalRadarItemDto extends OpportunityRadarItemDto {
  marketScore: number;
  portfolioFit: null;
  source: 'EXTERNAL';
  sector: string | null;
  subsector: string | null;
  coverageState: string;
  quoteDate: string | null;
}

export interface LatestRadarChangeDto {
  deltaPoints: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT' | null;
  hasComparableHistory: boolean;
  reason: 'INSUFFICIENT_HISTORY' | 'MODEL_VERSION_MISMATCH' | 'MISSING_MARKET_SCORE' | null;
  latestAnalyzedAt: string | null;
  previousAnalyzedAt: string | null;
  modelVersion: string | null;
}

export interface OpportunityRadarResponseDto {
  portfolioId: string;
  analysisDate: string;
  updatedAt: string;
  modelVersion: string;
  totalEligible: number;
  totalRanked: number;
  items: OpportunityRadarItemDto[];
  fiiItems?: OpportunityRadarItemDto[];
  fiiCoveragePercent?: number;
  totalFiiEligible?: number;
  totalFiiRanked?: number;
  /** Top Ações ranking (APP-22E-R2): qualified STOCK items, same comparator. */
  stockItems?: OpportunityRadarItemDto[];
  stockCoveragePercent?: number;
  totalStockEligible?: number;
  totalStockRanked?: number;
  reinvestmentChains?: FiiReinvestmentChainDto[];
  allRecentPaidSources?: FiiCashSourceEventDto[];
  dividendCalendarStrategyEnabled?: boolean;
  lowConfidenceItems?: OpportunityRadarItemDto[];
  externalItems?: ExternalRadarItemDto[];
  /** APP-24B-R3 — every scored eligible external asset for the screeners. */
  externalUniverse?: ExternalRadarItemDto[];
  externalCoverage?: { eligible: number; analyzed: number; limited: boolean };
  /** APP-24B-R3 — latest market-score delta per asset, computed server-side. */
  latestChanges?: Record<string, LatestRadarChangeDto>;
  /** Full evaluated universe (all confidences) for honest empty-state semantics. */
  allEvaluatedItems?: OpportunityRadarItemDto[];
  overallCoveragePercent?: number;
  /** Provider health snapshot attached when news fetch degraded/failed. */
  newsProviderStatus?: PortfolioNewsInboxMetricsDto['providerStatus'];
  disclaimer: string;
}

export type DecisionTierDto = 'HIGH_PRIORITY' | 'REVIEW' | 'WATCH' | 'INSUFFICIENT_DATA';

export type DecisionChangeTypeDto =
  | 'SCORE_UP'
  | 'SCORE_DOWN'
  | 'RANK_UP'
  | 'RANK_DOWN'
  | 'NEW_MATERIAL_NEWS'
  | 'UPDATED_MATERIAL_NEWS'
  | 'CONFIDENCE_CHANGED'
  | 'CALENDAR_CHANGED';

export interface DecisionRecentChangeDto {
  type: DecisionChangeTypeDto;
  label: string;
  source?: string;
  isOfficial?: boolean;
  canonicalUrl?: string;
}

export interface PortfolioDecisionPriorityItemDto {
  rank: number;
  assetId: string;
  ticker: string;
  name: string;
  assetType: 'STOCK' | 'FII';
  opportunityScore: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';
  decisionTier: DecisionTierDto;
  whyNow: string[];
  cautions: string[];
  dataGaps: string[];
  recentChanges: DecisionRecentChangeDto[];
  allocationContext?: {
    portfolioWeight: number;
    classWeight?: number;
    targetWeight?: number;
    gapPercent?: number;
  };
  dividendContext?: {
    recordDate: string | null;
    paymentDate: string | null;
    eligibilityStatus: string;
    amountPerShare: number | null;
    estimatedRecentCash: number | null;
  };
  newsContext?: {
    headline: string;
    source: string;
    isOfficial: boolean;
    aggregator?: string;
    canonicalUrl?: string;
    materiality?: string;
    state?: string;
  };
}

export interface FiiCashRotationBriefDto {
  hasRecentPaidCash: boolean;
  estimatedRecentCashTotal: number | null;
  sourceTickers: string[];
  targetTicker: string | null;
  targetRecordDate: string | null;
  targetPaymentDate: string | null;
  summaryText: string;
}

export interface DecisionBriefContributionContextDto {
  plannedAmount: string | null;
  currency: string;
  source: 'CONTRIBUTION_GOAL' | 'USER_SIMULATION' | 'NONE';
  simulationNote: string | null;
}

export interface DecisionBriefDataQualityDto {
  label: 'BOA' | 'PARCIAL' | 'LIMITADA';
  sufficientCount: number;
  incompleteCount: number;
  totalAssets: number;
  priceCoveragePercent: number;
  fundamentalsCoveragePercent: number;
  newsCoveragePercent: number;
  officialProviderStatus?: string | null;
}

export interface PortfolioDailyDecisionBriefDto {
  portfolioId: string;
  asOf: string;
  generatedAt: string;
  modelVersion: string;
  comparisonBasis: 'PREVIOUS_ANALYSIS' | 'INITIAL_BASELINE';
  summary: string[];
  topPriorities: PortfolioDecisionPriorityItemDto[];
  allEvaluatedCount: number;
  fiiRotation?: FiiCashRotationBriefDto;
  recentMaterialChanges: Array<{
    ticker: string;
    type: DecisionChangeTypeDto;
    label: string;
    isOfficial: boolean;
    source?: string;
    canonicalUrl?: string;
  }>;
  contributionContext: DecisionBriefContributionContextDto;
  dataQuality: DecisionBriefDataQualityDto;
}

export interface ContributionAllocationItemDto {
  rank: number;
  assetId: string;
  ticker: string;
  name: string;
  assetType: 'STOCK' | 'FII';
  decisionTier: DecisionTierDto;
  opportunityScore: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';
  targetAmount: string;
  targetCents: number;
  allocationPercent: number;
  estimatedUnits: number | null;
  unitPrice: string | null;
  roundingResidualCents: number;
  reasons: string[];
  cautions: string[];
}

export interface ContributionAllocationExcludedAssetDto {
  assetId: string;
  ticker: string;
  name: string;
  decisionTier: DecisionTierDto;
  reason: string;
}

export interface ContributionAllocationSimulationDataQualityDto {
  eligibleAssetsCount: number;
  allocatedAssetsCount: number;
  excludedAssetsCount: number;
  priceUsableCount: number;
}

export interface ContributionAllocationSimulationDto {
  portfolioId: string;
  asOf: string;
  contributionAmount: string;
  currency: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  allocatedCents: number;
  unallocatedCents: number;
  totalCents: number;
  allocations: ContributionAllocationItemDto[];
  excludedAssets: ContributionAllocationExcludedAssetDto[];
  assumptions: string[];
  warnings: string[];
  dataQuality: ContributionAllocationSimulationDataQualityDto;
  modelVersion: string;
}
export type ContributionScenarioModeDto = 'CAUTIOUS' | 'BALANCED' | 'OPPORTUNITY_FOCUS';

export interface ContributionScenarioDto {
  id: ContributionScenarioModeDto;
  label: string;
  description: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  allocatedCents: number;
  unallocatedCents: number;
  totalCents: number;
  allocations: ContributionAllocationItemDto[];
  excludedAssets: ContributionAllocationExcludedAssetDto[];
  assumptions: string[];
  warnings: string[];
}

export interface ContributionScenarioComparisonDto {
  portfolioId: string;
  contributionAmount: string;
  currency: string;
  asOf: string;
  scenarios: ContributionScenarioDto[];
  comparisonInsights: string[];
  commonWarnings: string[];
  dataQuality: ContributionAllocationSimulationDataQualityDto;
  modelVersion: string;
}
// APP-16V: Projected Portfolio After Contribution
export interface ProjectedClassAllocationDto {
  classId: string;
  label: string;
  beforeValue: string;
  afterValue: string;
  beforeCents: number;
  afterCents: number;
  beforeWeightPercent: number;
  afterWeightPercent: number;
  targetWeightPercent?: number;
  beforeGapPercent?: number;
  afterGapPercent?: number;
  gapImprovementPercent?: number;
  status: 'IMPROVED' | 'WORSENED' | 'UNCHANGED' | 'NO_TARGET';
  isPartial?: boolean;
  incompletePositionCount?: number;
}

export interface ProjectedAssetAllocationDto {
  assetId: string;
  ticker: string;
  name: string;
  assetType: 'STOCK' | 'FII' | string;
  beforeValue: string | null;
  simulatedContribution: string;
  afterValue: string | null;
  beforeCents: number | null;
  contributionCents: number;
  afterCents: number | null;
  beforeWeightPercent: number | null;
  afterWeightPercent: number | null;
  deltaWeightPercent: number | null;
  dataFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
  isValued?: boolean;
  projectionStatus?: 'VALUED' | 'INCOMPLETE';
}

export interface TargetProgressSummaryDto {
  improvedCount: number;
  worsenedCount: number;
  unchangedCount: number;
  largestResidualGap?: { classId: string; gapPercent: number } | null;
  closestToTarget?: { classId: string; gapPercent: number } | null;
}

export interface ConcentrationProjectionDto {
  largestAssetTickerBefore: string | null;
  largestAssetTickerAfter: string | null;
  largestAssetWeightBefore: number;
  largestAssetWeightAfter: number;
  top3WeightBefore: number;
  top3WeightAfter: number;
  deltaLargestAssetWeight: number;
  deltaTop3Weight: number;
}

export interface ProjectionDataQualityDto {
  totalAssets: number;
  valuedAssets: number;
  incompleteAssets: number;
  quoteFreshCount: number;
  quoteStaleCount: number;
  quoteUnknownCount?: number;
  projectionComplete: boolean;
  weightBasis?: 'FULL_PORTFOLIO' | 'VALUED_POSITIONS_ONLY';
}

export interface ProjectedPortfolioStateDto {
  portfolioMarketValue: string;
  investedAssetValue: string;
  investedAssetCents: number;
  classWeights: Record<string, number>;
  assetWeights: Record<string, number>;
}

export interface ProjectedPortfolioAfterContributionDto {
  portfolioId: string;
  asOf: string;
  scenarioId?: string;
  scenarioLabel?: string;
  contributionAmount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  totalCents: number;
  allocatedCents: number;
  unallocatedCents: number;
  before: ProjectedPortfolioStateDto;
  after: ProjectedPortfolioStateDto;
  deltas: {
    investedAssetValueDelta: string;
    investedAssetCentsDelta: number;
  };
  classProjection: ProjectedClassAllocationDto[];
  assetProjection: ProjectedAssetAllocationDto[];
  concentration: ConcentrationProjectionDto;
  targetProgress: TargetProgressSummaryDto;
  warnings: string[];
  dataQuality: ProjectionDataQualityDto;
  modelVersion: string;
}
export interface ProjectedPortfolioScenarioComparisonDto {
  portfolioId: string;
  asOf: string;
  contributionAmount: string;
  currency: string;
  before: ProjectedPortfolioStateDto;
  scenarios: Array<{
    scenarioId: string;
    scenarioLabel: string;
    description: string;
    projection: ProjectedPortfolioAfterContributionDto;
  }>;
  comparisonInsights: string[];
  commonWarnings: string[];
  dataQuality: ProjectionDataQualityDto;
  modelVersion: string;
}
export type ContributionPlanAssetStatusDto =
  'NOT_STARTED' | 'PARTIAL' | 'COMPLETE' | 'OVER_PLAN' | 'UNPLANNED';

export interface ContributionPlanAssetProgressDto {
  assetId: string;
  ticker: string;
  name: string;
  assetType: 'STOCK' | 'FII' | string;
  plannedCents: number;
  actualCents: number;
  remainingCents: number;
  overPlanCents: number;
  completionPercent: number;
  cappedCompletionPercent: number;
  status: ContributionPlanAssetStatusDto;
  tradeCount: number;
}

export interface ContributionPlanOverallProgressDto {
  plannedCents: number;
  actualCents: number;
  remainingCents: number;
  overPlanCents: number;
  completionPercent: number;
  cappedCompletionPercent: number;
  plannedAmount: string;
  actualAmount: string;
  remainingAmount: string;
  overPlanAmount: string;
  status: 'NOT_STARTED' | 'PARTIAL' | 'COMPLETE' | 'OVER_PLAN';
}

export interface ContributionPlanDeviationItemDto {
  assetId: string;
  ticker: string;
  name: string;
  plannedCents: number;
  actualCents: number;
  deltaCents: number;
  deltaAmount: string;
  deltaPercent: number;
  isUnplanned: boolean;
  isOverPlan: boolean;
}

export interface ContributionPlanTransactionSummaryDto {
  id: string;
  accountId: string;
  assetId: string;
  ticker?: string;
  type: string;
  tradeDate: string;
  amountCents: number;
  amount: string;
  currency: string;
}

export interface ContributionPlanDataQualityDto {
  valuationQuality: 'FULL_PORTFOLIO' | 'VALUED_POSITIONS_ONLY';
  totalPositions: number;
  valuedPositions: number;
  incompletePositions: number;
  isPartialValuation: boolean;
  trackedPurchaseCount: number;
  excludedSellCount: number;
  excludedOutOfPeriodCount: number;
  confirmedLinkCount?: number;
  rejectedLinkCount?: number;
  candidateLinkCount?: number;
  currencyMismatchCount?: number;
}

export interface ContributionPlanProgressDto {
  portfolioId: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  asOf: string;
  plan: {
    id?: string;
    portfolioId: string;
    periodStart: string;
    periodEnd: string;
    plannedCents: number;
    plannedAmount: string;
    currency: string;
    source: string;
    baselineMode: 'PERSISTED_PLAN' | 'LIVE_SIMULATION' | 'NO_PLAN';
    baselineStable: boolean;
    plannedDate?: string;
    allocations: Array<{
      assetId: string;
      ticker: string;
      name: string;
      assetType: 'STOCK' | 'FII' | string;
      plannedCents: number;
      plannedAmount: string;
      plannedPercent: number;
    }>;
    categoryAllocations?: Array<{
      category: string;
      plannedCents: number;
      plannedAmount: string;
      actualCents: number;
      remainingCents: number;
      overPlanCents: number;
      completionPercent: number;
      status: 'NOT_STARTED' | 'PARTIAL' | 'COMPLETE' | 'OVER_PLAN';
    }>;
    isCategoryLevelPlan?: boolean;
    createdAt?: string;
  };
  overall: ContributionPlanOverallProgressDto;
  assets: ContributionPlanAssetProgressDto[];
  unplannedAssets: ContributionPlanAssetProgressDto[];
  categories?: Array<{
    category: string;
    plannedCents: number;
    plannedAmount: string;
    actualCents: number;
    remainingCents: number;
    overPlanCents: number;
    completionPercent: number;
    status: 'NOT_STARTED' | 'PARTIAL' | 'COMPLETE' | 'OVER_PLAN';
  }>;
  deviations: ContributionPlanDeviationItemDto[];
  largestDeviations: string[];
  observedTransactions: ContributionPlanTransactionSummaryDto[];
  structuralProgress: {
    hasTargetContext: boolean;
    plannedProjectedGaps?: Record<string, { classId: string; gapPercent: number }>;
    currentActualGaps?: Record<string, { classId: string; gapPercent: number }>;
    improvedClassesCount?: number;
    worsenedClassesCount?: number;
    attributionDisclaimer: string;
  };
  dataQuality: ContributionPlanDataQualityDto;
  warnings: string[];
  assumptions: string[];
  sourceTransparencyNote: string;
  cashSourceLimitationNote: string;
  modelVersion: string;
}
export interface ContributionPlanSelectionCandidateDto {
  id: string;
  name: string;
  plannedDate: string;
  status: string;
  currency: string;
  totalPlannedAmount: string;
  createdAt: string;
}

export interface ContributionPlanSelectionRequiredErrorDetails {
  period?: string;
  candidates?: ContributionPlanSelectionCandidateDto[];
}

export interface ContributionPlanMonthlyReviewCategoryProgressDto {
  category: string;
  plannedCents: number;
  plannedAmount: string;
  confirmedCents: number;
  confirmedAmount: string;
  candidateCents: number;
  candidateAmount: string;
  remainingCents: number;
  remainingAmount: string;
  overPlanCents: number;
  overPlanAmount: string;
  confirmedCompletionPercent: number;
  potentialCompletionPercent: number;
  status: 'NOT_STARTED' | 'PARTIAL' | 'COMPLETE' | 'OVER_PLAN';
}

export interface ContributionPlanMonthlyReviewTransactionItemDto {
  id: string;
  accountId: string;
  assetId: string;
  ticker?: string;
  type: string;
  tradeDate: string;
  amountCents: number;
  amount: string;
  currency: string;
  category: string;
  linkStatus?: 'CONFIRMED' | 'REJECTED' | 'CANDIDATE';
}

export interface ContributionPlanMonthlyReviewCloseReadinessDto {
  canClose: boolean;
  blockers: string[];
  warnings: string[];
  requiresPendingCandidatesAcknowledgement: boolean;
  requiresEarlyCloseAcknowledgement: boolean;
}

export interface ContributionPlanMonthlyReviewDto {
  plan: {
    id: string;
    name: string;
    plannedDate: string;
    status: 'PLANNED' | 'COMPLETED';
    currency: string;
    completedAt?: string | null;
    createdAt?: string;
  };
  period: string;
  status: 'PLANNED' | 'COMPLETED';
  completedAt?: string | null;
  asOf: string;

  plannedCents: number;
  plannedAmount: string;
  confirmedCents: number;
  confirmedAmount: string;
  candidateCents: number;
  candidateAmount: string;
  rejectedCents: number;
  rejectedAmount: string;
  remainingCents: number;
  remainingAmount: string;
  overPlanCents: number;
  overPlanAmount: string;

  completionPercent: number;
  potentialCompletionPercent: number;

  confirmedTransactions: ContributionPlanMonthlyReviewTransactionItemDto[];
  candidateTransactions: ContributionPlanMonthlyReviewTransactionItemDto[];
  rejectedTransactions: ContributionPlanMonthlyReviewTransactionItemDto[];

  categoryProgress: ContributionPlanMonthlyReviewCategoryProgressDto[];
  deviations: ContributionPlanDeviationItemDto[];
  largestDeviations: string[];

  closeReadiness: ContributionPlanMonthlyReviewCloseReadinessDto;
  dataQuality: ContributionPlanDataQualityDto & {
    trackingQuality: 'COMPLETE_LINK_REVIEW' | 'HAS_PENDING_CANDIDATES';
  };
  warnings: string[];
  assumptions: string[];
  safeCopy: {
    statusNote: string;
    completionDistinctionNote: string;
    immutableHistoryNote: string;
  };
  modelVersion: string;
}
export interface MoneyByCurrencyItem {
  currency: string;
  cents: number;
  amount: string;
  transactionCount?: number;
}

export type MoneyByCurrency = Record<string, MoneyByCurrencyItem>;

export interface PortfolioMonthlyProgressGoalDto {
  amount: string;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceId: string;
}

export interface MonthlyPlanEntryDto {
  id: string;
  name: string;
  plannedDate: string;
  currency: string;
  status: 'PLANNED' | 'COMPLETED' | 'CANCELLED';
  completedAt?: string | null;
  plannedCents: number;
  plannedAmount: string;
  confirmedCents: number;
  confirmedAmount: string;
  candidateCents: number;
  candidateAmount: string;
  candidateTransactionCount?: number;
  rejectedCents: number;
  rejectedAmount: string;
  completionPercent: number;
  baselineStable: boolean;
}

export interface PortfolioMonthlyProgressEntryDto {
  competence: string;
  goal: PortfolioMonthlyProgressGoalDto | null;
  plans: MonthlyPlanEntryDto[];
  monetaryAggregateMode?: 'SINGLE_CURRENCY' | 'MULTI_CURRENCY';
  monetaryCurrency?: string | null;
  totalPlannedCents: number | null;
  totalPlannedAmount: string | null;
  totalConfirmedCents: number | null;
  totalConfirmedAmount: string | null;
  totalCandidateCents: number | null;
  totalCandidateAmount: string | null;
  totalCandidateTransactionCount?: number;
  purchaseActivityCents: number | null;
  purchaseActivityAmount: string | null;
  purchaseTransactionCount: number;
  unlinkedPurchaseActivityCents?: number | null;
  unlinkedPurchaseActivityAmount?: string | null;
  sellActivityCents: number | null;
  sellActivityAmount: string | null;
  sellTransactionCount: number;
  completedPlanCount: number;
  openPlanCount: number;
  monthStatus: 'NO_GOAL' | 'GOAL_ONLY' | 'PLAN_OPEN' | 'PLAN_COMPLETED' | 'MULTIPLE_PLANS';
  plannedByCurrency?: MoneyByCurrency;
  confirmedByCurrency?: MoneyByCurrency;
  candidateByCurrency?: MoneyByCurrency;
  purchaseActivityByCurrency?: MoneyByCurrency;
  sellActivityByCurrency?: MoneyByCurrency;
  unlinkedPurchaseActivityByCurrency?: MoneyByCurrency;
  dataQuality: {
    ledgerAvailable: boolean;
    planHistoryAvailable: boolean;
    goalHistoryAvailable: boolean;
    valuationHistoryAvailable: boolean;
    currencyMismatchCount?: number;
  };
  warnings: string[];
}

export interface MonthlyProgressSummaryDto {
  monthsCount: number;
  goalsConfiguredMonths: number;
  monetaryAggregateMode?: 'SINGLE_CURRENCY' | 'MULTI_CURRENCY';
  monetaryCurrency?: string | null;
  totalGoalCents: number | null;
  totalGoalAmount: string | null;
  totalPlannedCents: number | null;
  totalPlannedAmount: string | null;
  totalConfirmedCents: number | null;
  totalConfirmedAmount: string | null;
  totalPurchaseActivityCents: number | null;
  totalPurchaseActivityAmount: string | null;
  plansCreated: number;
  plansCompleted: number;
  totalGoalByCurrency?: MoneyByCurrency;
  totalPlannedByCurrency?: MoneyByCurrency;
  totalConfirmedByCurrency?: MoneyByCurrency;
  totalCandidateByCurrency?: MoneyByCurrency;
  totalPurchaseActivityByCurrency?: MoneyByCurrency;
  totalSellActivityByCurrency?: MoneyByCurrency;
  totalUnlinkedPurchaseActivityByCurrency?: MoneyByCurrency;
}

export interface PortfolioMonthlyProgressTimelineDto {
  portfolioId: string;
  fromMonth: string;
  toMonth: string;
  summary: MonthlyProgressSummaryDto;
  months: PortfolioMonthlyProgressEntryDto[];
  currentPortfolioState?: {
    valuationQuality: 'FULL_PORTFOLIO' | 'VALUED_POSITIONS_ONLY';
    totalEquity?: string;
    totalPositions: number;
    valuedPositions: number;
    currentPositions: Array<{
      assetId: string;
      ticker: string;
      weightPercent: number;
    }>;
  };
  historyCapabilities: {
    valuationHistory: 'UNAVAILABLE';
    allocationHistory: 'UNAVAILABLE';
    targetHistory: 'UNAVAILABLE';
    contributionPlanHistory: 'AVAILABLE';
    contributionGoalHistory: 'AVAILABLE';
  };
  safeCopy: {
    historicalValuationNote: string;
    historicalTargetNote: string;
    cashSourceNote: string;
    multiCurrencyNote: string;
  };
  modelVersion: string;
}
// ---------------------------------------------------------------------------
// APP-16Z: Historical Contribution Insights & Goal Consistency
// ---------------------------------------------------------------------------

export interface HistoricalContributionInsightItemDto {
  code: string;
  severity: 'INFO' | 'ATTENTION';
  title: string;
  description: string;
  supportingMetrics?: Record<string, string | number | boolean>;
}

export interface HistoricalGoalCoverageDto {
  monthsInRange: number;
  monthsWithGoal: number;
  coveragePercent: number;
}

export interface HistoricalPlanCoverageDto {
  monthsInRange: number;
  monthsWithGoal: number;
  monthsWithPlan: number;
  monthsWithGoalButNoPlan: number;
  planCoveragePercent: number;
}

export interface HistoricalPlanCompletionDto {
  plansCreated: number;
  plansCompleted: number;
  plansOpen: number;
  plansCancelled: number;
  plansClosedInSameMonth: number;
  plansClosedLater: number;
}

export interface HistoricalExecutionDistributionDto {
  noConfirmedActivityCount: number;
  belowPlanCount: number;
  nearPlanCount: number;
  atPlanCount: number;
  abovePlanCount: number;
  totalPlansEvaluated: number;
}

export interface HistoricalActivityConsistencyDto {
  monthsWithPurchaseActivity: number;
  monthsWithoutPurchaseActivity: number;
  activityRatePercent: number;
}

export interface HistoricalGoalMonthActivityDto {
  monthsWithGoal: number;
  monthsWithGoalAndPurchaseActivity: number;
  monthsWithGoalWithoutPurchaseActivity: number;
  activityRateInGoalMonthsPercent: number;
}

export interface HistoricalCandidateReviewDto {
  monthsWithCandidates: number;
  plansWithCandidates: number;
  openPlansWithCandidates: number;
  completedPlansWithCandidates: number;
  candidateTransactionCount: number;
  candidateByCurrency: MoneyByCurrency;
}

export interface HistoricalMoneyByCurrencyDto {
  plannedByCurrency: MoneyByCurrency;
  confirmedByCurrency: MoneyByCurrency;
  candidateByCurrency: MoneyByCurrency;
  purchaseActivityByCurrency: MoneyByCurrency;
  confirmedToPlannedPercentByCurrency: Record<
    string,
    {
      plannedCents: number;
      confirmedCents: number;
      percent: number;
    }
  >;
}

export interface HistoricalStreaksDto {
  longestPurchaseActivityStreak: number;
  currentPurchaseActivityStreak: number;
  longestGoalMonthWithActivityStreak: number;
}

export interface HistoricalPlanCreationPatternDto {
  monthsWithMultiplePlans: number;
}

export interface HistoricalContributionInsightsDto {
  portfolioId: string;
  period: {
    fromMonth: string;
    toMonth: string;
    monthsInRange: number;
  };
  overview: {
    monthsInRange: number;
    monthsWithGoal: number;
    monthsWithPlan: number;
    monthsWithPurchaseActivity: number;
    monthsWithConfirmedPlanActivity: number;
    patternInsightsAvailable: boolean;
  };
  goalCoverage: HistoricalGoalCoverageDto;
  planCoverage: HistoricalPlanCoverageDto;
  planCompletion: HistoricalPlanCompletionDto;
  executionDistribution: HistoricalExecutionDistributionDto;
  activityConsistency: HistoricalActivityConsistencyDto;
  goalMonthActivity: HistoricalGoalMonthActivityDto;
  candidateReview: HistoricalCandidateReviewDto;
  moneyByCurrency: HistoricalMoneyByCurrencyDto;
  streaks: HistoricalStreaksDto;
  planCreationPattern: HistoricalPlanCreationPatternDto;
  insights: HistoricalContributionInsightItemDto[];
  dataQuality: {
    historicalValuationAvailable: false;
    historicalTargetsAvailable: false;
    monthsAnalyzed: number;
    monthsWithLedgerData: number;
    currencyMismatchCount: number;
  };
  safeCopy: {
    historicalValuationNote: string;
    historicalTargetNote: string;
    cashSourceNote: string;
    multiCurrencyNote: string;
    behavioralScoringNote: string;
  };
  modelVersion: string;
}

// --- Foreign Performance Types (APP-23C-R4A-R14) ---

export type ForeignPerformanceConfidenceStatus = 'COMPLETE' | 'PARTIAL' | 'UNKNOWN';

export interface ForeignPerformanceCorporateAction {
  ticker: string;
  type: string;
  ratio?: string;
  tradeDate: string;
  notes: string;
}

export interface ForeignPerformancePosition {
  assetId: string;
  ticker: string;
  name: string;
  exchange: string;
  currency: string;
  quantity: string;
  averageCost: string;
  costBasis: string;
  currentPrice: string | null;
  marketValue: string | null;
  unrealizedGainLoss: string | null;
  unrealizedGainLossPercent: string | null;
  realizedGainLoss: string;
  grossIncome: string;
  foreignWithholding: string;
  netIncome: string;
  totalReturn: string | null;
  totalReturnPercent: string | null;
  quoteSource: string;
  quoteStatus: string;
  quoteDate: string | null;
  hasCorporateAction: boolean;
  corporateActionSummary: string | null;
  confidence: ForeignPerformanceConfidenceStatus;
  documentaryStatus: string;
  documentaryGap: string | null;
  notes: string | null;
}

export interface ForeignPerformanceTotals {
  currency: string;
  marketValue: string;
  costBasis: string;
  unrealizedGainLoss: string;
  unrealizedGainLossPercent: string;
  realizedGainLoss: string;
  grossIncome: string;
  foreignWithholding: string;
  netIncome: string;
  totalReturn: string;
  totalReturnPercent: string;
}

export interface ForeignPerformanceConfidence {
  status: ForeignPerformanceConfidenceStatus;
  warning: string;
  taxDisclaimer: string;
  safeCopy: string;
  positionsCount: number;
  completeCount: number;
  partialCount: number;
}

export interface ForeignPortfolioPerformanceData {
  portfolioId: string;
  currency: string;
  asOf: string;
  period: string;
  account: {
    id: string | null;
    name: string;
    label: string;
    currency: string;
  };
  confidence: ForeignPerformanceConfidence;
  totals: ForeignPerformanceTotals;
  positions: ForeignPerformancePosition[];
  corporateActions: ForeignPerformanceCorporateAction[];
}

export interface ForeignPortfolioPerformanceResponse {
  data: ForeignPortfolioPerformanceData;
}

export type ForeignPerformancePeriodType = 'INCEPTION' | 'YTD' | '1Y' | 'CUSTOM';

export interface ForeignPerformanceTimelineEvent {
  id: string;
  date: string;
  type: 'BUY' | 'DIVIDEND' | 'SPLIT';
  ticker: string;
  name: string;
  quantity: string | null;
  unitPrice: string | null;
  grossAmount: string | null;
  foreignWithholding: string | null;
  netAmount: string | null;
  splitRatio: string | null;
  impact: 'CONTRIBUTION' | 'INCOME' | 'NEUTRAL_ADJUSTMENT';
  notes: string;
}

export interface ForeignPerformanceHistoryPoint {
  date: string;
  marketValue: string;
  costBasis: string;
  cumulativeContributions: string;
  cumulativeNetIncome: string;
  knownResult: string;
  confidence: ForeignPerformanceConfidenceStatus;
}

export interface ForeignPerformanceHistoryTotals {
  currency: string;
  startingMarketValue: string;
  endingMarketValue: string;
  netContributions: string;
  realizedGainLoss: string;
  unrealizedGainLoss: string;
  unrealizedGainLossPercent: string | null;
  grossIncome: string;
  foreignWithholding: string;
  netIncome: string;
  knownResult: string;
  knownResultPercent: string | null;
}

export interface ForeignPerformanceHistoryMethodology {
  primaryMetricLabel: string;
  twrStatus: 'NOT_SUPPORTED' | 'PARTIALLY_SUPPORTED';
  twrRate: string | null;
  twrReason: string;
  xirrStatus: 'NOT_SUPPORTED' | 'PARTIALLY_SUPPORTED';
  xirrRate: string | null;
  xirrReason: string;
  corporateActionPolicy: string;
  taxPolicy: string;
}

export interface ForeignPerformanceHistoryConfidence {
  status: ForeignPerformanceConfidenceStatus;
  warning: string;
  taxDisclaimer: string;
  safeCopy: string;
  positionsCount: number;
  completeCount: number;
  partialCount: number;
  partialAssets: string[];
}

export interface ForeignPortfolioPerformanceHistoryData {
  portfolioId: string;
  currency: string;
  period: ForeignPerformancePeriodType;
  startDate: string;
  endDate: string;
  asOf: string;
  account: {
    id: string | null;
    name: string;
    label: string;
    currency: string;
  };
  confidence: ForeignPerformanceHistoryConfidence;
  methodology: ForeignPerformanceHistoryMethodology;
  totals: ForeignPerformanceHistoryTotals;
  events: ForeignPerformanceTimelineEvent[];
  series: ForeignPerformanceHistoryPoint[];
}

export interface ForeignPortfolioPerformanceHistoryResponse {
  data: ForeignPortfolioPerformanceHistoryData;
}
