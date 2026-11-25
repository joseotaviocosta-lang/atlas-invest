import { describe, it, expect } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { Currency } from '@atlas/domain';
import {
  deriveTransferEvidence,
  summarizeTransferEvidence,
  TransferCostEvidenceInput,
  TransferEvidenceInput,
} from '../../apps/api/src/application/performance/performance-transfer-evidence';
import { computePerformanceGapFingerprint } from '../../apps/api/src/application/performance/performance-evidence-gap';
import { GetTransferEvidenceUseCase } from '../../apps/api/src/application/performance/get-transfer-evidence.use-case';

/**
 * APP-23D-R3B — domestic TRANSFER_IN evidence & reconstruction discovery.
 * Pure derivation, no DB/network, no writes.
 */

function evidenceRow(
  overrides: Partial<TransferCostEvidenceInput> = {},
): TransferCostEvidenceInput {
  return {
    id: 'ev-1',
    evidenceType: 'BROKERAGE_NOTE',
    source: 'MANUAL_CONFIRMED',
    quantityCovered: '1200.54',
    unitCost: '8.08',
    totalCost: '9700.3632',
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    evidenceDate: null,
    status: 'VERIFIED',
    sourceReference: 'app xp',
    notes: null,
    version: 2,
    confirmedBy: 'owner',
    confirmedAt: '2026-11-18T13:40:31.972Z',
    supersedesId: 'ev-0',
    ...overrides,
  };
}

function baseInput(overrides: Partial<TransferEvidenceInput> = {}): TransferEvidenceInput {
  return {
    transactionId: 'tx-itsa4',
    portfolioId: 'p1',
    accountId: 'acct-1',
    accountName: 'Custódia Principal',
    institutionId: 'inst-1',
    institutionName: 'B3 / Corretora Principal',
    institutionType: 'BROKER',
    assetId: '45fdffad-c00e-4ee0-a35f-447cac367a9d',
    ticker: 'ITSA4',
    assetName: 'Itaúsa',
    assetType: 'STOCK',
    exchange: 'BVMF',
    currency: 'BRL' as Currency,
    tradeDate: '2025-12-31',
    settlementDate: null,
    quantity: '1200.54',
    source: 'B3',
    provider: 'B3',
    externalId: null,
    notes: 'Importado de relatorio-consolidado-anual-2025.xlsx (linha 15)',
    createdAt: '2026-11-06T17:39:02.394Z',
    currentAccountQuantity: '1000.54',
    currentPortfolioQuantity: '1000.54',
    currentTotalCost: null,
    currentAverageCost: null,
    currentCostBasisStatus: 'INCOMPLETE',
    totalAcquisitionQuantity: '1200.54',
    transferAcquisitionSharePercent: '100',
    appliedTransferStatus: 'UNMATCHED_IN',
    appliedTransferCarriedCost: null,
    appliedTransferCostBasisStatus: 'INCOMPLETE',
    priorBrokerReference: null,
    evidence: [],
    impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
    affectedPresets: ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'],
    ...overrides,
  };
}

describe('APP-23D-R3B: transfer evidence derivation', () => {
  it('discovers all three owner transfers with verified owner-confirmed cost evidence', () => {
    const itsa = deriveTransferEvidence(
      baseInput({
        evidence: [
          evidenceRow({ id: 'it-1', quantityCovered: '1000', totalCost: '8080' }),
          evidenceRow({ id: 'it-2', quantityCovered: '0.54', totalCost: '4.3632' }),
          evidenceRow({ id: 'it-3', quantityCovered: '200', totalCost: '1616' }),
        ],
      }),
    );
    const jhsf = deriveTransferEvidence(
      baseInput({
        transactionId: 'tx-jhsf3',
        assetId: '531dfa89-6af2-4b82-b58a-c40846293e21',
        ticker: 'JHSF3',
        assetName: 'JHSF Participações',
        quantity: '600',
        totalAcquisitionQuantity: '600',
        currentAccountQuantity: '400',
        currentPortfolioQuantity: '400',
        notes: 'Importado de relatorio-consolidado-anual-2025.xlsx (linha 16)',
        evidence: [
          evidenceRow({ id: 'jh-1', quantityCovered: '400', unitCost: '7.48', totalCost: '2992' }),
          evidenceRow({ id: 'jh-2', quantityCovered: '200', unitCost: '7.48', totalCost: '1496' }),
        ],
      }),
    );
    const sapr = deriveTransferEvidence(
      baseInput({
        transactionId: 'tx-sapr4',
        assetId: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
        ticker: 'SAPR4',
        assetName: 'Sanepar',
        quantity: '3300',
        totalAcquisitionQuantity: '3300',
        currentAccountQuantity: '2500',
        currentPortfolioQuantity: '2500',
        notes: 'Importado de relatorio-consolidado-anual-2025.xlsx (linha 27)',
        evidence: [
          evidenceRow({ id: 'sp-1', quantityCovered: '2500', unitCost: '3.47', totalCost: '8675' }),
          evidenceRow({ id: 'sp-2', quantityCovered: '800', unitCost: '3.47', totalCost: '2776' }),
        ],
      }),
    );

    expect(itsa.gapId).toBe('evg_3e4ae2299545c8e8');
    expect(jhsf.gapId).toBe('evg_18dd36c3338af58a');
    expect(sapr.gapId).toBe('evg_9eaacd8823145051');
    expect(new Set([itsa.gapId, jhsf.gapId, sapr.gapId]).size).toBe(3);

    for (const record of [itsa, jhsf, sapr]) {
      expect(record.readiness).toBe('READY_FOR_HUMAN_CONFIRMATION');
      expect(record.evidence.strength).toBe('OWNER_DECLARATION_ONLY');
      expect(record.evidence.coveragePercent).toBe('100');
      expect(record.evidence.acquisitionDates).toEqual(['2018-10-10']);
      expect(record.evidence.totalHistoricalCost).not.toBeNull();
      expect(record.checklist.find((item) => item.key === 'historicalCost')?.status).toBe(
        'PRESENT',
      );
      expect(record.checklist.find((item) => item.key === 'priorBroker')?.status).toBe(
        'MISSING',
      );
      expect(
        record.checklist.find((item) => item.key === 'supportingDocument')?.status,
      ).toBe('MISSING');
      expect(record.previewDesign.writeReady).toBe(false);
    }

    expect(itsa.evidence.totalHistoricalCost).toBe('9700.3632');
    expect(jhsf.evidence.totalHistoricalCost).toBe('4488');
    expect(sapr.evidence.totalHistoricalCost).toBe('11451');
    expect(itsa.evidence.unitCosts).toEqual(['8.08']);
    expect(itsa.taxImpactSummary.status).toBe('POTENTIALLY_MATERIAL');
    expect(itsa.evidenceMissing.map((item) => item.type)).toEqual(
      expect.arrayContaining([
        'PRIMARY_BROKER_DOCUMENT',
        'PRIOR_BROKER_STATEMENT',
        'CUSTODY_TRANSFER_STATEMENT',
        'PRIMARY_COST_DOCUMENT',
      ]),
    );

    const summary = summarizeTransferEvidence([itsa, jhsf, sapr]);
    expect(summary.total).toBe(3);
    expect(summary.readyForHumanConfirmation).toBe(3);
    expect(summary.readyForPreview).toBe(0);
    expect(summary.primaryDocumentMissing).toBe(3);
  });

  it('keeps readiness NOT_READY when no cost evidence exists', () => {
    const record = deriveTransferEvidence(baseInput({ evidence: [] }));
    expect(record.readiness).toBe('NOT_READY');
    expect(record.evidence.strength).toBe('INSUFFICIENT');
    expect(record.evidence.coveredQuantity).toBe('0');
    expect(record.checklist.find((item) => item.key === 'historicalCost')?.status).toBe(
      'MISSING',
    );
    expect(record.checklist.find((item) => item.key === 'originalAcquisitionDate')?.status).toBe(
      'MISSING',
    );
  });

  it('keeps readiness PARTIAL_EVIDENCE when verified evidence covers only part of the quantity', () => {
    const record = deriveTransferEvidence(
      baseInput({
        evidence: [
          evidenceRow({ quantityCovered: '600', totalCost: '4848' }),
        ],
      }),
    );
    expect(record.readiness).toBe('PARTIAL_EVIDENCE');
    expect(record.evidence.coveragePercent).toMatch(/^49\.9775/);
    expect(record.evidenceMissing.map((item) => item.type)).toContain(
      'PRIMARY_BROKER_DOCUMENT',
    );
    expect(record.previewDesign.blockers).toContain('COST_EVIDENCE_INCOMPLETE');
  });

  it('reaches READY_FOR_PREVIEW only with full primary evidence', () => {
    const record = deriveTransferEvidence(
      baseInput({
        evidence: [
          evidenceRow({
            source: 'IMPORTED',
            evidenceType: 'BROKERAGE_NOTE',
            sourceReference: 'sha256:abc123',
            quantityCovered: '1200.54',
            totalCost: '9700.3632',
          }),
        ],
        priorBrokerReference: {
          name: 'XP Investimentos',
          sourceReference: 'sha256:abc123',
        },
      }),
    );
    expect(record.readiness).toBe('READY_FOR_PREVIEW');
    expect(record.evidence.strength).toBe('PRIMARY');
    expect(record.previewDesign.writeReady).toBe(false);
    expect(record.previewDesign.blockers).toEqual(['HUMAN_CONFIRMATION_REQUIRED']);
    expect(record.checklist.find((item) => item.key === 'supportingDocument')?.status).toBe(
      'PRESENT',
    );
    expect(record.checklist.find((item) => item.key === 'priorBroker')?.status).toBe(
      'PRESENT',
    );
  });

  it('never treats market price, current cost or market value as evidence', () => {
    const record = deriveTransferEvidence(
      baseInput({
        evidence: [],
        currentTotalCost: '9700.3632',
        currentAverageCost: '8.08',
      }),
    );
    expect(record.readiness).toBe('NOT_READY');
    expect(record.evidence.strength).toBe('INSUFFICIENT');
    expect(record.evidence.totalHistoricalCost).toBeNull();
    expect(record.evidence.coveredQuantity).toBe('0');
  });

  it('treats owner declaration only as human-confirmation, never as READY_FOR_PREVIEW', () => {
    const record = deriveTransferEvidence(
      baseInput({
        evidence: [evidenceRow({ source: 'MANUAL_CONFIRMED' })],
      }),
    );
    expect(record.evidence.strength).toBe('OWNER_DECLARATION_ONLY');
    expect(record.readiness).toBe('READY_FOR_HUMAN_CONFIRMATION');
    expect(record.readiness).not.toBe('READY_FOR_PREVIEW');
  });

  it('preserves R3A traceability and the opening-history fingerprint', () => {
    const record = deriveTransferEvidence(
      baseInput({
        evidence: [evidenceRow()],
      }),
    );
    const openingGap = computePerformanceGapFingerprint({
      code: 'INCOMPLETE_OPENING_POSITION_HISTORY',
      scope: 'ASSET',
      affectedAssetIds: ['45fdffad-c00e-4ee0-a35f-447cac367a9d'],
      evidenceFromDate: '2025-12-31',
      evidenceToDate: '2025-12-31',
    });
    expect(record.traceIds[0]).toBe(record.gapId);
    expect(record.traceIds).toContain(openingGap);
    expect(record.affectedPresets).toEqual([
      '1M',
      '3M',
      '6M',
      'YTD',
      '1Y',
      'INCEPTION',
    ]);
  });

  it('keeps the three assets distinct and stable across repeated derivations', () => {
    const inputs = [
      baseInput({ evidence: [evidenceRow()] }),
      baseInput({
        transactionId: 'tx-jhsf3',
        assetId: '531dfa89-6af2-4b82-b58a-c40846293e21',
        ticker: 'JHSF3',
        quantity: '600',
        totalAcquisitionQuantity: '600',
        evidence: [evidenceRow({ quantityCovered: '600', totalCost: '4488' })],
      }),
      baseInput({
        transactionId: 'tx-sapr4',
        assetId: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
        ticker: 'SAPR4',
        quantity: '3300',
        totalAcquisitionQuantity: '3300',
        evidence: [evidenceRow({ quantityCovered: '3300', totalCost: '11451' })],
      }),
    ];
    const first = inputs.map(deriveTransferEvidence);
    const second = inputs.map(deriveTransferEvidence);
    expect(first.map((record) => record.gapId)).toEqual(second.map((record) => record.gapId));
    expect(new Set(first.map((record) => record.gapId)).size).toBe(3);
  });
});

describe('APP-23D-R3B: transfer-evidence authorization', () => {
  it('returns 404 semantics for a missing portfolio', async () => {
    const useCase = new GetTransferEvidenceUseCase(
      { findById: async () => null } as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );
    await expect(
      useCase.execute({ portfolioId: 'p', userId: 'u' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 semantics for another user portfolio', async () => {
    const useCase = new GetTransferEvidenceUseCase(
      { findById: async () => ({ id: 'p', userId: 'owner' }) } as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );
    await expect(
      useCase.execute({ portfolioId: 'p', userId: 'other' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
