import { formatCurrency, formatPercentage, formatQuantity } from '../formatters';
import { formatLocalDateDisplay } from './portfolio-performance.view-model';
import { colors } from '../tokens/colors';

/**
 * APP-23D-R3B — Domestic TRANSFER_IN evidence & reconstruction detail view model.
 * Presentation only: never computes a cost, acquisition date or readiness.
 */

export type TransferReadiness =
  | 'NOT_READY'
  | 'PARTIAL_EVIDENCE'
  | 'READY_FOR_PREVIEW'
  | 'READY_FOR_HUMAN_CONFIRMATION';
export type TransferStrength =
  | 'PRIMARY'
  | 'SUPPORTING'
  | 'OWNER_DECLARATION_ONLY'
  | 'INSUFFICIENT';
export type TransferChecklistStatus = 'PRESENT' | 'PARTIAL' | 'MISSING';

export interface RawTransferEvidenceItem {
  type: string;
  labelKey: string;
  detail?: string;
}

export interface RawTransferChecklistItem {
  key: string;
  labelKey: string;
  status: TransferChecklistStatus;
  detail?: string;
}

export interface RawTransferCostEvidence {
  id: string;
  evidenceType: string;
  source: string;
  quantityCovered: string;
  unitCost: string | null;
  totalCost: string | null;
  currency: string;
  acquisitionDate: string;
  evidenceDate: string | null;
  status: string;
  sourceReference: string;
  notes: string | null;
  version: number;
  confirmedBy: string | null;
  confirmedAt: string | null;
  supersedesId: string | null;
}

export interface RawTransferEvidenceRecord {
  gapId: string;
  traceIds: string[];
  transactionId: string;
  portfolioId: string;
  accountId: string;
  accountName: string;
  institutionId: string;
  institutionName: string;
  institutionType: string;
  asset: {
    id: string;
    ticker: string;
    name: string;
    type: string;
    exchange: string;
    currency: string;
  };
  type: 'TRANSFER_IN';
  tradeDate: string;
  settlementDate: string | null;
  currency: string;
  quantity: string;
  source: string;
  provider: string | null;
  externalId: string | null;
  notes: string | null;
  createdAt: string;
  currentPosition: {
    accountQuantity: string | null;
    portfolioQuantity: string | null;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: string | null;
  };
  quantityProvenance: {
    transferQuantity: string;
    totalAcquisitionQuantity: string;
    transferAcquisitionSharePercent: string | null;
    fullyTransferOriginated: boolean;
  };
  appliedTransfer: {
    status: string | null;
    carriedCost: string | null;
    costBasisStatus: string | null;
  };
  evidence: {
    verifiedRecords: RawTransferCostEvidence[];
    historyRecords: RawTransferCostEvidence[];
    coveredQuantity: string;
    coveragePercent: string;
    totalHistoricalCost: string | null;
    unitCosts: string[];
    acquisitionDates: string[];
    strength: TransferStrength;
  };
  evidencePresent: RawTransferEvidenceItem[];
  evidenceMissing: RawTransferEvidenceItem[];
  checklist: RawTransferChecklistItem[];
  readiness: TransferReadiness;
  impactedMetrics: string[];
  affectedPresets: string[];
  taxImpactSummary: { status: string; detailKey: string };
  previewDesign: {
    contract: string;
    writeReady: boolean;
    blockers: string[];
    noteKey: string;
  };
  reconstruction?: {
    eventId: string;
    appliedCost: string;
    appliedUnitCost: string;
    acquisitionDate: string;
    evidenceStrength: string;
    documentaryStatus: string;
    policyVersion: string;
    recordedAt: string;
  } | null;
}

export interface RawTransferEvidenceResponse {
  portfolioId: string;
  summary: {
    total: number;
    readyForPreview: number;
    readyForHumanConfirmation: number;
    partialEvidence: number;
    notReady: number;
    primaryDocumentMissing: number;
  };
  records: RawTransferEvidenceRecord[];
}

export interface TransferEvidenceItemVM {
  label: string;
  detail?: string;
}

export interface TransferChecklistItemVM {
  key: string;
  label: string;
  status: TransferChecklistStatus;
  statusLabel: string;
  statusVariant: 'positive' | 'warning' | 'negative';
  detail?: string;
}

export interface TransferEvidenceRecordVM {
  gapId: string;
  traceIds: string[];
  ticker: string;
  assetName: string;
  assetTypeLabel: string;
  accountName: string;
  institutionName: string;
  institutionTypeLabel: string;
  quantityFormatted: string;
  tradeDateDisplay: string;
  settlementDateDisplay: string | null;
  currency: string;
  source: string;
  provider: string | null;
  notes: string | null;
  createdAtDisplay: string;
  readiness: TransferReadiness;
  readinessLabel: string;
  readinessVariant: 'positive' | 'warning' | 'neutral';
  strength: TransferStrength;
  strengthLabel: string;
  strengthVariant: 'positive' | 'warning' | 'neutral' | 'info';
  currentPosition: {
    accountQuantityFormatted: string;
    portfolioQuantityFormatted: string;
    totalCostFormatted: string;
    averageCostFormatted: string;
    costBasisStatusLabel: string;
  };
  quantityProvenance: {
    transferQuantityFormatted: string;
    totalAcquisitionQuantityFormatted: string;
    sharePercentFormatted: string;
    fullyTransferOriginated: boolean;
  };
  appliedTransferStatusLabel: string;
  evidence: {
    coveredQuantityFormatted: string;
    coveragePercentFormatted: string;
    totalHistoricalCostFormatted: string;
    unitCostsFormatted: string[];
    acquisitionDatesDisplay: string[];
    verifiedCount: number;
    strengthLabel: string;
  };
  evidencePresent: TransferEvidenceItemVM[];
  evidenceMissing: TransferEvidenceItemVM[];
  checklist: TransferChecklistItemVM[];
  impactedMetricLabels: string[];
  affectedPresetLabels: string[];
  taxImpactLabel: string;
  taxImpactDetail: string;
  previewBlockers: string[];
  prefersNoWrite: boolean;
  reconstruction: {
    appliedLabel: string;
    documentaryPendingLabel: string;
    eventId: string;
    appliedCostFormatted: string;
    appliedUnitCostFormatted: string;
    acquisitionDateDisplay: string;
    evidenceStrengthLabel: string;
    policyVersion: string;
    recordedAtDisplay: string;
  } | null;
}

export interface TransferEvidenceSummaryVM {
  total: number;
  readyForPreview: number;
  readyForHumanConfirmation: number;
  partialEvidence: number;
  notReady: number;
  primaryDocumentMissing: number;
}

export interface TransferEvidenceViewModel {
  summary: TransferEvidenceSummaryVM;
  records: TransferEvidenceRecordVM[];
}

const READINESS_LABELS: Record<TransferReadiness, string> = {
  NOT_READY: 'Não pronta',
  PARTIAL_EVIDENCE: 'Evidência parcial',
  READY_FOR_PREVIEW: 'Pronta para prévia',
  READY_FOR_HUMAN_CONFIRMATION: 'Requer confirmação humana',
};

const READINESS_VARIANTS: Record<
  TransferReadiness,
  'positive' | 'warning' | 'neutral'
> = {
  NOT_READY: 'neutral',
  PARTIAL_EVIDENCE: 'warning',
  READY_FOR_PREVIEW: 'positive',
  READY_FOR_HUMAN_CONFIRMATION: 'warning',
};

const STRENGTH_LABELS: Record<TransferStrength, string> = {
  PRIMARY: 'Evidência primária',
  SUPPORTING: 'Evidência de suporte',
  OWNER_DECLARATION_ONLY: 'Declaração do titular',
  INSUFFICIENT: 'Insuficiente',
};

const STRENGTH_VARIANTS: Record<
  TransferStrength,
  'positive' | 'warning' | 'neutral' | 'info'
> = {
  PRIMARY: 'positive',
  SUPPORTING: 'info',
  OWNER_DECLARATION_ONLY: 'warning',
  INSUFFICIENT: 'neutral',
};

const CHECKLIST_LABELS: Record<string, string> = {
  'TRANSFER_CHECKLIST.ORIGINAL_QUANTITY': 'Quantidade original',
  'TRANSFER_CHECKLIST.ORIGINAL_ACQUISITION_DATE': 'Data original de aquisição',
  'TRANSFER_CHECKLIST.HISTORICAL_COST': 'Custo histórico',
  'TRANSFER_CHECKLIST.PRIOR_BROKER': 'Corretora anterior',
  'TRANSFER_CHECKLIST.SUPPORTING_DOCUMENT': 'Documento comprobatório',
};

const CHECKLIST_STATUS_LABELS: Record<
  TransferChecklistStatus,
  { label: string; variant: 'positive' | 'warning' | 'negative' }
> = {
  PRESENT: { label: 'Comprovado', variant: 'positive' },
  PARTIAL: { label: 'Parcial', variant: 'warning' },
  MISSING: { label: 'Faltando', variant: 'negative' },
};

const EVIDENCE_LABELS: Record<string, string> = {
  'EVIDENCE.TRANSFER_RECORD': 'Registro de transferência de custódia',
  'EVIDENCE.COST_BASIS_EVIDENCE': 'Evidência de custo registrada',
  'EVIDENCE.POSITION_REPORT': 'Relatório de posição',
  'EVIDENCE.PRIMARY_BROKER_DOCUMENT': 'Nota de corretagem / confirmação de negociação',
  'EVIDENCE.PRIOR_BROKER_STATEMENT': 'Extrato da corretora anterior',
  'EVIDENCE.CUSTODY_TRANSFER_STATEMENT': 'Comprovante da transferência de custódia',
  'EVIDENCE.PRIMARY_COST_DOCUMENT': 'Documento primário de custo',
  'EVIDENCE.OTHER': 'Outra evidência',
};

const METRIC_LABELS: Record<string, string> = {
  TWR: 'TWR',
  SERIES: 'Série histórica',
  INITIAL_POSITION: 'Posição inicial',
  COST: 'Custo',
};

const PRESET_LABELS: Record<string, string> = {
  '1M': '1 mês',
  '3M': '3 meses',
  '6M': '6 meses',
  YTD: 'No ano',
  '1Y': '1 ano',
  INCEPTION: 'Início',
};

const TAX_IMPACT_LABELS: Record<string, string> = {
  UNKNOWN: 'Impacto fiscal não determinado.',
  POTENTIALLY_MATERIAL:
    'Pode afetar ganho de capital futuro. Nenhum cálculo fiscal foi executado nesta fase.',
  NOT_APPLICABLE: 'Sem impacto fiscal aplicável.',
};

const BLOCKER_LABELS: Record<string, string> = {
  HUMAN_CONFIRMATION_REQUIRED:
    'Confirmação humana explícita é obrigatória antes de qualquer gravação.',
  PRIMARY_DOCUMENT_MISSING: 'Documento primário ainda não localizado.',
  PRIOR_BROKER_UNKNOWN: 'Corretora anterior não comprovada.',
  COST_EVIDENCE_INCOMPLETE: 'Evidência de custo incompleta.',
};

const COST_BASIS_STATUS_LABELS: Record<string, string> = {
  KNOWN: 'Custo conhecido',
  INCOMPLETE: 'Custo incompleto',
  UNKNOWN: 'Custo desconhecido',
};

const APPLIED_TRANSFER_STATUS_LABELS: Record<string, string> = {
  MATCHED: 'Transferência pareada',
  UNMATCHED_IN: 'Entrada não pareada',
  UNMATCHED_OUT: 'Saída não pareada',
};

function dash(value: string | null): string {
  return value === null || value === undefined || value === '' ? '—' : value;
}

function formatMoneyOrDash(value: string | null, currency: string): string {
  return value === null ? '—' : formatCurrency(value, currency);
}

function displayDate(value: string): string {
  return formatLocalDateDisplay(value);
}

function mapItem(item: RawTransferEvidenceItem): TransferEvidenceItemVM {
  return {
    label: EVIDENCE_LABELS[item.labelKey] ?? EVIDENCE_LABELS['EVIDENCE.OTHER']!,
    detail: item.detail,
  };
}

export function mapTransferEvidenceRecord(
  raw: RawTransferEvidenceRecord,
): TransferEvidenceRecordVM {
  const readiness = raw.readiness;
  const strength = raw.evidence.strength;
  return {
    gapId: raw.gapId,
    traceIds: raw.traceIds,
    ticker: raw.asset.ticker,
    assetName: raw.asset.name,
    assetTypeLabel: raw.asset.type,
    accountName: raw.accountName,
    institutionName: raw.institutionName,
    institutionTypeLabel: raw.institutionType,
    quantityFormatted: formatQuantity(raw.quantity),
    tradeDateDisplay: displayDate(raw.tradeDate),
    settlementDateDisplay: raw.settlementDate ? displayDate(raw.settlementDate) : null,
    currency: raw.currency,
    source: raw.source,
    provider: raw.provider,
    notes: raw.notes,
    createdAtDisplay: displayDate(raw.createdAt.slice(0, 10)),
    readiness,
    readinessLabel: READINESS_LABELS[readiness] ?? 'Não pronta',
    readinessVariant: READINESS_VARIANTS[readiness] ?? 'neutral',
    strength,
    strengthLabel: STRENGTH_LABELS[strength] ?? 'Insuficiente',
    strengthVariant: STRENGTH_VARIANTS[strength] ?? 'neutral',
    currentPosition: {
      accountQuantityFormatted: formatQuantity(raw.currentPosition.accountQuantity),
      portfolioQuantityFormatted: formatQuantity(raw.currentPosition.portfolioQuantity),
      totalCostFormatted: formatMoneyOrDash(raw.currentPosition.totalCost, raw.currency),
      averageCostFormatted: formatMoneyOrDash(raw.currentPosition.averageCost, raw.currency),
      costBasisStatusLabel:
        COST_BASIS_STATUS_LABELS[raw.currentPosition.costBasisStatus ?? ''] ??
        dash(raw.currentPosition.costBasisStatus),
    },
    quantityProvenance: {
      transferQuantityFormatted: formatQuantity(raw.quantityProvenance.transferQuantity),
      totalAcquisitionQuantityFormatted: formatQuantity(
        raw.quantityProvenance.totalAcquisitionQuantity,
      ),
      sharePercentFormatted:
        raw.quantityProvenance.transferAcquisitionSharePercent === null
          ? '—'
          : formatPercentage(raw.quantityProvenance.transferAcquisitionSharePercent),
      fullyTransferOriginated: raw.quantityProvenance.fullyTransferOriginated,
    },
    appliedTransferStatusLabel:
      APPLIED_TRANSFER_STATUS_LABELS[raw.appliedTransfer.status ?? ''] ??
      dash(raw.appliedTransfer.status),
    evidence: {
      coveredQuantityFormatted: formatQuantity(raw.evidence.coveredQuantity),
      coveragePercentFormatted: formatPercentage(raw.evidence.coveragePercent),
      totalHistoricalCostFormatted: formatMoneyOrDash(
        raw.evidence.totalHistoricalCost,
        raw.currency,
      ),
      unitCostsFormatted: raw.evidence.unitCosts.map((value) =>
        formatCurrency(value, raw.currency),
      ),
      acquisitionDatesDisplay: raw.evidence.acquisitionDates.map(displayDate),
      verifiedCount: raw.evidence.verifiedRecords.length,
      strengthLabel: STRENGTH_LABELS[strength] ?? 'Insuficiente',
    },
    evidencePresent: raw.evidencePresent.map(mapItem),
    evidenceMissing: raw.evidenceMissing.map(mapItem),
    checklist: raw.checklist.map((item) => {
      const status = CHECKLIST_STATUS_LABELS[item.status] ?? CHECKLIST_STATUS_LABELS.MISSING;
      return {
        key: item.key,
        label: CHECKLIST_LABELS[item.labelKey] ?? item.labelKey,
        status: item.status,
        statusLabel: status.label,
        statusVariant: status.variant,
        detail: item.detail,
      };
    }),
    impactedMetricLabels: raw.impactedMetrics.map(
      (metric) => METRIC_LABELS[metric] ?? metric,
    ),
    affectedPresetLabels: raw.affectedPresets.map(
      (preset) => PRESET_LABELS[preset] ?? preset,
    ),
    taxImpactLabel:
      TAX_IMPACT_LABELS[raw.taxImpactSummary.status] ?? TAX_IMPACT_LABELS.UNKNOWN!,
    taxImpactDetail: raw.taxImpactSummary.detailKey,
    previewBlockers: raw.previewDesign.blockers.map(
      (blocker) => BLOCKER_LABELS[blocker] ?? blocker,
    ),
    prefersNoWrite: true,
    reconstruction: raw.reconstruction
      ? {
          appliedLabel: 'Custo aplicado por declaração do titular',
          documentaryPendingLabel: 'Documento primário pendente',
          eventId: raw.reconstruction.eventId,
          appliedCostFormatted: formatCurrency(
            raw.reconstruction.appliedCost,
            raw.currency,
          ),
          appliedUnitCostFormatted: formatCurrency(
            raw.reconstruction.appliedUnitCost,
            raw.currency,
          ),
          acquisitionDateDisplay: formatLocalDateDisplay(
            raw.reconstruction.acquisitionDate,
          ),
          evidenceStrengthLabel:
            STRENGTH_LABELS[raw.reconstruction.evidenceStrength as TransferStrength] ??
            'Declaração do titular',
          policyVersion: raw.reconstruction.policyVersion,
          recordedAtDisplay: formatLocalDateDisplay(
            raw.reconstruction.recordedAt.slice(0, 10),
          ),
        }
      : null,
  };
}

export function mapTransferEvidence(
  raw: RawTransferEvidenceResponse | null | undefined,
): TransferEvidenceViewModel | null {
  if (!raw) return null;
  return {
    summary: { ...raw.summary },
    records: (Array.isArray(raw.records) ? raw.records : []).map(mapTransferEvidenceRecord),
  };
}

export const TRANSFER_EVIDENCE_COLORS = {
  present: colors.positive,
  partial: colors.warning,
  missing: colors.negative,
  readOnly: colors.textMuted,
} as const;
