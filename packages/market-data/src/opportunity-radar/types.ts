/**
 * Project Atlas — Opportunity Radar Domain Types (APP-16F / APP-16G / APP-16H / APP-16I / APP-16I-R1 / APP-16I-R2)
 *
 * Deterministic scoring, data quality normalization, dividend calendar strategy, and explainability models.
 * Model version: opportunity-v2.3.1
 */

import { PortfolioNewsEvent, PortfolioNewsInboxMetrics } from './portfolio-news.types';

export const OPPORTUNITY_MODEL_VERSION = 'opportunity-v2.3.1';

export const RECENT_PAID_LOOKBACK_DAYS = 20;

export type OpportunityAssetType = 'STOCK' | 'FII';

export type OpportunityConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';

export type OpportunitySentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'MIXED' | 'UNKNOWN';

export type OpportunityFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';

export type OpportunityNewsSourceType = 'OFFICIAL_REGULATORY' | 'CORPORATE_IR' | 'FINANCIAL_MEDIA';

export type FiiDividendEventStatus = 'ANNOUNCED' | 'HISTORICAL_PATTERN' | 'PAID' | 'UNKNOWN';

export type FiiDividendEligibilityStatus =
  'ELIGIBLE' | 'RECORD_DATE_TODAY' | 'EX_DIVIDEND' | 'UNKNOWN';

export type FiiReinvestmentChainType = 'AVAILABLE_CASH_CHAIN' | 'PLANNED_FUTURE_CHAIN';

export interface FiiCashSourceEvent {
  ticker: string;
  paymentDate: string; // YYYY-MM-DD
  amountPerShare: number | null;
  source: string;
  paidRecently: boolean;
  estimatedCashReceived?: number | null;
}

export interface FiiDividendCalendarEvent {
  ticker: string;
  recordDate: string | null; // YYYY-MM-DD (data-base / data-com)
  exDate: string | null; // YYYY-MM-DD (data-ex)
  paymentDate: string | null; // YYYY-MM-DD (data de pagamento)
  amountPerShare: number | null; // Rendimento anunciado em R$
  eventStatus: FiiDividendEventStatus;
  source: string; // e.g. 'BRAPI_DIVIDENDS' | 'HISTORICAL_PATTERN' | 'CVM' | 'B3'
  announcedAt?: string | null;
  eligibilityStatus: FiiDividendEligibilityStatus;
  daysUntilRecordDate: number | null; // Difference in days: recordDate - today. Negative if in past.
  daysUntilPayment: number | null; // Difference in days: paymentDate - today.
  sameMonthReinvestmentCandidate?: boolean;
  reinvestmentSourceTicker?: string | null;
  reinvestmentChainType?: FiiReinvestmentChainType | null;
  cashAvailableNow?: boolean;
  futureCashExpected?: boolean;
  reinvestmentChainTargetTicker?: string | null;
  reinvestmentEstimatedCash?: number | null;
  reinvestmentOtherSourcesCount?: number;
  isPaymentPending?: boolean;
}

export interface FiiReinvestmentChain {
  sourceTicker: string;
  sourcePaymentDate: string; // YYYY-MM-DD
  targetTicker: string;
  targetRecordDate: string; // YYYY-MM-DD
  daysGap: number; // targetRecordDate - sourcePaymentDate >= 0
  sameMonth: boolean;
  chainType: FiiReinvestmentChainType;
  cashAvailableNow: boolean;
  futureCashExpected: boolean;
  estimatedCashReceived?: number | null;
}

export interface OpportunityNewsItem {
  id: string;
  headline: string;
  source: string; // Publisher: e.g. 'InfoMoney', 'Valor Econômico', 'B3', 'CVM'
  aggregator?: string; // Aggregator: e.g. 'GOOGLE_NEWS_RSS', 'DIRECT'
  publishedAt: string; // ISO-8601
  canonicalUrl?: string;
  sentiment: OpportunitySentiment;
  sentimentMethod?: 'HEADLINE_KEYWORD_HEURISTIC' | 'OFFICIAL_FILING' | 'MANUAL';
  sourceType?: OpportunityNewsSourceType;
  relevance: number; // 0..1
}

export interface OpportunityScoreComponents {
  portfolioFit: number; // 0..100
  valuation: number | null; // 0..100 or null if UNKNOWN
  momentum: number | null; // 0..100 or null if UNKNOWN
  priceOpportunity: number | null; // 0..100 or null if UNKNOWN
  news: number | null; // 0..100 or null if UNKNOWN
  outlook: number | null; // 0..100 or null if UNKNOWN
  dividendCalendarFit?: number | null; // 0..100 or null if UNKNOWN (FII dividend calendar)
}

export interface OpportunityDataProvenance {
  sources: readonly string[]; // e.g. ['BRAPI', 'B3', 'Google News RSS (Agregador)']
  coveragePercent: number; // 0..100
  knownDimensionsCount: number;
  totalDimensionsCount: number;
  hasRealFundamentals: boolean;
  hasPriceHistory: boolean;
  hasVerifiedNews: boolean;
  hasDividendCalendar?: boolean;
}

/**
 * Canonical per-asset exclusion/degradation reasons for the Opportunity Radar (APP-22E).
 *
 * Stable enum (never free-form strings) explaining WHY an evaluated asset did not
 * reach a Top 5 ranking. Consumers (tests, diagnostics, UI copy) must switch
 * exhaustively over this union.
 *
 * - PRICE_MISSING: no usable quote (price absent or '0'). Asset is skipped before
 *   scoring and does not count toward coverage.
 * - HISTORY_MISSING: no 5d/21d/63d price history (analytical dimension absent).
 * - FUNDAMENTALS_MISSING: no real fundamental metric for the asset class
 *   (equities: P/L, P/VP, DY, ROE, D/E; FIIs: P/VP, DY). 52-week range is market
 *   data and NEVER counts as a fundamental.
 * - NEWS_MISSING: no effective news (<= 90d) nor corporate events. Informational:
 *   news alone never blocks MEDIUM, but HIGH requires news OR >= 2 fundamentals.
 * - PORTFOLIO_CONTEXT_MISSING: quantity/weight unavailable (should not happen for
 *   valued positions; signals an integration bug if present).
 * - STALE_QUOTE: quote exists but is desatualizada (D-1 / weekend / market closed).
 *   The asset REMAINS eligible (price-bearing); the flag only drives the
 *   "Dados desatualizados" UX banner. Never a silent exclusion.
 * - LOW_CONFIDENCE: confidence LOW (only Quote + Portfolio Context). Withheld from
 *   Top 5 by the quality floor; listed under lowConfidenceItems.
 * - INSUFFICIENT_DATA: confidence INSUFFICIENT_DATA (price missing or single
 *   dimension). Withheld from Top 5; listed under lowConfidenceItems.
 */
export type RadarRejectionReason =
  | 'PRICE_MISSING'
  | 'HISTORY_MISSING'
  | 'FUNDAMENTALS_MISSING'
  | 'NEWS_MISSING'
  | 'PORTFOLIO_CONTEXT_MISSING'
  | 'STALE_QUOTE'
  | 'LOW_CONFIDENCE'
  | 'INSUFFICIENT_DATA';

export interface OpportunityAssetInput {
  assetId: string;
  ticker: string;
  name: string;
  assetType: OpportunityAssetType;
  currency: string;

  // Portfolio context
  quantity: string;
  marketValue: string;
  portfolioWeight: number; // 0..100 (%)
  classWeight: number; // 0..100 (%)
  targetWeight?: number; // 0..100 (%)

  // Current quote & movement
  currentPrice: string;
  dailyChangePercent?: number | null;
  quoteFreshness?: OpportunityFreshness;
  quoteAsOf?: string;

  // Historical trend & range (Market Data — NOT fundamentals)
  change5dPercent?: number | null;
  change21dPercent?: number | null;
  change63dPercent?: number | null;
  drawdownFromHighPercent?: number | null;
  fiftyTwoWeekHigh?: number | null;
  fiftyTwoWeekLow?: number | null;

  // True Fundamentals — Equities
  priceEarnings?: number | null; // P/L
  priceToBook?: number | null; // P/VP
  dividendYield?: number | null; // DY (%)
  returnOnEquity?: number | null; // ROE (%)
  debtToEquity?: number | null;

  // True Fundamentals — FIIs
  fiiPriceToBook?: number | null; // P/VP
  fiiDividendYield?: number | null; // DY (%)
  fiiSegment?: string | null;
  fiiLiquidity?: number | null;

  // FII Dividend Calendar & Recent Paid Sources (APP-16I / APP-16I-R2)
  dividendCalendar?: FiiDividendCalendarEvent;
  recentPaidDividends?: FiiCashSourceEvent[];

  // News & Events
  recentNews?: OpportunityNewsItem[];
  portfolioNewsEvents?: PortfolioNewsEvent[];
  corporateEventsCount?: number | null;
  analystConsensus?: 'BUY' | 'HOLD' | 'SELL' | 'UNKNOWN' | null;
  targetPriceRatio?: number | null; // (targetPrice - currentPrice) / currentPrice
}

export interface OpportunityRadarItem {
  ticker: string;
  name: string;
  assetId: string;
  assetType: OpportunityAssetType;
  currentPrice: string;
  dailyChangePercent: number | null;
  portfolioWeight: number;
  portfolioQuantity: string;
  marketValue: string;
  score: number; // 0..100
  /** Comparable market score (excludes portfolioFit). */
  marketScore?: number | null;
  confidence: OpportunityConfidence;
  components: OpportunityScoreComponents;
  positives: readonly string[];
  risks: readonly string[];
  news: readonly OpportunityNewsItem[];
  effectiveNewsEvents?: readonly PortfolioNewsEvent[];
  dividendCalendar?: FiiDividendCalendarEvent;
  recentPaidDividends?: readonly FiiCashSourceEvent[];
  dataFreshness: OpportunityFreshness;
  dataProvenance?: OpportunityDataProvenance;
  updatedAt: string; // ISO-8601
}

export interface OpportunityRadarResult {
  portfolioId: string;
  analysisDate: string; // YYYY-MM-DD
  updatedAt: string; // ISO-8601
  modelVersion: string;
  /**
   * Total price-bearing positions submitted to the engine (assets.length).
   * Coverage denominator. Includes STALE quotes (price exists) and excludes only
   * positions without any usable price (QUOTE_UNAVAILABLE / CURRENCY_MISMATCH).
   */
  totalEligible: number;
  totalRanked: number;
  items: readonly OpportunityRadarItem[]; // Top Geral (max 5)
  fiiItems: readonly OpportunityRadarItem[]; // Top FIIs (max 5)
  fiiCoveragePercent: number; // Specific coverage for analyzed FIIs
  totalFiiEligible: number;
  totalFiiRanked: number;
  /**
   * Dedicated STOCK ranking (APP-22E-R2): qualified STOCK items sorted by the
   * exact same comparator as the general ranking (score DESC, confidence DESC,
   * ticker ASC). Pure presentation slice over the canonical evaluated universe —
   * no rescoring, no alternate criteria. Duplication across Geral/Ações/FIIs
   * tabs is expected, never an error.
   */
  stockItems: readonly OpportunityRadarItem[]; // Top Ações (max 5)
  stockCoveragePercent: number; // Specific coverage for analyzed equities
  totalStockEligible: number;
  totalStockRanked: number;
  reinvestmentChains?: readonly FiiReinvestmentChain[];
  allRecentPaidSources?: readonly FiiCashSourceEvent[];
  dividendCalendarStrategyEnabled?: boolean;
  lowConfidenceItems?: readonly OpportunityRadarItem[];
  allEvaluatedItems?: readonly OpportunityRadarItem[];
  /**
   * Coverage formula (APP-22E §20):
   *   overallCoveragePercent = round(mean(per-asset coveragePercent))
   * over every price-bearing position (validAssetsCount), where per-asset
   * coveragePercent = round(knownDimensions / 5 * 100) across the 5 canonical
   * dimensions (Quote, History, Fundamentals, Portfolio Context, News).
   * FII coverage uses the same formula restricted to FII positions.
   * 0% with totalEligible > 0 is impossible unless NO position bears a price
   * (then the denominator is empty and the result is 0 by the empty-set guard).
   * A 0% coverage therefore ALWAYS means "no price-bearing positions", never
   * "scores computed but below threshold" (the engine has no score threshold;
   * the Top 5 gate is the confidence quality floor >= MEDIUM).
   */
  overallCoveragePercent?: number;
  newsProviderStatus?: PortfolioNewsInboxMetrics['providerStatus'];
  disclaimer: string;
}
