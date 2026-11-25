export interface PerformancePeriodReadModel {
  startDate: string;
  endDate: string;
}

export interface PerformanceGapReadModel {
  /** Deterministic evidence-gap fingerprint (stable across refreshes). */
  id: string;
  scope: 'PORTFOLIO' | 'ASSET' | 'TRANSACTION' | 'PERIOD';
  /** Per-asset trace fingerprints (multi-asset gaps split in the workbench). */
  traceIds: string[];
  code: string;
  severity: 'INFO' | 'WARNING' | 'BLOCKING';
  fromDate: string;
  toDate: string | null;
  evidenceFromDate: string;
  evidenceToDate: string | null;
  ongoing: boolean;
  affectedAssetIds: string[];
  affectedTickers: string[];
  impacts: string[];
  detail?: string;
}

export interface PerformanceConfidenceReadModel {
  status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
  gaps: PerformanceGapReadModel[];
}

export interface PerformanceXirrConfidenceReadModel {
  status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
  reason: 'MISSING_EXTERNAL_CASH_FLOWS' | 'INSUFFICIENT_DATA' | string | null;
}

export interface PerformanceCurrencyReadModel {
  currency: string;
  twr: string | null;
  xirr: string | null;
  twrStatus: string;
  xirrStatus: string;
  xirrUnavailableReason?: 'MISSING_EXTERNAL_FLOWS' | 'INSUFFICIENT_DATA' | string | null;
  twrConfidence?: PerformanceConfidenceReadModel;
  openingConfidence?: PerformanceConfidenceReadModel;
  xirrConfidence?: PerformanceXirrConfidenceReadModel;
  status: string;
  dataAvailability: string;
  benchmark?: {
    id: string;
    name: string;
    currency: string;
    type: string;
    return: string | null;
    status: string;
    dataAvailability: string;
    observationCount?: number;
    startLevel?: string;
    endLevel?: string;
    startDate?: string;
    endDate?: string;
  } | null;
  differencePercentagePoints?: string | null;
}

export interface PortfolioPerformanceReadModel {
  portfolioId: string;
  period: PerformancePeriodReadModel;
  inceptionDate: string | null;
  currencies: Record<string, PerformanceCurrencyReadModel>;
  status: string;
  dataAvailability: string;
}
