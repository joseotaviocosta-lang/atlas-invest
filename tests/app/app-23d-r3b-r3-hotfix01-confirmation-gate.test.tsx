import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { mapTransferCostPreview } from '@atlas/ui';
import type { RawTransferCostPreview, TransferCostPreviewUiState } from '@atlas/ui';

const { postMock, getMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  getMock: vi.fn(),
}));

vi.mock('../../apps/atlas-app/src/lib/api', () => ({
  apiClient: {
    post: postMock,
    get: getMock,
  },
  sessionManager: {},
  tokenStorage: {},
  isAndroidUserAgent: () => false,
  resolveTokenStorage: () => ({}),
}));

import { TransferCostPreviewView } from '../../apps/atlas-app/src/features/portfolio/components/TransferCostPreviewView';
import { portfolioApi } from '../../apps/atlas-app/src/features/portfolio/api';
import {
  buildTransferCostModalSnapshot,
  deriveTransferCostConfirmationGate,
  initialTransferCostConfirmationFlowState,
  transferCostConfirmationFlowReducer,
} from '../../apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-gate';
import type {
  TransferCostConfirmationFlowAction,
  TransferCostConfirmationFlowState,
} from '../../apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-gate';
import { toTransferCostConfirmationErrorMessage } from '../../apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-error';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

const ACK_MESSAGE = 'É necessário confirmar a declaração antes de continuar.';
const STALE_MESSAGE = 'A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.';

function previewOf(raw: RawTransferCostPreview = costPreviewRawFixture()) {
  const preview = mapTransferCostPreview(raw);
  if (!preview) throw new Error('fixture must map');
  return preview;
}

function gate(
  overrides: Partial<{
    raw: RawTransferCostPreview;
    state: TransferCostPreviewUiState;
    acknowledged: boolean;
    isSubmitting: boolean;
    isLoading: boolean;
  }> = {},
) {
  return deriveTransferCostConfirmationGate({
    preview: previewOf(overrides.raw),
    state: overrides.state ?? 'READY',
    acknowledged: overrides.acknowledged ?? false,
    isSubmitting: overrides.isSubmitting ?? false,
    isLoading: overrides.isLoading ?? false,
  });
}

function reduce(
  actions: TransferCostConfirmationFlowAction[],
  initial: TransferCostConfirmationFlowState = initialTransferCostConfirmationFlowState,
): TransferCostConfirmationFlowState {
  return actions.reduce(transferCostConfirmationFlowReducer, initial);
}

function renderView(
  options: {
    raw?: RawTransferCostPreview;
    state?: TransferCostPreviewUiState;
    isLoading?: boolean;
    isConfirming?: boolean;
    confirmError?: string | null;
    onConfirm?: () => void;
  } = {},
): string {
  return renderToString(
    <TransferCostPreviewView
      preview={previewOf(options.raw ?? costPreviewRawFixture())}
      state={options.state ?? 'READY'}
      isLoading={options.isLoading ?? false}
      isConfirming={options.isConfirming ?? false}
      confirmError={options.confirmError ?? null}
      onGenerate={() => undefined}
      onConfirm={options.onConfirm ?? (() => undefined)}
    />,
  );
}

describe('APP-23D-R3B-R3-HOTFIX-01 — canonical confirmation gate', () => {
  it('blocks confirmation while the preview is loading / not generated', () => {
    const result = gate({ state: 'NOT_GENERATED', isLoading: true });
    expect(result.canConfirm).toBe(false);
    expect(result.notLoading).toBe(false);
    expect(result.unmetReasons[0]).toContain('Gere uma prévia atualizada');
  });

  it('blocks confirmation on a READY preview without acknowledgement', () => {
    const result = gate({ acknowledged: false });
    expect(result.previewReady).toBe(true);
    expect(result.persistenceEligible).toBe(true);
    expect(result.canConfirm).toBe(false);
    expect(result.unmetReasons).toContain(ACK_MESSAGE);
  });

  it('blocks confirmation when the ledger fingerprint is missing', () => {
    const raw = costPreviewRawFixture();
    const preview = mapTransferCostPreview(raw)!;
    const result = deriveTransferCostConfirmationGate({
      preview: { ...preview, ledgerFingerprint: '' },
      state: 'READY',
      acknowledged: true,
      isSubmitting: false,
      isLoading: false,
    });
    expect(result.ledgerFingerprintPresent).toBe(false);
    expect(result.canConfirm).toBe(false);
    expect(result.unmetReasons[0]).toContain('Identificadores da prévia');
  });

  it('blocks confirmation when the evidence fingerprint is missing', () => {
    const preview = previewOf();
    const result = deriveTransferCostConfirmationGate({
      preview: { ...preview, evidenceFingerprint: '' },
      state: 'READY',
      acknowledged: true,
      isSubmitting: false,
      isLoading: false,
    });
    expect(result.evidenceFingerprintPresent).toBe(false);
    expect(result.canConfirm).toBe(false);
  });

  it('enables confirmation only when READY + fingerprints + acknowledgement', () => {
    const result = gate({ acknowledged: true });
    expect(result.ledgerFingerprintPresent).toBe(true);
    expect(result.evidenceFingerprintPresent).toBe(true);
    expect(result.canConfirm).toBe(true);
    expect(result.unmetReasons).toEqual([]);
  });

  it('never enables confirmation while submitting', () => {
    const result = gate({ acknowledged: true, isSubmitting: true });
    expect(result.canConfirm).toBe(false);
    expect(result.notSubmitting).toBe(false);
  });

  it('blocks a stale preview even with acknowledgement and fingerprints', () => {
    const result = gate({ acknowledged: true, state: 'STALE' });
    expect(result.previewReady).toBe(false);
    expect(result.canConfirm).toBe(false);
    expect(result.unmetReasons[0]).toBe(STALE_MESSAGE);
  });

  it('blocks confirmation when the policy is not eligible and explains why', () => {
    const raw = costPreviewRawFixture();
    raw.persistenceAllowed = false;
    const result = gate({ raw, acknowledged: true });
    expect(result.persistenceEligible).toBe(false);
    expect(result.canConfirm).toBe(false);
    expect(result.unmetReasons.join(' ')).toContain('política');
  });
});

describe('APP-23D-R3B-R3-HOTFIX-01 — confirmation flow reducer', () => {
  const snapshot = buildTransferCostModalSnapshot(previewOf());

  it('opens the second step only when the gate allows it', () => {
    const blocked = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: false, snapshot },
    ]);
    expect(blocked.modalOpen).toBe(false);

    const allowed = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: true, snapshot },
    ]);
    expect(allowed.modalOpen).toBe(true);
    expect(allowed.modalSnapshot?.ticker).toBe('ITSA4');
  });

  it('keeps the acknowledgement when the modal is cancelled and sends nothing', () => {
    const state = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: true, snapshot },
      { type: 'MODAL_CANCELLED' },
    ]);
    expect(state.modalOpen).toBe(false);
    expect(state.modalSnapshot).toBeNull();
    expect(state.acknowledged).toBe(true);
    expect(state.submitInFlight).toBe(false);
  });

  it('produces exactly one submit transition for a double click', () => {
    const started = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: true, snapshot },
      { type: 'SUBMIT_STARTED', canConfirm: true },
    ]);
    expect(started.submitInFlight).toBe(true);
    expect(started.modalOpen).toBe(false);

    const secondClick = transferCostConfirmationFlowReducer(started, {
      type: 'SUBMIT_STARTED',
      canConfirm: true,
    });
    expect(secondClick).toBe(started);
    expect(secondClick.submitInFlight).toBe(true);
  });

  it('refuses to start a submit without an open second step', () => {
    const state = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'SUBMIT_STARTED', canConfirm: true },
    ]);
    expect(state.submitInFlight).toBe(false);
  });

  it('releases the in-flight guard on failure so a retry is possible', () => {
    const failed = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: true, snapshot },
      { type: 'SUBMIT_STARTED', canConfirm: true },
      { type: 'SUBMIT_FAILED', message: 'A prévia ficou desatualizada.' },
    ]);
    expect(failed.submitInFlight).toBe(false);
    expect(failed.modalOpen).toBe(false);
    expect(failed.error).toBe('A prévia ficou desatualizada.');
  });

  it('resets the acknowledgement when a new preview arrives', () => {
    const state = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'PREVIEW_RECEIVED' },
    ]);
    expect(state.acknowledged).toBe(false);
    expect(state.modalOpen).toBe(false);
  });

  it('resets everything when the asset/gap target changes', () => {
    const state = reduce([
      { type: 'ACKNOWLEDGEMENT_CHANGED', checked: true },
      { type: 'MODAL_OPENED', canConfirm: true, snapshot },
      { type: 'TARGET_CHANGED' },
    ]);
    expect(state).toEqual({
      acknowledged: false,
      modalOpen: false,
      submitInFlight: false,
      error: null,
      modalSnapshot: null,
    });
  });
});

describe('APP-23D-R3B-R3-HOTFIX-01 — modal snapshot', () => {
  it('captures the values shown at open time', () => {
    const preview = previewOf();
    const snapshot = buildTransferCostModalSnapshot(preview)!;
    expect(snapshot.ticker).toBe('ITSA4');
    expect(snapshot.declaredCost).toBe(preview.cost.declaredHistoricalCost);
    expect(snapshot.acquisitionDate).toBe(preview.evidence.acquisitionDates);
    expect(snapshot.policyVersion).toBe('OWNER_DECLARATION_COST_POLICY_V1');
    expect(snapshot.ledgerFingerprint).toBe(preview.ledgerFingerprint);
    expect(snapshot.evidenceFingerprint).toBe(preview.evidenceFingerprint);
    expect(snapshot.documentaryStatusLabel).toContain('ausente');
  });

  it('does not follow later preview mutations', () => {
    const preview = previewOf();
    const snapshot = buildTransferCostModalSnapshot(preview)!;
    preview.ledgerFingerprint = 'changed-after-open';
    expect(snapshot.ledgerFingerprint).not.toBe('changed-after-open');
  });
});

describe('APP-23D-R3B-R3-HOTFIX-01 — confirmation error surfacing', () => {
  it.each([
    [
      { statusCode: 400, code: 'TRANSFER_RECONSTRUCTION.ACKNOWLEDGEMENT_REQUIRED' },
      'É necessário confirmar a declaração antes de continuar.',
    ],
    [
      { statusCode: 409, code: 'TRANSFER_RECONSTRUCTION.STALE_PREVIEW' },
      'A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.',
    ],
    [
      { statusCode: 409, code: 'TRANSFER_RECONSTRUCTION.EVIDENCE_CHANGED' },
      'Os valores da evidência mudaram desde a prévia. Gere uma nova prévia antes de confirmar.',
    ],
    [
      { statusCode: 409, code: 'TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION' },
      'Já existe uma reconstrução diferente para esta transferência. Nenhuma alteração foi aplicada.',
    ],
    [
      { statusCode: 404, code: 'TRANSFER_RECONSTRUCTION.GAP_NOT_FOUND' },
      'A pendência desta transferência não está mais disponível. Atualize a página.',
    ],
  ])('maps %o to canonical copy', (error, expected) => {
    expect(toTransferCostConfirmationErrorMessage(error)).toBe(expected);
  });

  it('does not present an expired session as a cost error', () => {
    expect(toTransferCostConfirmationErrorMessage({ statusCode: 401 })).toBe(
      'Sessão expirada. Entre novamente para confirmar.',
    );
  });

  it('maps server failures without implying the write happened', () => {
    expect(toTransferCostConfirmationErrorMessage({ statusCode: 500 })).toContain(
      'Nenhuma alteração foi aplicada.',
    );
  });

  it('falls back to a safe message for unknown errors', () => {
    expect(toTransferCostConfirmationErrorMessage(new Error('boom'))).toBe(
      'Não foi possível confirmar o custo declarado. Nenhuma alteração foi aplicada.',
    );
  });
});

describe('APP-23D-R3B-R3-HOTFIX-01 — rendered gate', () => {
  it('renders the disabled gate with a visible reason before acknowledgement', () => {
    const html = renderView();
    expect(html).toContain('data-gate-can-confirm="no"');
    expect(html).toContain('data-gate-acknowledgement="unchecked"');
    expect(html).toContain('data-gate-ledger-fingerprint="present"');
    expect(html).toContain('data-gate-evidence-fingerprint="present"');
    expect(html).toContain('data-testid="transfer-cost-confirm-gate-reason"');
    expect(html).toContain(ACK_MESSAGE);
    expect(html).not.toContain('data-testid="transfer-cost-confirm-modal"');
  });

  it('reports a stale preview as not ready', () => {
    const html = renderView({ state: 'STALE' });
    expect(html).toContain('data-gate-preview-ready="no"');
    expect(html).toContain('data-gate-can-confirm="no"');
    expect(html).toContain(STALE_MESSAGE);
  });

  it('reports a missing fingerprint explicitly', () => {
    const raw = costPreviewRawFixture();
    raw.expectedLedgerFingerprint = '';
    const html = renderView({ raw });
    expect(html).toContain('data-gate-ledger-fingerprint="missing"');
    expect(html).toContain('Identificadores da prévia ausentes');
  });

  it('does not render a confirm action for an already applied asset', () => {
    const raw = costPreviewRawFixture();
    raw.persistenceAllowed = false;
    raw.reconstruction = {
      exists: true,
      eventId: 'tcr_existing',
      appliedCost: '9700.3632',
      appliedUnitCost: '8.08',
      appliedAcquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      recordedAt: '2026-11-25T23:00:00.000Z',
      status: 'ACTIVE',
    };
    const html = renderView({ raw });
    expect(html).not.toContain('data-testid="transfer-cost-confirmation"');
    expect(html).toContain('data-testid="transfer-cost-reconstruction-receipt"');
  });

  it('surfaces a confirmation error visibly', () => {
    const html = renderView({ confirmError: STALE_MESSAGE });
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-testid="transfer-cost-confirm-error"');
    expect(html).toContain(STALE_MESSAGE);
  });
});

describe('APP-23D-R3B-R3-HOTFIX-01 — authenticated client', () => {
  beforeEach(() => {
    postMock.mockReset();
    postMock.mockResolvedValue({ data: { duplicate: false } });
  });

  it('sends the confirmation through the shared authenticated apiClient', async () => {
    await portfolioApi.confirmTransferCost('portfolio-1', 'evg_gap', {
      expectedLedgerFingerprint: 'a'.repeat(64),
      expectedEvidenceFingerprint: 'b'.repeat(64),
      acknowledgement: true,
      acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
    });

    expect(postMock).toHaveBeenCalledTimes(1);
    const [url, body] = postMock.mock.calls[0];
    expect(url).toBe(
      '/api/v1/portfolios/portfolio-1/performance/transfer-evidence/evg_gap/confirm',
    );
    expect(body).toEqual({
      expectedLedgerFingerprint: 'a'.repeat(64),
      expectedEvidenceFingerprint: 'b'.repeat(64),
      acknowledgement: true,
      acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
    });
  });
});
