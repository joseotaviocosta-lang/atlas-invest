export type PerformanceConfidenceStatus = 'COMPLETE' | 'PARTIAL' | 'UNKNOWN';

export interface ForeignPerformanceCorporateActionReadModel {
  ticker: string;
  type: string;
  ratio?: string;
  tradeDate: string;
  notes: string;
}

export interface ForeignPerformancePositionReadModel {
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
  confidence: PerformanceConfidenceStatus;
  documentaryStatus: string;
  documentaryGap: string | null;
  notes: string | null;
}

export interface ForeignPerformanceTotalsReadModel {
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

export interface ForeignPerformanceConfidenceReadModel {
  status: PerformanceConfidenceStatus;
  warning: string;
  taxDisclaimer: string;
  safeCopy: string;
  positionsCount: number;
  completeCount: number;
  partialCount: number;
}

export interface ForeignPortfolioPerformanceReadModel {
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
  confidence: ForeignPerformanceConfidenceReadModel;
  totals: ForeignPerformanceTotalsReadModel;
  positions: ForeignPerformancePositionReadModel[];
  corporateActions: ForeignPerformanceCorporateActionReadModel[];
}
