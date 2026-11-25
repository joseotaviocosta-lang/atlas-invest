import {
  PerformanceEvidenceGap,
  PerformanceEvidenceGapsSummary,
} from './performance-evidence-gap';

export type PerformanceEvidenceGapReadModel = PerformanceEvidenceGap;
export type PerformanceEvidenceGapsSummaryReadModel = PerformanceEvidenceGapsSummary;

export interface PortfolioPerformanceEvidenceGapsReadModel {
  portfolioId: string;
  summary: PerformanceEvidenceGapsSummaryReadModel;
  gaps: PerformanceEvidenceGapReadModel[];
}
