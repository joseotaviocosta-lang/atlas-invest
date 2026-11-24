import { PerformanceConfidenceStatus } from './foreign-performance.read-models';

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
  confidence: PerformanceConfidenceStatus;
}

export interface ForeignPerformanceHistoryTotalsReadModel {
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

export interface ForeignPerformanceHistoryMethodologyReadModel {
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

export interface ForeignPerformanceHistoryConfidenceReadModel {
  status: PerformanceConfidenceStatus;
  warning: string;
  taxDisclaimer: string;
  safeCopy: string;
  positionsCount: number;
  completeCount: number;
  partialCount: number;
  partialAssets: string[];
}

export interface ForeignPortfolioPerformanceHistoryReadModel {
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
  confidence: ForeignPerformanceHistoryConfidenceReadModel;
  methodology: ForeignPerformanceHistoryMethodologyReadModel;
  totals: ForeignPerformanceHistoryTotalsReadModel;
  events: ForeignPerformanceTimelineEvent[];
  series: ForeignPerformanceHistoryPoint[];
}
