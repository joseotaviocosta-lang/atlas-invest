import type { TransferCostPreviewUiState, TransferCostPreviewVM } from '@atlas/ui';

/**
 * APP-23D-R3B-R3-HOTFIX-01 — canonical confirmation gate for the owner-declared
 * transfer cost flow.
 *
 * Why this module exists
 * ----------------------
 * Before this hotfix the eligibility rule was re-derived in three places (the
 * primary button, the second-step modal button and the submit handler), while
 * the acknowledgement and the modal were component-local state with no reset
 * when a new preview was generated or the asset/gap changed. That is the
 * "split-brain" state this phase forbids: two independent conditions can
 * disagree about whether a write is allowed.
 *
 * Everything below is pure and dependency-free (no React, no I/O), so the gate
 * is unit-testable without a DOM and the component can only *consume* one
 * source of truth.
 */

export const TRANSFER_COST_ACKNOWLEDGEMENT_REQUIRED_MESSAGE =
  'É necessário confirmar a declaração antes de continuar.';

export const TRANSFER_COST_STALE_PREVIEW_MESSAGE =
  'A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.';

export const TRANSFER_COST_MISSING_PREVIEW_MESSAGE =
  'Gere uma prévia atualizada antes de confirmar.';

export const TRANSFER_COST_MISSING_FINGERPRINT_MESSAGE =
  'Identificadores da prévia ausentes. Gere a prévia novamente.';

export const TRANSFER_COST_NOT_ELIGIBLE_FALLBACK_MESSAGE =
  'A prévia precisa estar atualizada e atender a todos os requisitos da política.';

export interface TransferCostConfirmationGateInput {
  preview: TransferCostPreviewVM | null;
  state: TransferCostPreviewUiState;
  acknowledged: boolean;
  isSubmitting: boolean;
  isLoading: boolean;
}

export interface TransferCostConfirmationGate {
  previewReady: boolean;
  persistenceEligible: boolean;
  ledgerFingerprintPresent: boolean;
  evidenceFingerprintPresent: boolean;
  acknowledgementChecked: boolean;
  notSubmitting: boolean;
  notLoading: boolean;
  canConfirm: boolean;
  /** Ordered, user-facing reasons why confirmation is still blocked. */
  unmetReasons: string[];
}

/** Single canonical predicate. Nothing else may decide eligibility. */
export function deriveTransferCostConfirmationGate(
  input: TransferCostConfirmationGateInput,
): TransferCostConfirmationGate {
  const { preview, state, acknowledged, isSubmitting, isLoading } = input;

  const previewReady = state === 'READY' && preview !== null;
  const persistenceEligible = preview?.confirmation.enabled === true;
  const ledgerFingerprintPresent = Boolean(preview?.ledgerFingerprint);
  const evidenceFingerprintPresent = Boolean(preview?.evidenceFingerprint);
  const acknowledgementChecked = acknowledged === true;
  const notSubmitting = isSubmitting !== true;
  const notLoading = isLoading !== true;

  const canConfirm =
    previewReady &&
    persistenceEligible &&
    ledgerFingerprintPresent &&
    evidenceFingerprintPresent &&
    acknowledgementChecked &&
    notSubmitting &&
    notLoading;

  const unmetReasons: string[] = [];
  if (!previewReady) {
    unmetReasons.push(
      state === 'STALE' ? TRANSFER_COST_STALE_PREVIEW_MESSAGE : TRANSFER_COST_MISSING_PREVIEW_MESSAGE,
    );
  }
  if (!persistenceEligible) {
    unmetReasons.push(
      preview?.confirmation.disabledReason ?? TRANSFER_COST_NOT_ELIGIBLE_FALLBACK_MESSAGE,
    );
  }
  if (previewReady && (!ledgerFingerprintPresent || !evidenceFingerprintPresent)) {
    unmetReasons.push(TRANSFER_COST_MISSING_FINGERPRINT_MESSAGE);
  }
  if (!acknowledgementChecked) {
    unmetReasons.push(TRANSFER_COST_ACKNOWLEDGEMENT_REQUIRED_MESSAGE);
  }

  return {
    previewReady,
    persistenceEligible,
    ledgerFingerprintPresent,
    evidenceFingerprintPresent,
    acknowledgementChecked,
    notSubmitting,
    notLoading,
    canConfirm,
    unmetReasons,
  };
}

/**
 * Coherent snapshot of what the human is confirming. Captured when the second
 * step opens so a later preview refresh can never swap the payload underneath
 * the modal (it fails closed with STALE_PREVIEW instead).
 */
export interface TransferCostModalSnapshot {
  ticker: string;
  declaredCost: string;
  acquisitionDate: string;
  policyVersion: string;
  acknowledgementKey: string;
  evidenceStrengthLabel: string;
  documentaryStatusLabel: string;
  ledgerFingerprint: string;
  evidenceFingerprint: string;
}

export function buildTransferCostModalSnapshot(
  preview: TransferCostPreviewVM | null,
): TransferCostModalSnapshot | null {
  if (!preview) return null;
  return {
    ticker: preview.ticker,
    declaredCost: preview.cost.declaredHistoricalCost,
    acquisitionDate: preview.evidence.acquisitionDates,
    policyVersion: preview.policyVersion,
    acknowledgementKey: preview.acknowledgementKey,
    evidenceStrengthLabel: preview.strengthLabel,
    documentaryStatusLabel: preview.documentaryStatusLabel,
    ledgerFingerprint: preview.ledgerFingerprint,
    evidenceFingerprint: preview.evidenceFingerprint,
  };
}

export interface TransferCostConfirmationFlowState {
  acknowledged: boolean;
  modalOpen: boolean;
  submitInFlight: boolean;
  error: string | null;
  modalSnapshot: TransferCostModalSnapshot | null;
}

export type TransferCostConfirmationFlowAction =
  | { type: 'PREVIEW_RECEIVED' }
  | { type: 'TARGET_CHANGED' }
  | { type: 'ACKNOWLEDGEMENT_CHANGED'; checked: boolean }
  | { type: 'MODAL_OPENED'; canConfirm: boolean; snapshot: TransferCostModalSnapshot | null }
  | { type: 'MODAL_CANCELLED' }
  | { type: 'SUBMIT_STARTED'; canConfirm: boolean }
  | { type: 'SUBMIT_FAILED'; message?: string }
  | { type: 'SUBMIT_SUCCEEDED' };

export const initialTransferCostConfirmationFlowState: TransferCostConfirmationFlowState = Object.freeze({
  acknowledged: false,
  modalOpen: false,
  submitInFlight: false,
  error: null,
  modalSnapshot: null,
});

const resetState: TransferCostConfirmationFlowState = {
  acknowledged: false,
  modalOpen: false,
  submitInFlight: false,
  error: null,
  modalSnapshot: null,
};

/**
 * Deterministic flow state machine. Every transition that could allow a write
 * is guarded here, so a double click, a stale preview or an asset switch cannot
 * produce a second request.
 */
export function transferCostConfirmationFlowReducer(
  state: TransferCostConfirmationFlowState,
  action: TransferCostConfirmationFlowAction,
): TransferCostConfirmationFlowState {
  switch (action.type) {
    case 'PREVIEW_RECEIVED':
      // A new preview invalidates the previous acknowledgement atomically.
      return { ...resetState };
    case 'TARGET_CHANGED':
      return { ...resetState };
    case 'ACKNOWLEDGEMENT_CHANGED':
      if (state.submitInFlight) return state;
      return { ...state, acknowledged: action.checked === true, error: null };
    case 'MODAL_OPENED':
      if (!action.canConfirm || state.submitInFlight || !action.snapshot) return state;
      return {
        ...state,
        modalOpen: true,
        modalSnapshot: action.snapshot,
        error: null,
      };
    case 'MODAL_CANCELLED':
      if (state.submitInFlight) return state;
      return { ...state, modalOpen: false, modalSnapshot: null };
    case 'SUBMIT_STARTED':
      // In-flight guard: the second call is a no-op, so one click = one request.
      if (!action.canConfirm || state.submitInFlight || !state.modalOpen) return state;
      return {
        ...state,
        modalOpen: false,
        submitInFlight: true,
        error: null,
      };
    case 'SUBMIT_FAILED':
      if (!state.submitInFlight) return state;
      return {
        ...state,
        submitInFlight: false,
        modalOpen: false,
        modalSnapshot: null,
        error: action.message ?? state.error,
      };
    case 'SUBMIT_SUCCEEDED':
      return { ...resetState };
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}
