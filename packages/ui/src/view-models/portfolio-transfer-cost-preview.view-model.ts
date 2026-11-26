import { formatCurrency, formatPercentage, formatQuantity } from '../formatters';
import { formatLocalDateDisplay } from './portfolio-performance.view-model';

/**
 * APP-23D-R3B-R1 — zero-write transfer cost reconstruction preview view model.
 * Presentation only: no financial arithmetic, no persistence action.
 */

export type TransferCostPreviewUiState =
  | 'NOT_GENERATED'
  | 'READY'
  | 'STALE'
  | 'ERROR';

export interface RawTransferCostPreviewMoney {
  amount: string;
  currency: string;
}

export interface RawTransferCostPreviewRealizedDisposal {
  transactionId: string;
  tradeDate: string;
  quantity: string;
  unitPrice: string;
  status: string;
  costBasisRemoved: string | null;
  realizedGainLoss: string | null;
  realizedReturnPercentage: string | null;
}

export interface RawTransferCostPreviewQuote {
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

export interface RawTransferCostPreviewEvidenceRecord {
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
  version: number;
  confirmedAt: string | null;
}

export interface RawTransferCostPreviewPresetImpact {
  preset: string;
  beforeGapCount: number;
  resolvedGapCount: number;
  remainingGapCount: number;
  transferGapRemoved: boolean;
  projectedOverall: string;
  remainingGapCodes: string[];
}

export interface RawTransferCostPreviewRemainingGap {
  id: string;
  code: string;
  severity: string;
  affectedTickers: string[];
  affectedPresets: string[];
}

export interface RawTransferCostPreviewRealizedRow {
  transactionId: string;
  tradeDate: string;
  quantity: string;
  unitPrice: string;
  before: {
    status: string;
    costBasisRemoved: string | null;
    realizedGainLoss: string | null;
    realizedReturnPercentage: string | null;
  };
  after: {
    status: string;
    costBasisRemoved: string | null;
    realizedGainLoss: string | null;
    realizedReturnPercentage: string | null;
  };
}

export interface RawTransferCostPersistencePolicy {
  policyVersion: string;
  selectedPolicyId: string;
  evaluatedPolicyIds: string[];
  persistenceEligibility: string;
  eligibilityReasons: string[];
  blockers: string[];
  evidenceStrength: string;
  internalRecordStatus: string;
  documentaryStatus: string;
  documentaryPromotionAllowed: boolean;
  requiredAcknowledgements: Array<{ key: string; text: string }>;
  confirmationStrength: string;
  confirmationIsTwoStep: boolean;
  preCheckedByDefault: boolean;
  fiscalReviewRequired: boolean;
  fiscalReviewReasonCodes: string[];
  persistenceEnabled: boolean;
  disabledReason: string;
  primaryDocumentRequiredForDocumentedStatus: boolean;
  gapTransition: {
    current: string;
    afterOperationalApplication: string;
    documentary: string;
    terminalDocumented: string;
    rejected: string;
    operationalGapCloses: boolean;
    documentaryGapCloses: boolean;
  };
  confidence: {
    before: {
      costCalculation: { status: string; basis: string; operational: boolean; documented: boolean };
      documentary: { status: string; primaryDocument: string };
      taxEvidence: { status: string };
      performance: {
        twrStatus: string;
        transferCostComponent: string;
        documentaryGapRemains: boolean;
        externalFlowGapRemains: boolean;
      };
    };
    afterOperationalApplication: {
      costCalculation: { status: string; basis: string; operational: boolean; documented: boolean };
      documentary: { status: string; primaryDocument: string };
      taxEvidence: { status: string };
      performance: {
        twrStatus: string;
        transferCostComponent: string;
        documentaryGapRemains: boolean;
        externalFlowGapRemains: boolean;
      };
    };
  };
  workbench: {
    appliedByOwnerDeclarationLabelKey: string;
    primaryDocumentPendingLabelKey: string;
    primaryDocumentMissingDisclosure: string;
  };
  disclosureKeys: string[];
  policyText: string;
  priorInstitution: {
    status: string;
    name: string | null;
    accountReference: string | null;
    note: string;
  };
}

export interface RawTransferCostReconstructionState {
  exists: boolean;
  eventId: string;
  appliedCost: string;
  appliedUnitCost: string;
  appliedAcquisitionDate: string;
  evidenceStrength: string;
  documentaryStatus: string;
  policyVersion: string;
  recordedAt: string;
  status: string;
}

export interface RawTransferCostPreview {
  gapId: string;
  transactionId: string;
  portfolioId: string;
  asset: {
    id: string;
    ticker: string;
    name: string;
    type: string;
    exchange: string;
    currency: string;
  };
  transfer: {
    transactionId: string;
    tradeDate: string;
    settlementDate: string | null;
    quantity: string;
    accountId: string;
    accountName: string;
    institutionName: string;
    source: string;
    provider: string | null;
    notes: string | null;
    appliedTransferStatusBefore: string | null;
    appliedTransferStatusProjected: string | null;
    carriedCostProjected: string | null;
  };
  evidence: {
    selectionPolicy: string;
    records: RawTransferCostPreviewEvidenceRecord[];
    coveredQuantity: string;
    coveragePercent: string;
    declaredTotalCost: string;
    declaredUnitCosts: string[];
    weightedAverageDeclaredUnitCost: string;
    acquisitionDates: string[];
    strength: string;
    internalStatus: string;
    documentaryStatus: string;
    sourceDisclosureKey: string;
    primaryDocumentStatusKey: string;
  };
  marketSnapshot: {
    quote: RawTransferCostPreviewQuote | null;
    price: string | null;
    currency: string;
    asOf: string | null;
    freshness: string | null;
    source: string | null;
  };
  before: {
    quantity: string;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: string;
    appliedTransferStatus: string | null;
    marketValue: RawTransferCostPreviewMoney | null;
    unrealizedGainLoss: RawTransferCostPreviewMoney | null;
    unrealizedGainLossPercent: string | null;
    valuationStatus: string;
    costConfidence: string;
    realizedDisposals: RawTransferCostPreviewRealizedDisposal[];
  };
  projectedAfter: {
    quantity: string;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: string;
    appliedTransferStatus: string | null;
    marketValue: RawTransferCostPreviewMoney | null;
    unrealizedGainLoss: RawTransferCostPreviewMoney | null;
    unrealizedGainLossPercent: string | null;
    valuationStatus: string;
    costConfidence: string;
    realizedDisposals: RawTransferCostPreviewRealizedDisposal[];
  };
  costProjection: {
    declaredHistoricalCost: string;
    declaredUnitCosts: string[];
    weightedAverageDeclaredUnitCost: string;
    transferredQuantity: string;
    currentQuantity: string;
    projectedRemainingCost: string | null;
    projectedAverageCost: string | null;
    projectedCostConsumedBySales: string;
    projectedCostAtTransfer: string;
    quantityInvariant: boolean;
    marketValueInvariant: boolean;
    costDifference: {
      before: string | null;
      after: string | null;
      delta: string | null;
      reason: string;
    };
    reconstructionModel: string;
    attribution: string;
    syntheticOriginArtifact: string;
  };
  realizedImpact: {
    hasPriorSales: boolean;
    sales: RawTransferCostPreviewRealizedRow[];
    warningKey: string;
  };
  confidenceImpact: {
    before: {
      twr: string;
      opening: string;
      series: string;
      costAsset: string;
      costPortfolio: string;
    };
    projected: {
      twr: string;
      opening: string;
      series: string;
      costAsset: string;
      costPortfolio: string;
    };
    transferGapResolvable: boolean;
    resolvedGapIds: string[];
    remainingGapIds: string[];
    remainingGapCount: number;
    remainingGapCodes: string[];
    remainingGaps: RawTransferCostPreviewRemainingGap[];
    presetImpact: RawTransferCostPreviewPresetImpact[];
    gapStatusBefore: string;
    gapStatusAfter: string;
    falseComplete: boolean;
  };
  performanceImpact: {
    twrValueRecalculated: boolean;
    twrValueUnchanged: boolean;
    historicalSeriesValuesUnchanged: boolean;
    openingConfidenceBefore: string;
    openingConfidenceProjected: string;
    seriesConfidenceBefore: string;
    seriesConfidenceProjected: string;
    costConfidenceAssetBefore: string;
    costConfidenceAssetProjected: string;
    costConfidencePortfolioBefore: string;
    costConfidencePortfolioProjected: string;
    rationaleKey: string;
  };
  taxImpact: {
    status: string;
    badgeKey: string;
    priorSalesAffected: boolean;
    detailKey: string;
    officialReassessment: boolean;
  };
  warnings: Array<{ code: string; labelKey: string; severity: string }>;
  policy: RawTransferCostPersistencePolicy | null;
  reconstruction: RawTransferCostReconstructionState | null;
  expectedLedgerFingerprint: string;
  expectedEvidenceFingerprint: string;
  fingerprintScope: string;
  previewState: string;
  persistenceAllowed: boolean;
  generatedAt: string;
  modelVersion: string;
}

export interface TransferCostPreviewBeforeAfterRow {
  key: string;
  label: string;
  before: string;
  after: string;
  note?: string;
}

export interface TransferCostPreviewEvidenceLotVM {
  quantity: string;
  unitCost: string;
  totalCost: string;
  acquisitionDate: string;
  status: string;
  source: string;
}

export interface TransferCostPreviewRealizedRowVM {
  transactionId: string;
  tradeDate: string;
  quantity: string;
  unitPrice: string;
  beforeStatus: string;
  beforeCost: string;
  beforeGain: string;
  afterStatus: string;
  afterCost: string;
  afterGain: string;
  afterPercent: string;
}

export interface TransferCostPreviewPresetRowVM {
  preset: string;
  transferGapRemoved: string;
  remainingCount: number;
  projectedOverall: string;
}

export interface TransferCostPreviewRemainingGapVM {
  label: string;
  detail: string;
}

export interface TransferCostPolicyDimensionVM {
  label: string;
  before: string;
  afterOperational: string;
  note: string;
}

export interface TransferCostPolicyVM {
  title: string;
  selectedPolicyLabel: string;
  versionLabel: string;
  eligibilityLabel: string;
  eligibilityDetail: string;
  blockerLabels: string[];
  documentaryPromotionNote: string;
  acknowledgements: string[];
  confirmationDesignLabel: string;
  fiscalReviewLabel: string;
  humanGateLabel: string;
  gapCurrentLabel: string;
  gapOperationalLabel: string;
  gapDocumentaryLabel: string;
  gapDocumentedLabel: string;
  dimensions: TransferCostPolicyDimensionVM[];
  futureAppliedLabel: string;
  futureDocumentaryLabel: string;
  primaryDocumentMissingDisclosure: string;
  priorInstitutionLabel: string;
  policyText: string;
  auditReference: string;
}

export interface TransferCostReconstructionVM {
  appliedLabel: string;
  eventId: string;
  appliedCost: string;
  appliedUnitCost: string;
  acquisitionDate: string;
  evidenceStrengthLabel: string;
  documentaryStatusLabel: string;
  policyVersion: string;
  recordedAt: string;
  primaryDocumentWarning: string;
}

export interface TransferCostConfirmRequest {
  expectedLedgerFingerprint: string;
  expectedEvidenceFingerprint: string;
  acknowledgement: true;
  acknowledgementKey: string;
  policyVersion: string;
}

export interface TransferCostConfirmationGateVM {
  acknowledgementText: string;
  confirmButtonLabel: string;
  secondStepTitle: string;
  secondStepBody: string;
  enabled: boolean;
  disabledReason: string | null;
  alreadyApplied: boolean;
}

export interface TransferCostPreviewVM {
  gapId: string;
  ticker: string;
  assetName: string;
  accountName: string;
  institutionName: string;
  stateLabel: string;
  previewState: string;
  ownerDeclarationLabel: string;
  documentaryStatusLabel: string;
  ownerBanner: string;
  noWriteLabel: string;
  ephemeralLabel: string;
  strengthLabel: string;
  internalStatusLabel: string;
  evidence: {
    coverageLabel: string;
    declaredTotalCost: string;
    declaredUnitCost: string;
    acquisitionDates: string;
    lots: TransferCostPreviewEvidenceLotVM[];
    sourceLabel: string;
  };
  market: {
    price: string;
    asOf: string;
    freshnessLabel: string;
    source: string;
    stale: boolean;
    unavailable: boolean;
  };
  beforeAfterRows: TransferCostPreviewBeforeAfterRow[];
  cost: {
    declaredHistoricalCost: string;
    transferredQuantity: string;
    currentQuantity: string;
    remainingCost: string;
    averageCost: string;
    consumedCost: string;
    costAtTransfer: string;
    differenceLabel: string;
    modelLabel: string;
    attributionLabel: string;
    quantityInvariantLabel: string;
    marketValueInvariantLabel: string;
  };
  realized: {
    hasPriorSales: boolean;
    warning: string;
    rows: TransferCostPreviewRealizedRowVM[];
  };
  confidence: {
    beforeTwr: string;
    projectedTwr: string;
    beforeOpening: string;
    projectedOpening: string;
    beforeSeries: string;
    projectedSeries: string;
    beforeCostAsset: string;
    projectedCostAsset: string;
    beforeCostPortfolio: string;
    projectedCostPortfolio: string;
    resolvedCount: number;
    remainingCount: number;
    remainingGapLabels: TransferCostPreviewRemainingGapVM[];
    presetRows: TransferCostPreviewPresetRowVM[];
    gapStatusLabel: string;
    falseCompleteNote: string;
  };
  performance: {
    twrLine: string;
    rationale: string;
  };
  tax: {
    badge: string;
    detail: string;
    noReassessmentLabel: string;
  };
  policy: TransferCostPolicyVM | null;
  reconstruction: TransferCostReconstructionVM | null;
  confirmation: TransferCostConfirmationGateVM;
  ledgerFingerprint: string;
  evidenceFingerprint: string;
  acknowledgementKey: string;
  policyVersion: string;
  warnings: Array<{ label: string; severity: string }>;
  fingerprintShort: string;
  persistenceAllowed: boolean;
  generatedAtDisplay: string;
}

const STRENGTH_LABELS: Record<string, string> = {
  PRIMARY: 'Evidência primária',
  SUPPORTING: 'Evidência de suporte',
  OWNER_DECLARATION_ONLY: 'Declaração do titular',
  INSUFFICIENT: 'Insuficiente',
};

const CONFIDENCE_LABELS: Record<string, string> = {
  PARTIAL: 'Parcial',
  COMPLETE: 'Completa',
  UNCHANGED: 'Sem alteração',
  INCOMPLETE: 'Incompleta',
  KNOWN: 'Conhecida',
};

const REALIZED_STATUS_LABELS: Record<string, string> = {
  INCOMPLETE: 'Incompleto',
  KNOWN: 'Conhecido',
  MISSING: 'Ausente',
};

const EVIDENCE_STATUS_LABELS: Record<string, string> = {
  VERIFIED: 'Verificado internamente',
  REVIEW_REQUIRED: 'Revisão necessária',
  REJECTED: 'Rejeitado',
  DRAFT: 'Rascunho',
};

const WARNING_LABELS: Record<string, string> = {
  OWNER_DECLARATION_ONLY: 'Valores declarados pelo titular.',
  PRIMARY_DOCUMENT_MISSING: 'Documento primário ainda não localizado.',
  NO_WRITE: 'Nenhuma gravação será realizada.',
  PREVIEW_EPHEMERAL: 'Prévia efêmera; não será persistida.',
  PRIOR_SALES_AFFECTED:
    'A reconstrução também altera a base histórica consumida por vendas posteriores.',
  OTHER_GAPS_REMAIN: 'Outros gaps de confiança permanecem.',
  QUOTE_UNAVAILABLE: 'Cotação atual indisponível.',
  QUOTE_STALE: 'Cotação atual desatualizada.',
  CURRENCY_MISMATCH: 'Moeda da cotação divergente do ativo.',
  MIXED_ACQUISITION_HISTORY:
    'A posição atual não é integralmente originada desta transferência.',
};

const GAP_LABELS: Record<string, string> = {
  MISSING_EXTERNAL_CASH_FLOWS: 'Fluxos externos de caixa ausentes',
  CORPORATE_ACTION_GAP: 'Evento societário não documentado',
  MISSING_QUOTE_HISTORY: 'Histórico de cotações ausente',
  PARTIAL_VALUATION_COVERAGE: 'Cobertura histórica parcial',
  UNKNOWN_OPENING_CAPITAL: 'Capital inicial desconhecido',
  TRANSFER_IN_COST_INCOMPLETE: 'Transferência sem custo histórico',
  INCOMPLETE_OPENING_POSITION_HISTORY: 'Posição inicial incompleta',
};

const PRESET_LABELS: Record<string, string> = {
  '1M': '1 mês',
  '3M': '3 meses',
  '6M': '6 meses',
  YTD: 'No ano',
  '1Y': '1 ano',
  INCEPTION: 'Início',
};

const TAX_BADGE_LABELS: Record<string, string> = {
  'TAX_IMPACT.POTENTIAL_REVIEW_REQUIRED': 'Impacto fiscal potencial — revisão necessária',
  'TAX_IMPACT.FUTURE_BASIS_MAY_CHANGE': 'Base fiscal futura pode mudar',
};

const POLICY_ID_LABELS: Record<string, string> = {
  A: 'Política A — somente documento primário',
  B: 'Política B — persistir com aviso permanente',
  C: 'Política C — persistência condicional com proveniência permanente',
  D: 'Política D — custo operacional separado do documental',
};

const ELIGIBILITY_LABELS: Record<string, string> = {
  ELIGIBLE_CONDITIONAL: 'Elegível sob condições (gate humano pendente)',
  CONDITIONALLY_ELIGIBLE: 'Elegível apenas após completar requisitos',
  NOT_ELIGIBLE: 'Não elegível nesta política',
};

const COST_STATUS_LABELS: Record<string, string> = {
  COMPLETE: 'Completo',
  PARTIAL: 'Parcial',
  UNAVAILABLE: 'Indisponível',
};

const COST_BASIS_LABELS: Record<string, string> = {
  UNKNOWN_COST: 'Custo desconhecido',
  OWNER_DECLARATION: 'Declaração do titular',
  PRIMARY_DOCUMENT: 'Documento primário',
};

const DOCUMENTARY_STATUS_LABELS: Record<string, string> = {
  DOCUMENTED: 'Documentado',
  INCOMPLETE: 'Incompleto',
};

const PRIMARY_DOCUMENT_LABELS: Record<string, string> = {
  PRESENT: 'presente',
  ABSENT: 'ausente',
};

const TAX_EVIDENCE_LABELS: Record<string, string> = {
  TAX_DOCUMENTED: 'Documentação fiscal presente',
  OWNER_DECLARATION_ONLY: 'Somente declaração do titular',
  NONE: 'Sem evidência',
};

const TRANSFER_COMPONENT_LABELS: Record<string, string> = {
  OPEN: 'Pendente',
  OPERATIONALLY_RESOLVED: 'Resolvido operacionalmente',
};

const GAP_TRANSITION_LABELS: Record<string, string> = {
  EVIDENCE_PENDING: 'Evidência pendente',
  OWNER_DECLARATION_APPLIED: 'Custo aplicado por declaração do titular',
  DOCUMENTARY_EVIDENCE_PENDING: 'Documento primário pendente',
  DOCUMENTED: 'Documentado',
  REJECTED: 'Rejeitado',
};

const POLICY_BLOCKER_LABELS: Record<string, string> = {
  NO_VERIFIED_EVIDENCE: 'Nenhuma evidência verificada.',
  EVIDENCE_INSUFFICIENT: 'Evidência insuficiente.',
  COVERAGE_INCOMPLETE: 'Cobertura inferior a 100% da quantidade transferida.',
  COVERAGE_EXCEEDS_TRANSFER: 'Cobertura superior à quantidade transferida.',
  CUSTODY_QUANTITY_INCONSISTENT:
    'Quantidade vendida + atual não fecha com a quantidade transferida.',
  DECLARED_COST_INVALID: 'Custo declarado inválido.',
  DECLARED_COST_NOT_POSITIVE: 'Custo declarado não é positivo.',
  EVIDENCE_CURRENCY_MISMATCH: 'Moeda da evidência divergente da transferência.',
  ACQUISITION_DATE_AFTER_CUSTODY: 'Data de aquisição posterior à data da custódia.',
  EVIDENCE_NOT_HUMAN_CONFIRMED: 'Evidência sem confirmação humana registrada.',
  ACQUISITION_DATE_MISSING: 'Data de aquisição ausente.',
};

function policyReasonLabels(codes: readonly string[]): string[] {
  return codes.map((code) => POLICY_BLOCKER_LABELS[code] ?? 'Requisito não atendido.');
}

function buildPolicyDimensions(
  raw: RawTransferCostPersistencePolicy,
): TransferCostPolicyDimensionVM[] {
  const before = raw.confidence.before;
  const after = raw.confidence.afterOperationalApplication;
  return [
    {
      label: 'Confiança de cálculo de custo',
      before: `${COST_STATUS_LABELS[before.costCalculation.status] ?? before.costCalculation.status} · ${
        COST_BASIS_LABELS[before.costCalculation.basis] ?? before.costCalculation.basis
      }`,
      afterOperational: `${COST_STATUS_LABELS[after.costCalculation.status] ?? after.costCalculation.status} · ${
        COST_BASIS_LABELS[after.costCalculation.basis] ?? after.costCalculation.basis
      }`,
      note: 'Passa a ser calculável, mas não se torna prova documental.',
    },
    {
      label: 'Confiança documental',
      before: `${DOCUMENTARY_STATUS_LABELS[before.documentary.status] ?? before.documentary.status} · documento primário ${
        PRIMARY_DOCUMENT_LABELS[before.documentary.primaryDocument] ?? before.documentary.primaryDocument
      }`,
      afterOperational: `${DOCUMENTARY_STATUS_LABELS[after.documentary.status] ?? after.documentary.status} · documento primário ${
        PRIMARY_DOCUMENT_LABELS[after.documentary.primaryDocument] ?? after.documentary.primaryDocument
      }`,
      note: 'A ausência do documento primário continua registrada.',
    },
    {
      label: 'Confiança de evidência fiscal',
      before: TAX_EVIDENCE_LABELS[before.taxEvidence.status] ?? before.taxEvidence.status,
      afterOperational: TAX_EVIDENCE_LABELS[after.taxEvidence.status] ?? after.taxEvidence.status,
      note: 'Declaração do titular não é documento fiscal.',
    },
    {
      label: 'Confiança de performance (TWR)',
      before: `${confidenceLabel(before.performance.twrStatus)} · custo da transferência: ${
        TRANSFER_COMPONENT_LABELS[before.performance.transferCostComponent] ??
        before.performance.transferCostComponent
      }`,
      afterOperational: `${confidenceLabel(after.performance.twrStatus)} · custo da transferência: ${
        TRANSFER_COMPONENT_LABELS[after.performance.transferCostComponent] ??
        after.performance.transferCostComponent
      }`,
      note: 'Somente o componente de custo da transferência muda; o TWR continua parcial.',
    },
  ];
}

function mapTransferCostPolicy(
  raw: RawTransferCostPersistencePolicy,
): TransferCostPolicyVM {
  return {
    title: 'Entender a política de custo declarado',
    selectedPolicyLabel: POLICY_ID_LABELS[raw.selectedPolicyId] ?? 'Política selecionada',
    versionLabel: raw.policyVersion,
    eligibilityLabel:
      ELIGIBILITY_LABELS[raw.persistenceEligibility] ?? raw.persistenceEligibility,
    eligibilityDetail:
      raw.persistenceEligibility === 'ELIGIBLE_CONDITIONAL'
        ? 'Quantidade confere, cobertura de 100%, declaração explícita, confirmação humana forte, nenhuma contradição documental e trilha de auditoria completa.'
        : 'A política condicional exige quantidade exata, cobertura de 100%, declaração explícita, confirmação humana forte, ausência de contradição documental e trilha de auditoria completa.',
    blockerLabels: policyReasonLabels(raw.blockers),
    documentaryPromotionNote:
      'Esta declaração nunca será promovida a documento primário, documento verificado ou documento fiscal.',
    acknowledgements: raw.requiredAcknowledgements.map((item) => item.text),
    confirmationDesignLabel:
      'Confirmação em duas etapas: caixa de ciência (nunca pré-marcada) e modal de confirmação final.',
    fiscalReviewLabel:
      'Revisão fiscal necessária: vendas posteriores podem ter resultado recalculado e nenhum imposto é recalculado automaticamente.',
    humanGateLabel:
      raw.persistenceEnabled
        ? 'Gravação disponível somente após confirmação humana em duas etapas; o documento primário continua ausente.'
        : 'Gravação desabilitada nesta fase.',
    gapCurrentLabel:
      GAP_TRANSITION_LABELS[raw.gapTransition.current] ?? raw.gapTransition.current,
    gapOperationalLabel:
      GAP_TRANSITION_LABELS[raw.gapTransition.afterOperationalApplication] ??
      raw.gapTransition.afterOperationalApplication,
    gapDocumentaryLabel:
      GAP_TRANSITION_LABELS[raw.gapTransition.documentary] ?? raw.gapTransition.documentary,
    gapDocumentedLabel:
      GAP_TRANSITION_LABELS[raw.gapTransition.terminalDocumented] ??
      raw.gapTransition.terminalDocumented,
    dimensions: buildPolicyDimensions(raw),
    futureAppliedLabel: 'Custo aplicado por declaração do titular',
    futureDocumentaryLabel: 'Documento primário pendente',
    primaryDocumentMissingDisclosure: raw.workbench.primaryDocumentMissingDisclosure,
    priorInstitutionLabel:
      raw.priorInstitution.status === 'UNKNOWN'
        ? 'Instituição de origem da custódia: desconhecida (não presumida).'
        : 'Instituição de origem: referência externa apenas.',
    policyText: raw.policyText,
    auditReference: raw.policyVersion,
  };
}

function money(value: string | null | undefined, currency: string): string {
  return value === null || value === undefined ? '—' : formatCurrency(value, currency);
}

function quantity(value: string | null | undefined): string {
  return value === null || value === undefined ? '—' : formatQuantity(value);
}

function percentage(value: string | null | undefined): string {
  return value === null || value === undefined ? '—' : formatPercentage(value);
}

function date(value: string | null | undefined): string {
  return value === null || value === undefined ? '—' : formatLocalDateDisplay(value);
}

function confidenceLabel(value: string): string {
  return CONFIDENCE_LABELS[value] ?? value;
}

function realizedStatusLabel(value: string): string {
  return REALIZED_STATUS_LABELS[value] ?? value;
}

function ownerBanner(): string {
  return 'Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.';
}

function remainingGapGroups(
  gaps: RawTransferCostPreviewRemainingGap[],
): TransferCostPreviewRemainingGapVM[] {
  const groups = new Map<string, { label: string; tickers: Set<string> }>();
  for (const gap of gaps) {
    const label = GAP_LABELS[gap.code] ?? 'Outra pendência histórica';
    const group = groups.get(label) ?? { label, tickers: new Set<string>() };
    for (const ticker of gap.affectedTickers) group.tickers.add(ticker);
    groups.set(label, group);
  }
  return Array.from(groups.values()).map((group) => ({
    label: group.label,
    detail:
      group.tickers.size > 0
        ? `Ativos: ${Array.from(group.tickers).sort().join(', ')}`
        : 'Pendência de carteira/período.',
  }));
}

function mapTransferCostReconstruction(
  raw: RawTransferCostReconstructionState,
  currency: string,
): TransferCostReconstructionVM {
  return {
    appliedLabel: 'Custo aplicado por declaração do titular',
    eventId: raw.eventId,
    appliedCost: money(raw.appliedCost, currency),
    appliedUnitCost: money(raw.appliedUnitCost, currency),
    acquisitionDate: date(raw.appliedAcquisitionDate),
    evidenceStrengthLabel:
      STRENGTH_LABELS[raw.evidenceStrength] ?? 'Declaração do titular',
    documentaryStatusLabel:
      raw.documentaryStatus === 'PRIMARY_DOCUMENT_ABSENT'
        ? 'Documento primário pendente'
        : 'Documento primário: presente',
    policyVersion: raw.policyVersion,
    recordedAt: date(raw.recordedAt.slice(0, 10)),
    primaryDocumentWarning: 'Documento primário não localizado.',
  };
}

function buildConfirmationGate(raw: RawTransferCostPreview): TransferCostConfirmationGateVM {
  const applied = Boolean(raw.reconstruction?.exists);
  const policy = raw.policy;
  const eligible =
    Boolean(policy?.persistenceEnabled) &&
    policy?.persistenceEligibility === 'ELIGIBLE_CONDITIONAL' &&
    raw.persistenceAllowed === true &&
    !applied;
  const acknowledgement =
    policy?.requiredAcknowledgements?.[0]?.text ??
    'Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está disponível no momento.';
  return {
    acknowledgementText: acknowledgement,
    confirmButtonLabel: 'Confirmar custo declarado',
    secondStepTitle: 'Confirmar custo declarado do lote histórico',
    secondStepBody:
      'Esta ação cria um único evento append-only de reconstrução de custo. O documento primário continuará ausente e a revisão fiscal será necessária.',
    enabled: eligible,
    disabledReason: applied
      ? 'Custo já aplicado por declaração do titular; uma segunda aplicação não é permitida.'
      : eligible
        ? null
        : 'A prévia precisa estar atualizada e atender a todos os requisitos da política.',
    alreadyApplied: applied,
  };
}

export function mapTransferCostPreview(
  raw: RawTransferCostPreview | null | undefined,
): TransferCostPreviewVM | null {
  if (!raw) return null;
  const currency = raw.asset.currency;
  const lots = raw.evidence.records.map((lot) => ({
    quantity: quantity(lot.quantityCovered),
    unitCost: money(lot.unitCost, currency),
    totalCost: money(lot.totalCost, currency),
    acquisitionDate: date(lot.acquisitionDate),
    status: EVIDENCE_STATUS_LABELS[lot.status] ?? 'Status não informado',
    source: lot.source,
  }));
  const market = {
    price: raw.marketSnapshot.price === null
      ? '—'
      : formatCurrency(raw.marketSnapshot.price, currency),
    asOf: date(raw.marketSnapshot.asOf),
    freshnessLabel:
      raw.marketSnapshot.freshness === 'FRESH'
        ? 'Cotação atual (EOD)'
        : raw.marketSnapshot.freshness === 'STALE'
          ? 'Cotação desatualizada'
          : 'Cotação indisponível',
    source: raw.marketSnapshot.source ?? '—',
    stale: raw.marketSnapshot.freshness === 'STALE',
    unavailable: raw.marketSnapshot.quote === null,
  };
  const remainingGroupLabels = remainingGapGroups(raw.confidenceImpact.remainingGaps);
  const differenceLabel =
    raw.costProjection.costDifference.delta !== null
      ? money(raw.costProjection.costDifference.delta, currency)
      : raw.costProjection.costDifference.reason === 'CURRENT_COST_UNKNOWN'
        ? 'Variação numérica não aplicável: custo atual desconhecido.'
        : '—';
  const beforeAfterRows: TransferCostPreviewBeforeAfterRow[] = [
    {
      key: 'quantity',
      label: 'Quantidade',
      before: quantity(raw.before.quantity),
      after: quantity(raw.projectedAfter.quantity),
      note: 'Invariante preservada.',
    },
    {
      key: 'totalCost',
      label: 'Custo total',
      before: money(raw.before.totalCost, currency),
      after: money(raw.projectedAfter.totalCost, currency),
      note: 'Custo remanescente após o consumo canônico das vendas.',
    },
    {
      key: 'averageCost',
      label: 'Custo médio',
      before: money(raw.before.averageCost, currency),
      after: money(raw.projectedAfter.averageCost, currency),
    },
    {
      key: 'marketValue',
      label: 'Valor de mercado',
      before: money(raw.before.marketValue?.amount, currency),
      after: money(raw.projectedAfter.marketValue?.amount, currency),
      note: 'Mesma cotação; invariante preservada.',
    },
    {
      key: 'unrealized',
      label: 'Resultado não realizado',
      before: money(raw.before.unrealizedGainLoss?.amount, currency),
      after: money(raw.projectedAfter.unrealizedGainLoss?.amount, currency),
    },
    {
      key: 'costConfidence',
      label: 'Confiança de custo (ativo)',
      before: confidenceLabel(raw.before.costConfidence),
      after: confidenceLabel(raw.projectedAfter.costConfidence),
    },
    {
      key: 'portfolioCostConfidence',
      label: 'Confiança geral da carteira',
      before: confidenceLabel(raw.confidenceImpact.before.costPortfolio),
      after:
        confidenceLabel(raw.confidenceImpact.projected.costPortfolio) +
        (raw.confidenceImpact.remainingGapCount > 0 ? ' — outros gaps' : ''),
    },
  ];

  return {
    gapId: raw.gapId,
    ticker: raw.asset.ticker,
    assetName: raw.asset.name,
    accountName: raw.transfer.accountName,
    institutionName: raw.transfer.institutionName,
    stateLabel:
      raw.previewState === 'STALE'
        ? 'Prévia desatualizada'
        : raw.previewState === 'READY'
          ? 'Prévia pronta (efêmera)'
          : 'Prévia',
    previewState: raw.previewState,
    ownerDeclarationLabel: 'Declaração do titular',
    documentaryStatusLabel:
      raw.evidence.documentaryStatus === 'PRIMARY_DOCUMENT_PRESENT'
        ? 'Documento primário: presente'
        : 'Documento primário: ausente',
    ownerBanner: ownerBanner(),
    noWriteLabel: 'Nenhuma gravação será realizada.',
    ephemeralLabel: 'Prévia efêmera; não será persistida.',
    strengthLabel: STRENGTH_LABELS[raw.evidence.strength] ?? 'Evidência insuficiente',
    internalStatusLabel:
      raw.evidence.internalStatus === 'VERIFIED'
        ? 'Status interno: verificado (não é prova documental primária)'
        : 'Status interno: não verificado',
    evidence: {
      coverageLabel: `Cobertura da evidência declarada: ${percentage(
        raw.evidence.coveragePercent,
      )}`,
      declaredTotalCost: money(raw.evidence.declaredTotalCost, currency),
      declaredUnitCost:
        raw.evidence.declaredUnitCosts.length === 1
          ? money(raw.evidence.declaredUnitCosts[0], currency)
          : `${raw.evidence.declaredUnitCosts.length} lotes declarados`,
      acquisitionDates: raw.evidence.acquisitionDates.map(date).join(', ') || '—',
      lots,
      sourceLabel:
        'Fonte do custo/data: Declaração do titular registrada em cost_basis_evidence.',
    },
    market,
    beforeAfterRows,
    cost: {
      declaredHistoricalCost: money(raw.costProjection.declaredHistoricalCost, currency),
      transferredQuantity: quantity(raw.costProjection.transferredQuantity),
      currentQuantity: quantity(raw.costProjection.currentQuantity),
      remainingCost: money(raw.costProjection.projectedRemainingCost, currency),
      averageCost: money(raw.costProjection.projectedAverageCost, currency),
      consumedCost: money(raw.costProjection.projectedCostConsumedBySales, currency),
      costAtTransfer: money(raw.costProjection.projectedCostAtTransfer, currency),
      differenceLabel,
      modelLabel:
        'Modelo: evento de reconstrução de aquisição histórica, simulado em memória com o motor canônico.',
      attributionLabel:
        'Atribuição: custo carregado do lote transferido, consumido proporcionalmente pelas vendas.',
      quantityInvariantLabel: raw.costProjection.quantityInvariant
        ? 'Quantidade preservada.'
        : 'Quantidade divergente — prévia inválida.',
      marketValueInvariantLabel: raw.costProjection.marketValueInvariant
        ? 'Valor de mercado preservado para a mesma cotação.'
        : 'Valor de mercado divergente — prévia inválida.',
    },
    realized: {
      hasPriorSales: raw.realizedImpact.hasPriorSales,
      warning: raw.realizedImpact.hasPriorSales
        ? 'A reconstrução também altera a base histórica consumida por vendas posteriores.'
        : 'Não há vendas posteriores à transferência.',
      rows: raw.realizedImpact.sales.map((sale) => ({
        transactionId: sale.transactionId,
        tradeDate: date(sale.tradeDate),
        quantity: quantity(sale.quantity),
        unitPrice: money(sale.unitPrice, currency),
        beforeStatus: realizedStatusLabel(sale.before.status),
        beforeCost: money(sale.before.costBasisRemoved, currency),
        beforeGain: money(sale.before.realizedGainLoss, currency),
        afterStatus: realizedStatusLabel(sale.after.status),
        afterCost: money(sale.after.costBasisRemoved, currency),
        afterGain: money(sale.after.realizedGainLoss, currency),
        afterPercent: percentage(sale.after.realizedReturnPercentage),
      })),
    },
    confidence: {
      beforeTwr: confidenceLabel(raw.confidenceImpact.before.twr),
      projectedTwr: confidenceLabel(raw.confidenceImpact.projected.twr),
      beforeOpening: confidenceLabel(raw.confidenceImpact.before.opening),
      projectedOpening: confidenceLabel(raw.confidenceImpact.projected.opening),
      beforeSeries: confidenceLabel(raw.confidenceImpact.before.series),
      projectedSeries: confidenceLabel(raw.confidenceImpact.projected.series),
      beforeCostAsset: confidenceLabel(raw.confidenceImpact.before.costAsset),
      projectedCostAsset: confidenceLabel(raw.confidenceImpact.projected.costAsset),
      beforeCostPortfolio: confidenceLabel(raw.confidenceImpact.before.costPortfolio),
      projectedCostPortfolio: confidenceLabel(
        raw.confidenceImpact.projected.costPortfolio,
      ),
      resolvedCount: raw.confidenceImpact.resolvedGapIds.length,
      remainingCount: raw.confidenceImpact.remainingGapCount,
      remainingGapLabels: remainingGroupLabels,
      presetRows: raw.confidenceImpact.presetImpact.map((preset) => ({
        preset: PRESET_LABELS[preset.preset] ?? preset.preset,
        transferGapRemoved: preset.transferGapRemoved ? 'Sim' : 'Não',
        remainingCount: preset.remainingGapCount,
        projectedOverall: confidenceLabel(preset.projectedOverall),
      })),
      gapStatusLabel:
        raw.confidenceImpact.gapStatusAfter === 'EVIDENCE_PENDING'
          ? 'Evidência pendente'
          : raw.confidenceImpact.gapStatusAfter === 'OPEN'
            ? 'Aberta'
            : raw.confidenceImpact.gapStatusAfter,
      falseCompleteNote:
        'A confiança geral permanece parcial; esta prévia não declara a rentabilidade como completa.',
    },
    performance: {
      twrLine: `TWR principal: inalterado (não recalculado). Confiança relacionada: ${confidenceLabel(
        raw.performanceImpact.openingConfidenceBefore,
      )} → ${confidenceLabel(raw.performanceImpact.openingConfidenceProjected)}.`,
      rationale:
        'Custo histórico não altera quantidade, valor de mercado nem o valor do TWR; altera a base de custo, o resultado realizado projetado e a confiança de custo.',
    },
    tax: {
      badge:
        TAX_BADGE_LABELS[raw.taxImpact.badgeKey] ??
        'Impacto fiscal potencial — revisão necessária',
      detail:
        'A base de custo e o ganho de capital futuro podem mudar; vendas posteriores podem exigir revisão.',
      noReassessmentLabel:
        'Nenhum imposto foi recalculado ou aplicado nesta prévia.',
    },
    policy: raw.policy ? mapTransferCostPolicy(raw.policy) : null,
    reconstruction: raw.reconstruction
      ? mapTransferCostReconstruction(raw.reconstruction, currency)
      : null,
    confirmation: buildConfirmationGate(raw),
    ledgerFingerprint: raw.expectedLedgerFingerprint,
    evidenceFingerprint: raw.expectedEvidenceFingerprint,
    acknowledgementKey:
      raw.policy?.requiredAcknowledgements?.[0]?.key ??
      'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
    policyVersion: raw.policy?.policyVersion ?? 'OWNER_DECLARATION_COST_POLICY_V1',
    warnings: raw.warnings.map((warning) => ({
      label: WARNING_LABELS[warning.code] ?? warning.labelKey,
      severity: warning.severity,
    })),
    fingerprintShort: raw.expectedLedgerFingerprint.slice(0, 12),
    persistenceAllowed: raw.persistenceAllowed === true,
    generatedAtDisplay: date(raw.generatedAt.slice(0, 10)),
  };
}

