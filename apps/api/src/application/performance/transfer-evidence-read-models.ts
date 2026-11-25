import { TransferEvidenceRecord, TransferEvidenceSummary } from './performance-transfer-evidence';

export type TransferEvidenceRecordReadModel = TransferEvidenceRecord;
export type TransferEvidenceSummaryReadModel = TransferEvidenceSummary;

export interface PortfolioTransferEvidenceReadModel {
  portfolioId: string;
  summary: TransferEvidenceSummaryReadModel;
  records: TransferEvidenceRecordReadModel[];
}
