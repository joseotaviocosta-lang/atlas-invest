/**
 * APP-23D-R3B-R2 — TRANSFER_IN owner-declared cost persistence policy.
 *
 * Pure, deterministic policy layer. It decides *whether* an explicit owner
 * declaration may eventually be used as operational acquisition cost, *how* the
 * resulting reconstruction event must look, and *which* conflicts must fail
 * closed. It never persists anything, never mutates the original TRANSFER_IN
 * and never promotes `OWNER_DECLARATION_ONLY` to documentary proof.
 *
 * Core distinction preserved forever:
 *
 *   "I can compute using this value"   (operational cost confidence)
 *   !=
 *   "I hold the primary document that proves this value" (documentary proof)
 */
import { createHash } from 'node:crypto';
import { Currency, Money, Quantity } from '@atlas/domain';
import type { TransferCostEvidenceInput, TransferEvidenceRecord } from './performance-transfer-evidence';

export const OWNER_DECLARATION_COST_POLICY_VERSION = 'OWNER_DECLARATION_COST_POLICY_V1';
export const TRANSFER_COST_RECONSTRUCTION_EVENT_TYPE =
  'HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT';
export const TRANSFER_COST_RECONSTRUCTION_EVENT_VERSION = 1;

/**
 * APP-23D-R3B-R3 � persistence is implemented, but exclusively through the
 * explicit human confirmation gate (two-step acknowledgement + fingerprints).
 */
export const OWNER_DECLARATION_PERSISTENCE_ENABLED = true;

export const TRANSFER_COST_POLICY_IDS = ['A', 'B', 'C', 'D'] as const;
export type TransferCostPolicyId = (typeof TRANSFER_COST_POLICY_IDS)[number];

/** The selected policy: conditional owner-declaration acceptance. */
export const SELECTED_TRANSFER_COST_POLICY_ID: TransferCostPolicyId = 'C';

export interface TransferCostPolicyAlternative {
  id: TransferCostPolicyId;
  name: string;
  summary: string;
  pros: readonly string[];
  cons: readonly string[];
  admissible: boolean;
  selected: boolean;
  rejectionReason: string | null;
}

export const TRANSFER_COST_POLICY_CATALOG: readonly TransferCostPolicyAlternative[] = [
  {
    id: 'A',
    name: 'Nunca persistir a declaração do titular',
    summary:
      'Somente documento primário (nota de corretagem/extrato de custódia) pode se tornar custo canônico.',
    pros: [
      'Máxima pureza documental: nenhum valor operacional sem prova primária.',
      'Elimina qualquer risco de o cálculo operacional se confundir com prova fiscal.',
    ],
    cons: [
      'Mantém permanentemente desconhecido o custo de transferências antigas sem documento.',
      'Impede qualquer evolução de confiança de custo/performance sem o documento.',
      'Não reconhece que o titular é, na prática, a única fonte remanescente do fato histórico.',
    ],
    admissible: true,
    selected: false,
    rejectionReason: 'Não diferencia "não consigo calcular" de "não consigo provar".',
  },
  {
    id: 'B',
    name: 'Persistir com aviso permanente de proveniência',
    summary:
      'A declaração do titular pode virar custo canônico, mas a origem fica marcada para sempre.',
    pros: [
      'Desbloqueia o cálculo operacional com proveniência explícita e permanente.',
      'Simples de auditar: todo valor declara sua origem.',
    ],
    cons: [
      'Não define critérios de aceitação (quantidade, cobertura, contradição documental).',
      'Risco de banalizar a aplicação de declarações incompletas ou contraditórias.',
      'Não separa confiança operacional de confiança documental/fiscal.',
    ],
    admissible: true,
    selected: false,
    rejectionReason: 'Falta gate condicional explícito e fail-closed.',
  },
  {
    id: 'C',
    name: 'Persistência condicional com proveniência permanente',
    summary:
      'Aceita a declaração do titular apenas quando quantidade, cobertura, declaração explícita, confirmação humana forte, ausência de contradição documental e trilha de auditoria completa estão satisfeitas. A origem permanece OWNER_DECLARATION_ONLY.',
    pros: [
      'Reconhece o valor operacional sem falsa prova documental.',
      'Critérios objetivos e testáveis, com fail-closed em contradição ou incompletude.',
      'Permite evolução futura da política por versão, preservando histórico.',
    ],
    cons: [
      'Exige confirmação humana forte e trilha de auditoria mais elaborada.',
      'Ainda assim o cálculo operacional pode divergir da realidade histórica.',
      'Não substitui a necessidade futura do documento primário.',
    ],
    admissible: true,
    selected: true,
    rejectionReason: null,
  },
  {
    id: 'D',
    name: 'Separar custo operacional de custo documental',
    summary:
      'Permite cálculo operacional com status documental permanentemente incompleto.',
    pros: [
      'Separação conceitual correta entre "calcular" e "provar".',
      'Compatível com a evolução de confiança por dimensão.',
    ],
    cons: [
      'Sozinha, não define quando a declaração é admissível (pode aceitar qualquer valor).',
      'Risco de o "custo operacional" ser lido como custo fiscal definitivo.',
    ],
    admissible: true,
    selected: false,
    rejectionReason:
      'Adotada como dimensão complementar dentro da Política C, não como política autônoma.',
  },
];

export const TRANSFER_COST_PERSISTENCE_ELIGIBILITIES = [
  'ELIGIBLE_CONDITIONAL',
  'CONDITIONALLY_ELIGIBLE',
  'NOT_ELIGIBLE',
] as const;
export type TransferCostPersistenceEligibility =
  (typeof TRANSFER_COST_PERSISTENCE_ELIGIBILITIES)[number];

/** Gap transition states. Deliberately distinct from the R3A gap enum. */
export const TRANSFER_COST_GAP_TRANSITIONS = [
  'EVIDENCE_PENDING',
  'OWNER_DECLARATION_APPLIED',
  'DOCUMENTARY_EVIDENCE_PENDING',
  'DOCUMENTED',
  'REJECTED',
] as const;
export type TransferCostGapTransition = (typeof TRANSFER_COST_GAP_TRANSITIONS)[number];

export const TRANSFER_COST_CONFIRMATION_STRENGTHS = [
  'CHECKBOX_AND_SECOND_STEP',
] as const;
export type TransferCostConfirmationStrength =
  (typeof TRANSFER_COST_CONFIRMATION_STRENGTHS)[number];

export interface TransferCostAcknowledgement {
  key: string;
  text: string;
}

export interface TransferCostConfidenceDimensions {
  costCalculation: {
    status: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
    basis: 'UNKNOWN_COST' | 'OWNER_DECLARATION' | 'PRIMARY_DOCUMENT';
    operational: boolean;
    documented: boolean;
  };
  documentary: {
    status: 'DOCUMENTED' | 'INCOMPLETE';
    primaryDocument: 'PRESENT' | 'ABSENT';
  };
  taxEvidence: {
    status: 'TAX_DOCUMENTED' | 'OWNER_DECLARATION_ONLY' | 'NONE';
  };
  performance: {
    twrStatus: string;
    transferCostComponent: 'OPEN' | 'OPERATIONALLY_RESOLVED';
    documentaryGapRemains: boolean;
    externalFlowGapRemains: boolean;
  };
}

export interface TransferCostPersistencePolicy {
  policyVersion: string;
  selectedPolicyId: TransferCostPolicyId;
  evaluatedPolicyIds: TransferCostPolicyId[];
  persistenceEligibility: TransferCostPersistenceEligibility;
  eligibilityReasons: string[];
  blockers: string[];
  evidenceStrength: string;
  internalRecordStatus: 'VERIFIED';
  documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' | 'PRIMARY_DOCUMENT_PRESENT';
  /** Documentary promotion is permanently forbidden for owner declarations. */
  documentaryPromotionAllowed: false;
  requiredAcknowledgements: TransferCostAcknowledgement[];
  confirmationStrength: TransferCostConfirmationStrength;
  confirmationIsTwoStep: true;
  preCheckedByDefault: false;
  fiscalReviewRequired: true;
  fiscalReviewReasonCodes: string[];
  persistenceEnabled: boolean;
  disabledReason: string;
  primaryDocumentRequiredForDocumentedStatus: true;
  gapTransition: {
    current: TransferCostGapTransition;
    afterOperationalApplication: TransferCostGapTransition;
    documentary: TransferCostGapTransition;
    terminalDocumented: TransferCostGapTransition;
    rejected: TransferCostGapTransition;
    operationalGapCloses: boolean;
    documentaryGapCloses: boolean;
  };
  confidence: {
    before: TransferCostConfidenceDimensions;
    afterOperationalApplication: TransferCostConfidenceDimensions;
  };
  workbench: {
    appliedByOwnerDeclarationLabelKey: string;
    primaryDocumentPendingLabelKey: string;
    primaryDocumentMissingDisclosure: string;
  };
  disclosureKeys: string[];
  policyText: string;
  priorInstitution: {
    status: 'UNKNOWN' | 'EXTERNAL_REFERENCE_ONLY';
    name: string | null;
    accountReference: string | null;
    note: string;
  };
}

export interface ExistingTransferCostReconstruction {
  eventId: string;
  sourceTransferTransactionId: string;
  appliedCost: string;
  appliedAcquisitionDate: string;
  policyVersion: string;
  evidenceFingerprint: string;
  status: 'ACTIVE' | 'SUPERSEDED' | 'REJECTED';
}

export interface TransferCostReconstructionImpact {
  declaredHistoricalCost: string;
  projectedCostConsumedBySales: string;
  projectedRemainingCost: string | null;
  soldAfterTransferQuantity: string;
  currentQuantity: string;
}

export interface HistoricalAcquisitionLotDraft {
  evidenceRecordId: string;
  evidenceVersion: number;
  quantity: string;
  unitCost: string | null;
  totalCost: string;
  currency: string;
  acquisitionDate: string;
  source: string;
  sourceReference: string;
}

export interface HistoricalAcquisitionReconstructionEventDraft {
  eventId: string;
  eventType: typeof TRANSFER_COST_RECONSTRUCTION_EVENT_TYPE;
  eventVersion: typeof TRANSFER_COST_RECONSTRUCTION_EVENT_VERSION;
  policyVersion: string;
  policyId: TransferCostPolicyId;
  portfolioId: string;
  assetId: string;
  ticker: string;
  sourceTransferTransactionId: string;
  sourceTransferTradeDate: string;
  destinationAccountId: string;
  destinationInstitutionName: string;
  sourceLot: {
    originCustody: 'EXTERNAL_UNTRACKED_ACCOUNT';
    /** The asset was NOT in the tracked destination account on this date. */
    destinationAccountCustodyOnAcquisitionDate: false;
    effectiveAcquisitionDate: string;
    lots: HistoricalAcquisitionLotDraft[];
    priorInstitution: {
      status: 'UNKNOWN' | 'EXTERNAL_REFERENCE_ONLY';
      name: string | null;
      accountReference: string | null;
      sourceReference: string | null;
    };
  };
  quantityCovered: string;
  declaredHistoricalCost: string;
  currency: string;
  evidenceStrength: 'OWNER_DECLARATION_ONLY';
  evidenceRecordIds: string[];
  evidenceFingerprint: string;
  documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT';
  sourceType: 'OWNER_DECLARATION_CONFIRMED';
  sourceReference: string;
  reason: string;
  humanActor: {
    principalId: string;
    acknowledgementKey: string;
  };
  confirmedAt: string;
  bitemporal: {
    effectiveFinancialDate: string;
    effectiveCustodyDate: string;
    systemRecordedAt: string;
    appliedAt: 'CUSTODY_DATE_BOUNDARY';
    ledgerOrderKey: string;
  };
  soldQuantityAudit: {
    subsequentSoldQuantity: string;
    remainingQuantity: string;
    costConsumedBySales: string;
    remainingCost: string | null;
    historicalRealizedResultRecalculationRequired: true;
  };
  taxConsequences: {
    fiscalReviewRequired: true;
    automaticTaxRewriteForbidden: true;
    reasonCodes: string[];
  };
  performanceConsequences: {
    improves: string[];
    doesNotFix: string[];
    twrRemainsPartial: true;
    documentaryGapRemains: true;
  };
  immutability: {
    appendOnly: true;
    originalTransferMutated: false;
    createsCashMovement: false;
    changesQuantity: false;
    changesMarketValue: false;
    createsNewTrade: false;
    newTransactionTypeAdded: false;
  };
}

export const TRANSFER_COST_RECONSTRUCTION_OUTCOMES = [
  'ELIGIBLE',
  'EXACT_DUPLICATE',
  'STALE_PREVIEW',
  'EVIDENCE_CHANGED',
  'CONFLICTING_RECONSTRUCTION',
  'ACKNOWLEDGEMENT_REQUIRED',
  'POLICY_VERSION_MISMATCH',
  'QUANTITY_EXCEEDS_TRANSFER',
  'COVERAGE_INCOMPLETE',
  'CUSTODY_QUANTITY_INCONSISTENT',
  'NOT_ELIGIBLE',
] as const;
export type TransferCostReconstructionOutcome =
  (typeof TRANSFER_COST_RECONSTRUCTION_OUTCOMES)[number];

export interface TransferCostReconstructionConfirmationRequest {
  portfolioId: string;
  gapId: string;
  /** Fingerprint returned by the preview (ledger + evidence + quote + gaps). */
  expectedLedgerFingerprint: string;
  /** Fingerprint of the evidence rows used by the preview. */
  expectedEvidenceFingerprint: string;
  acknowledgement: boolean;
  acknowledgementKey: string;
  policyVersion: string;
}

export interface TransferCostReconstructionConfirmationInput {
  request: TransferCostReconstructionConfirmationRequest;
  record: TransferEvidenceRecord;
  verifiedEvidence: readonly TransferCostEvidenceInput[];
  policy: TransferCostPersistencePolicy;
  currentLedgerFingerprint: string;
  impact: TransferCostReconstructionImpact;
  existingReconstructions: readonly ExistingTransferCostReconstruction[];
  principalId: string;
  confirmedAt: string;
}

export interface TransferCostReconstructionConfirmationResult {
  outcome: TransferCostReconstructionOutcome;
  httpStatus: 200 | 400 | 409 | 422;
  code: string;
  reasons: string[];
  duplicateOf: string | null;
  event: HistoricalAcquisitionReconstructionEventDraft | null;
}

export const OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY =
  'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1';

const ACKNOWLEDGEMENTS: readonly TransferCostAcknowledgement[] = [
  {
    key: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
    text:
      'Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está disponível no momento.',
  },
  {
    key: 'DOCUMENTARY_STATUS_REMAINS_INCOMPLETE_V1',
    text:
      'Entendo que o custo continuará marcado como declaração do titular e que a ausência do documento primário permanecerá registrada.',
  },
  {
    key: 'FISCAL_REVIEW_REQUIRED_V1',
    text:
      'Entendo que vendas posteriores podem ter resultado recalculado e que uma revisão fiscal será necessária.',
  },
];

const FISCAL_REVIEW_REASON_CODES = [
  'HISTORICAL_REALIZED_RESULT_RECALCULATION_REQUIRED',
  'PRIOR_SALES_MAY_AFFECT_TAX_BASIS',
  'AUTOMATIC_TAX_REWRITE_FORBIDDEN',
] as const;

function unique(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Canonical evidence fingerprint. Covers evidence identity/values/status plus the
 * documentary status and policy contract, so any change invalidates a confirmation.
 */
export function computeReconstructionEvidenceFingerprint(input: {
  verifiedEvidence: readonly TransferCostEvidenceInput[];
  documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' | 'PRIMARY_DOCUMENT_PRESENT';
  evidenceStrength: string;
  policyVersion?: string;
}): string {
  const rows = [...input.verifiedEvidence]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((row) => ({
      id: row.id,
      evidenceType: row.evidenceType,
      source: row.source,
      sourceReference: row.sourceReference,
      status: row.status,
      version: row.version,
      quantityCovered: row.quantityCovered,
      unitCost: row.unitCost,
      totalCost: row.totalCost,
      currency: row.currency,
      acquisitionDate: row.acquisitionDate,
      confirmedAt: row.confirmedAt,
    }));
  const payload = stableStringify({
    scope: 'TRANSFER_COST_EVIDENCE_V1',
    policyVersion: input.policyVersion ?? OWNER_DECLARATION_COST_POLICY_VERSION,
    documentaryStatus: input.documentaryStatus,
    evidenceStrength: input.evidenceStrength,
    rows,
  });
  return createHash('sha256').update(payload).digest('hex');
}

function totalCostOf(rows: readonly TransferCostEvidenceInput[], currency: string): Money {
  const typed = currency as Currency;
  let total = Money.zero(typed);
  for (const row of rows) {
    if (row.totalCost !== null) {
      total = total.add(Money.from(row.totalCost, typed));
      continue;
    }
    const derived = Money.from(row.unitCost ?? '0', typed).multiply(
      Quantity.from(row.quantityCovered),
    );
    total = total.add(derived);
  }
  return total;
}

function sumQuantity(values: readonly string[]): Quantity {
  return values.reduce((acc, value) => acc.add(Quantity.from(value)), Quantity.from('0'));
}

function isAfter(date: string, reference: string): boolean {
  return date > reference;
}

/**
 * Evaluates whether the selected policy (C) would accept this declaration.
 * Fail-closed: anything unclear/contradictory is NOT_ELIGIBLE.
 */
export function evaluateTransferCostPersistencePolicy(input: {
  record: TransferEvidenceRecord;
  verifiedEvidence: readonly TransferCostEvidenceInput[];
  soldAfterTransfer: readonly { transactionId: string; tradeDate: string; quantity: string }[];
  remainingGapCodes: readonly string[];
  twrStatus: string;
}): TransferCostPersistencePolicy {
  const { record } = input;
  const transferQuantity = Quantity.from(record.quantity);
  const verified = input.verifiedEvidence.filter((row) => row.status === 'VERIFIED');
  const covered = sumQuantity(verified.map((row) => row.quantityCovered));
  const coverageExact = !covered.isZero() && covered.compare(transferQuantity) === 0;
  const coverageExceeds = covered.compare(transferQuantity) > 0;
  const documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' | 'PRIMARY_DOCUMENT_PRESENT' =
    record.evidence.strength === 'PRIMARY'
      ? 'PRIMARY_DOCUMENT_PRESENT'
      : 'PRIMARY_DOCUMENT_ABSENT';
  const ownerDeclarationOnly = record.evidence.strength === 'OWNER_DECLARATION_ONLY';

  const soldAfter = sumQuantity(
    input.soldAfterTransfer
      .filter((row) => isAfter(row.tradeDate, record.tradeDate))
      .map((row) => row.quantity),
  );
  const currentQuantity = Quantity.from(
    record.currentPosition.portfolioQuantity ?? record.currentPosition.accountQuantity ?? '0',
  );
  const custodyConsistent = input.record.quantityProvenance.fullyTransferOriginated
    ? soldAfter.add(currentQuantity).compare(transferQuantity) === 0
    : true;

  const blockers: string[] = [];
  const eligibilityReasons: string[] = [];

  if (verified.length === 0) {
    blockers.push('NO_VERIFIED_EVIDENCE');
  }
  if (record.evidence.strength === 'INSUFFICIENT') {
    blockers.push('EVIDENCE_INSUFFICIENT');
  }
  if (!coverageExact) {
    blockers.push(coverageExceeds ? 'COVERAGE_EXCEEDS_TRANSFER' : 'COVERAGE_INCOMPLETE');
  }
  if (!custodyConsistent) {
    blockers.push('CUSTODY_QUANTITY_INCONSISTENT');
  }

  let declaredTotal: Money | null = null;
  if (verified.length > 0) {
    try {
      declaredTotal = totalCostOf(verified, record.currency);
    } catch {
      blockers.push('DECLARED_COST_INVALID');
    }
  }
  if (declaredTotal) {
    if (!declaredTotal.isPositive()) blockers.push('DECLARED_COST_NOT_POSITIVE');
  }
  for (const row of verified) {
    if (row.currency !== record.currency) blockers.push('EVIDENCE_CURRENCY_MISMATCH');
    if (isAfter(row.acquisitionDate, record.tradeDate)) {
      blockers.push('ACQUISITION_DATE_AFTER_CUSTODY');
    }
    if (row.confirmedAt === null) blockers.push('EVIDENCE_NOT_HUMAN_CONFIRMED');
  }
  if (record.evidence.acquisitionDates.length === 0) {
    blockers.push('ACQUISITION_DATE_MISSING');
  }
  if (documentaryStatus === 'PRIMARY_DOCUMENT_ABSENT' && record.evidence.strength !== 'OWNER_DECLARATION_ONLY') {
    // SUPPORTING evidence without primary document: admissible but still conditional.
    eligibilityReasons.push('SUPPORTING_EVIDENCE_NOT_PRIMARY');
  }

  if (blockers.length === 0) {
    eligibilityReasons.push('QUANTITY_MATCHES_TRANSFER');
    eligibilityReasons.push('COVERAGE_IS_100_PERCENT');
    eligibilityReasons.push('EXPLICIT_OWNER_DECLARATION');
    eligibilityReasons.push('NO_DOCUMENTARY_CONTRADICTION');
    eligibilityReasons.push('AUDIT_TRAIL_COMPLETE');
    if (ownerDeclarationOnly) eligibilityReasons.push('OWNER_DECLARATION_ONLY_PRESERVED');
  }
  if (record.quantityProvenance.fullyTransferOriginated) {
    eligibilityReasons.push('FULL_TRANSFER_ORIGINATED_POSITION');
  } else {
    eligibilityReasons.push('MIXED_ACQUISITION_HISTORY');
  }
  if (input.remainingGapCodes.includes('MISSING_EXTERNAL_CASH_FLOWS')) {
    eligibilityReasons.push('EXTERNAL_FLOW_GAP_UNCHANGED');
  }

  const persistenceEligibility: TransferCostPersistenceEligibility =
    blockers.length === 0
      ? 'ELIGIBLE_CONDITIONAL'
      : blockers.some((code) =>
            [
              'EVIDENCE_CURRENCY_MISMATCH',
              'ACQUISITION_DATE_AFTER_CUSTODY',
              'DECLARED_COST_INVALID',
              'DECLARED_COST_NOT_POSITIVE',
              'CUSTODY_QUANTITY_INCONSISTENT',
              'COVERAGE_EXCEEDS_TRANSFER',
              'EVIDENCE_INSUFFICIENT',
            ].includes(code),
          )
        ? 'NOT_ELIGIBLE'
        : 'CONDITIONALLY_ELIGIBLE';

  const costIncomplete = record.currentPosition.costBasisStatus === 'INCOMPLETE';
  const primaryDocumentPresent = documentaryStatus === 'PRIMARY_DOCUMENT_PRESENT';

  const before: TransferCostConfidenceDimensions = {
    costCalculation: {
      status: costIncomplete ? 'PARTIAL' : 'COMPLETE',
      basis: costIncomplete ? 'UNKNOWN_COST' : primaryDocumentPresent ? 'PRIMARY_DOCUMENT' : 'OWNER_DECLARATION',
      operational: !costIncomplete,
      documented: primaryDocumentPresent,
    },
    documentary: {
      status: primaryDocumentPresent ? 'DOCUMENTED' : 'INCOMPLETE',
      primaryDocument: primaryDocumentPresent ? 'PRESENT' : 'ABSENT',
    },
    taxEvidence: {
      status: primaryDocumentPresent
        ? 'TAX_DOCUMENTED'
        : ownerDeclarationOnly
          ? 'OWNER_DECLARATION_ONLY'
          : record.evidence.strength === 'INSUFFICIENT'
            ? 'NONE'
            : 'OWNER_DECLARATION_ONLY',
    },
    performance: {
      twrStatus: input.twrStatus,
      transferCostComponent: 'OPEN',
      documentaryGapRemains: true,
      externalFlowGapRemains: input.remainingGapCodes.includes('MISSING_EXTERNAL_CASH_FLOWS'),
    },
  };

  const afterOperationalApplication: TransferCostConfidenceDimensions = {
    costCalculation: {
      status: persistenceEligibility === 'ELIGIBLE_CONDITIONAL' ? 'COMPLETE' : before.costCalculation.status,
      basis: 'OWNER_DECLARATION',
      operational: persistenceEligibility === 'ELIGIBLE_CONDITIONAL',
      documented: false,
    },
    documentary: {
      status: primaryDocumentPresent ? 'DOCUMENTED' : 'INCOMPLETE',
      primaryDocument: primaryDocumentPresent ? 'PRESENT' : 'ABSENT',
    },
    taxEvidence: {
      status: primaryDocumentPresent
        ? 'TAX_DOCUMENTED'
        : ownerDeclarationOnly
          ? 'OWNER_DECLARATION_ONLY'
          : 'NONE',
    },
    performance: {
      twrStatus: input.twrStatus,
      transferCostComponent:
        persistenceEligibility === 'ELIGIBLE_CONDITIONAL'
          ? 'OPERATIONALLY_RESOLVED'
          : 'OPEN',
      documentaryGapRemains: true,
      externalFlowGapRemains: input.remainingGapCodes.includes('MISSING_EXTERNAL_CASH_FLOWS'),
    },
  };

  return {
    policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
    selectedPolicyId: SELECTED_TRANSFER_COST_POLICY_ID,
    evaluatedPolicyIds: [...TRANSFER_COST_POLICY_IDS],
    persistenceEligibility,
    eligibilityReasons: unique(eligibilityReasons),
    blockers: unique(blockers),
    evidenceStrength: record.evidence.strength,
    internalRecordStatus: 'VERIFIED',
    documentaryStatus,
    documentaryPromotionAllowed: false,
    requiredAcknowledgements: [...ACKNOWLEDGEMENTS],
    confirmationStrength: 'CHECKBOX_AND_SECOND_STEP',
    confirmationIsTwoStep: true,
    preCheckedByDefault: false,
    fiscalReviewRequired: true,
    fiscalReviewReasonCodes: [...FISCAL_REVIEW_REASON_CODES],
    persistenceEnabled: OWNER_DECLARATION_PERSISTENCE_ENABLED,
    disabledReason: 'HUMAN_CONFIRMATION_REQUIRED',
    primaryDocumentRequiredForDocumentedStatus: true,
    gapTransition: {
      current: 'EVIDENCE_PENDING',
      afterOperationalApplication: 'OWNER_DECLARATION_APPLIED',
      documentary: 'DOCUMENTARY_EVIDENCE_PENDING',
      terminalDocumented: 'DOCUMENTED',
      rejected: 'REJECTED',
      operationalGapCloses: persistenceEligibility === 'ELIGIBLE_CONDITIONAL',
      documentaryGapCloses: false,
    },
    confidence: { before, afterOperationalApplication },
    workbench: {
      appliedByOwnerDeclarationLabelKey: 'TRANSFER_GAP.APPLIED_BY_OWNER_DECLARATION',
      primaryDocumentPendingLabelKey: 'TRANSFER_GAP.PRIMARY_DOCUMENT_PENDING',
      primaryDocumentMissingDisclosure: 'Documento primário não localizado.',
    },
    disclosureKeys: [
      'POLICY.OPERATIONAL_COST_NOT_DOCUMENTARY_PROOF',
      'POLICY.PRIMARY_DOCUMENT_STILL_MISSING',
      'POLICY.TAX_REVIEW_REQUIRED',
      'POLICY.OWNER_WRITE_DISABLED',
    ],
    policyText:
      'O Atlas pode futuramente usar esta declaração para cálculo operacional, mas a ausência de documento primário continuará registrada.',
    priorInstitution: {
      status: 'UNKNOWN',
      name: null,
      accountReference: null,
      note:
        'A instituição de origem da custódia histórica é desconhecida no Atlas. Referências externas de posição não comprovam custo nem corretora de origem.',
    },
  };
}

function deterministicEventId(input: {
  sourceTransferTransactionId: string;
  policyVersion: string;
  evidenceFingerprint: string;
}): string {
  const canonical = `${input.sourceTransferTransactionId}|${input.policyVersion}|${input.evidenceFingerprint}`;
  return `tcr_${createHash('sha256').update(canonical).digest('hex').slice(0, 24)}`;
}

/**
 * Plans the canonical append-only reconstruction event. Pure: the caller injects
 * the confirmation timestamp and principal. Nothing is persisted.
 */
export function planHistoricalAcquisitionReconstructionEvent(input: {
  record: TransferEvidenceRecord;
  verifiedEvidence: readonly TransferCostEvidenceInput[];
  policy: TransferCostPersistencePolicy;
  impact: TransferCostReconstructionImpact;
  principalId: string;
  confirmedAt: string;
  evidenceFingerprint: string;
}): HistoricalAcquisitionReconstructionEventDraft {
  const verified = input.verifiedEvidence.filter((row) => row.status === 'VERIFIED');
  const total = totalCostOf(verified, input.record.currency);
  const acquisitionDates = unique(verified.map((row) => row.acquisitionDate)).sort();
  const effectiveAcquisitionDate = acquisitionDates[0] ?? input.record.tradeDate;
  const eventId = deterministicEventId({
    sourceTransferTransactionId: input.record.transactionId,
    policyVersion: input.policy.policyVersion,
    evidenceFingerprint: input.evidenceFingerprint,
  });

  const lots: HistoricalAcquisitionLotDraft[] = verified
    .map((row) => ({
      evidenceRecordId: row.id,
      evidenceVersion: row.version,
      quantity: row.quantityCovered,
      unitCost: row.unitCost,
      totalCost:
        row.totalCost ??
        Money.from(row.unitCost ?? '0', input.record.currency as Currency)
          .multiply(Quantity.from(row.quantityCovered))
          .amount,
      currency: row.currency,
      acquisitionDate: row.acquisitionDate,
      source: row.source,
      sourceReference: row.sourceReference,
    }))
    .sort((a, b) =>
      a.acquisitionDate !== b.acquisitionDate
        ? a.acquisitionDate.localeCompare(b.acquisitionDate)
        : a.evidenceRecordId.localeCompare(b.evidenceRecordId),
    );

  return {
    eventId,
    eventType: TRANSFER_COST_RECONSTRUCTION_EVENT_TYPE,
    eventVersion: TRANSFER_COST_RECONSTRUCTION_EVENT_VERSION,
    policyVersion: input.policy.policyVersion,
    policyId: input.policy.selectedPolicyId,
    portfolioId: input.record.portfolioId,
    assetId: input.record.asset.id,
    ticker: input.record.asset.ticker,
    sourceTransferTransactionId: input.record.transactionId,
    sourceTransferTradeDate: input.record.tradeDate,
    destinationAccountId: input.record.accountId,
    destinationInstitutionName: input.record.institutionName,
    sourceLot: {
      originCustody: 'EXTERNAL_UNTRACKED_ACCOUNT',
      destinationAccountCustodyOnAcquisitionDate: false,
      effectiveAcquisitionDate,
      lots,
      priorInstitution: {
        status: input.policy.priorInstitution.status,
        name: input.policy.priorInstitution.name,
        accountReference: input.policy.priorInstitution.accountReference,
        sourceReference: null,
      },
    },
    quantityCovered: input.record.quantity,
    declaredHistoricalCost: total.amount,
    currency: input.record.currency,
    evidenceStrength: 'OWNER_DECLARATION_ONLY',
    evidenceRecordIds: verified.map((row) => row.id).sort(),
    evidenceFingerprint: input.evidenceFingerprint,
    documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
    sourceType: 'OWNER_DECLARATION_CONFIRMED',
    sourceReference: 'cost_basis_evidence',
    reason: 'OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT',
    humanActor: {
      principalId: input.principalId,
      acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
    },
    confirmedAt: input.confirmedAt,
    bitemporal: {
      effectiveFinancialDate: effectiveAcquisitionDate,
      effectiveCustodyDate: input.record.tradeDate,
      systemRecordedAt: input.confirmedAt,
      appliedAt: 'CUSTODY_DATE_BOUNDARY',
      ledgerOrderKey: `${input.record.tradeDate}::${input.confirmedAt}::${eventId}`,
    },
    soldQuantityAudit: {
      subsequentSoldQuantity: input.impact.soldAfterTransferQuantity,
      remainingQuantity: input.impact.currentQuantity,
      costConsumedBySales: input.impact.projectedCostConsumedBySales,
      remainingCost: input.impact.projectedRemainingCost,
      historicalRealizedResultRecalculationRequired: true,
    },
    taxConsequences: {
      fiscalReviewRequired: true,
      automaticTaxRewriteForbidden: true,
      reasonCodes: [...FISCAL_REVIEW_REASON_CODES],
    },
    performanceConsequences: {
      improves: ['COST_CONFIDENCE', 'OPENING_VALUATION_CONFIDENCE_WHERE_COST_DEPENDS_ON_TRANSFER'],
      doesNotFix: [
        'MISSING_EXTERNAL_CASH_FLOWS',
        'CORPORATE_ACTION_GAP',
        'MISSING_QUOTE_HISTORY',
        'PARTIAL_VALUATION_COVERAGE',
        'UNKNOWN_OPENING_CAPITAL',
        'OTHER_TRANSFER_COSTS',
      ],
      twrRemainsPartial: true,
      documentaryGapRemains: true,
    },
    immutability: {
      appendOnly: true,
      originalTransferMutated: false,
      createsCashMovement: false,
      changesQuantity: false,
      changesMarketValue: false,
      createsNewTrade: false,
      newTransactionTypeAdded: false,
    },
  };
}

function outcome(
  outcomeValue: TransferCostReconstructionOutcome,
  httpStatus: 200 | 400 | 409 | 422,
  code: string,
  reasons: string[],
  duplicateOf: string | null = null,
): TransferCostReconstructionConfirmationResult {
  return {
    outcome: outcomeValue,
    httpStatus,
    code,
    reasons,
    duplicateOf,
    event: null,
  };
}

/**
 * Pure write-harness. Exercises the future confirmation contract against an
 * in-memory reconstruction list; never touches the owner database.
 *
 * Idempotency convention (same precedent as fiscal canonical inputs):
 * same identity + same fingerprint = idempotent duplicate (200);
 * same identity + different fingerprint = explicit conflict (409).
 */
export function evaluateTransferCostReconstructionConfirmation(
  input: TransferCostReconstructionConfirmationInput,
): TransferCostReconstructionConfirmationResult {
  const { request, record, policy } = input;

  if (request.policyVersion !== OWNER_DECLARATION_COST_POLICY_VERSION) {
    return outcome(
      'POLICY_VERSION_MISMATCH',
      409,
      'TRANSFER_RECONSTRUCTION.POLICY_VERSION_MISMATCH',
      [`Unsupported policy version '${request.policyVersion}'.`],
    );
  }
  if (request.portfolioId !== record.portfolioId || request.gapId !== record.gapId) {
    return outcome(
      'NOT_ELIGIBLE',
      422,
      'TRANSFER_RECONSTRUCTION.SCOPE_MISMATCH',
      ['Request scope does not match the transfer evidence record.'],
    );
  }
  if (!request.acknowledgement || request.acknowledgementKey !== OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY) {
    return outcome(
      'ACKNOWLEDGEMENT_REQUIRED',
      400,
      'TRANSFER_RECONSTRUCTION.ACKNOWLEDGEMENT_REQUIRED',
      ['Explicit owner acknowledgement is required.'],
    );
  }
  if (request.expectedLedgerFingerprint !== input.currentLedgerFingerprint) {
    return outcome(
      'STALE_PREVIEW',
      409,
      'TRANSFER_RECONSTRUCTION.STALE_PREVIEW',
      ['Ledger, quote or gap state changed since the preview.'],
    );
  }

  const currentEvidenceFingerprint = computeReconstructionEvidenceFingerprint({
    verifiedEvidence: input.verifiedEvidence,
    documentaryStatus: policy.documentaryStatus,
    evidenceStrength: policy.evidenceStrength,
    policyVersion: policy.policyVersion,
  });
  if (request.expectedEvidenceFingerprint !== currentEvidenceFingerprint) {
    return outcome(
      'EVIDENCE_CHANGED',
      409,
      'TRANSFER_RECONSTRUCTION.EVIDENCE_CHANGED',
      ['Evidence values or records changed since the preview.'],
    );
  }

  const transferQuantity = Quantity.from(record.quantity);
  const covered = sumQuantity(
    input.verifiedEvidence
      .filter((row) => row.status === 'VERIFIED')
      .map((row) => row.quantityCovered),
  );
  if (covered.compare(transferQuantity) > 0) {
    return outcome(
      'QUANTITY_EXCEEDS_TRANSFER',
      422,
      'TRANSFER_RECONSTRUCTION.QUANTITY_EXCEEDS_TRANSFER',
      ['Covered quantity exceeds the transferred quantity.'],
    );
  }
  if (covered.compare(transferQuantity) !== 0) {
    return outcome(
      'COVERAGE_INCOMPLETE',
      422,
      'TRANSFER_RECONSTRUCTION.COVERAGE_INCOMPLETE',
      ['Declared evidence must cover exactly 100% of the transferred quantity.'],
    );
  }
  if (record.quantityProvenance.fullyTransferOriginated) {
    const sold = Quantity.from(input.impact.soldAfterTransferQuantity);
    const current = Quantity.from(input.impact.currentQuantity);
    if (sold.add(current).compare(transferQuantity) !== 0) {
      return outcome(
        'CUSTODY_QUANTITY_INCONSISTENT',
        422,
        'TRANSFER_RECONSTRUCTION.CUSTODY_QUANTITY_INCONSISTENT',
        ['Sold quantity plus current quantity must equal the transferred quantity.'],
      );
    }
  }
  if (policy.persistenceEligibility !== 'ELIGIBLE_CONDITIONAL') {
    return outcome(
      'NOT_ELIGIBLE',
      422,
      'TRANSFER_RECONSTRUCTION.NOT_ELIGIBLE',
      policy.blockers.length > 0 ? policy.blockers : ['Policy conditions are not satisfied.'],
    );
  }

  const existing = input.existingReconstructions.filter(
    (item) => item.sourceTransferTransactionId === record.transactionId,
  );
  if (existing.length > 0) {
    const active = existing.find((item) => item.status === 'ACTIVE') ?? null;
    if (active) {
      const identical =
        active.appliedCost === input.impact.declaredHistoricalCost &&
        active.evidenceFingerprint === currentEvidenceFingerprint &&
        active.policyVersion === policy.policyVersion &&
        active.appliedAcquisitionDate ===
          [...new Set(input.verifiedEvidence.map((row) => row.acquisitionDate))].sort()[0];
      if (identical) {
        return outcome(
          'EXACT_DUPLICATE',
          200,
          'TRANSFER_RECONSTRUCTION.EXACT_DUPLICATE',
          ['Identical reconstruction already exists.'],
          active.eventId,
        );
      }
      return outcome(
        'CONFLICTING_RECONSTRUCTION',
        409,
        'TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION',
        ['A different reconstruction already exists for this transfer.'],
        active.eventId,
      );
    }
  }

  const event = planHistoricalAcquisitionReconstructionEvent({
    record,
    verifiedEvidence: input.verifiedEvidence,
    policy,
    impact: input.impact,
    principalId: input.principalId,
    confirmedAt: input.confirmedAt,
    evidenceFingerprint: currentEvidenceFingerprint,
  });

  return {
    outcome: 'ELIGIBLE',
    httpStatus: 200,
    code: 'TRANSFER_RECONSTRUCTION.ELIGIBLE',
    reasons: ['All conditional policy requirements satisfied.'],
    duplicateOf: null,
    event,
  };
}


