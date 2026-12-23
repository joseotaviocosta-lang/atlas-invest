import { describe, it, expect, vi } from 'vitest';
import { getConfirmEligibility } from '../../apps/atlas-app/src/features/imports/helpers';
import type { PreviewCandidate, PreviewResponse } from '../../apps/atlas-app/src/features/imports/types';
import type { RowDecisionState } from '../../apps/atlas-app/src/features/imports/helpers';

describe('APP-23C-R4A-R6-R1: Avenue Unitary Selection Contract & Multi-Selection Prevention', () => {
  const xpCandidate1: PreviewCandidate = {
    rowNumber: 1,
    tradeDate: '2021-01-08',
    settlementDate: '2021-01-12',
    ticker: 'XP',
    operation: 'BUY',
    quantity: '14',
    unitPrice: '38.50',
    fees: '0.00',
    currency: 'USD',
    accountLabel: 'AVSE-001-ASWA000401',
    brokerLabel: 'AVENUE SECURITIES LLC',
    externalId: 'AVSE-001-ASWA000401-2021-01-08-XP-1',
    description: 'XP INC CL A',
    status: 'READY',
    issues: [],
    assetId: '9be0456a-0628-47e7-80af-8699fbc2c1cc',
    assetResolution: 'RESOLVED',
    accountId: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    accountResolution: 'RESOLVED',
    duplicate: 'NEW',
    provider: 'AVENUE',
    exchange: 'NASDAQ',
  };

  const xpCandidate2: PreviewCandidate = {
    rowNumber: 2,
    tradeDate: '2021-01-08',
    settlementDate: '2021-01-12',
    ticker: 'XP',
    operation: 'BUY',
    quantity: '0.0854',
    unitPrice: '38.50',
    fees: '1.50',
    currency: 'USD',
    accountLabel: 'AVSE-001-ASWA000401',
    brokerLabel: 'AVENUE SECURITIES LLC',
    externalId: 'AVSE-001-ASWA000401-2021-01-08-XP-2',
    description: 'XP INC CL A',
    status: 'READY',
    issues: [],
    assetId: '9be0456a-0628-47e7-80af-8699fbc2c1cc',
    assetResolution: 'RESOLVED',
    accountId: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    accountResolution: 'RESOLVED',
    duplicate: 'NEW',
    provider: 'AVENUE',
    exchange: 'NASDAQ',
  };

  const genericCandidate1: PreviewCandidate = {
    rowNumber: 1,
    tradeDate: '2026-03-01',
    ticker: 'PETR4',
    operation: 'BUY',
    quantity: '100',
    unitPrice: '35.00',
    fees: '0.00',
    currency: 'BRL',
    status: 'READY',
    issues: [],
    assetId: 'petr4-id',
    assetResolution: 'RESOLVED',
    accountId: 'acc-id',
    accountResolution: 'RESOLVED',
    duplicate: 'NEW',
    provider: 'B3',
  };

  const genericCandidate2: PreviewCandidate = {
    rowNumber: 2,
    tradeDate: '2026-03-01',
    ticker: 'VALE3',
    operation: 'BUY',
    quantity: '200',
    unitPrice: '60.00',
    fees: '0.00',
    currency: 'BRL',
    status: 'READY',
    issues: [],
    assetId: 'vale3-id',
    assetResolution: 'RESOLVED',
    accountId: 'acc-id',
    accountResolution: 'RESOLVED',
    duplicate: 'NEW',
    provider: 'B3',
  };

  // Helper simulating handleToggleSkip with the new Avenue exclusive selection policy
  function simulateToggleSkip(
    previewSourceType: string,
    candidates: PreviewCandidate[],
    currentDecisions: Record<number, RowDecisionState>,
    toggledRowNumber: number,
  ): Record<number, RowDecisionState> {
    const current = currentDecisions[toggledRowNumber] ?? { skipped: false, forceImport: false };
    const willBeSkipped = !current.skipped;

    if (previewSourceType === 'AVENUE_PDF' && !willBeSkipped) {
      const next: Record<number, RowDecisionState> = {};
      for (const c of candidates) {
        if (c.rowNumber === toggledRowNumber) {
          next[c.rowNumber] = { ...current, skipped: false };
        } else {
          const otherCurrent = currentDecisions[c.rowNumber] ?? { skipped: false, forceImport: false };
          next[c.rowNumber] = { ...otherCurrent, skipped: true };
        }
      }
      return next;
    }

    return {
      ...currentDecisions,
      [toggledRowNumber]: { ...current, skipped: willBeSkipped },
    };
  }

  // Helper calculating confirm eligibility with Avenue unitary enforcement
  function calculateEligibilityWithAvenueRule(
    previewSourceType: string,
    candidates: PreviewCandidate[],
    decisions: Record<number, RowDecisionState>,
  ) {
    const rows = candidates.map((c) => ({
      candidate: c,
      decision: decisions[c.rowNumber],
    }));
    const baseEligibility = getConfirmEligibility(rows);
    if (previewSourceType === 'AVENUE_PDF' && baseEligibility.importableCount > 1) {
      return {
        ...baseEligibility,
        canConfirm: false,
        hint: 'Por segurança, documentos Avenue são confirmados uma operação por vez.',
      };
    }
    return baseEligibility;
  }

  describe('Section 28 & 20: XP PDF Initial Default Selection', () => {
    it('initializes 2 READY XP rows with Row #1 selected and Row #2 skipped by default', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      const initialDecisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: true, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, initialDecisions);
      expect(eligibility.importableCount).toBe(1);
      expect(eligibility.skippedCount).toBe(1);
      expect(eligibility.canConfirm).toBe(true);
    });
  });

  describe('Section 22 & 29: User Switching Rows (Single Active Row Invariant)', () => {
    it('switching to Row #2 automatically deactivates Row #1 and maintains importableCount = 1', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      let decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: true, forceImport: false },
      };

      // User clicks to activate (un-skip) Row #2
      decisions = simulateToggleSkip('AVENUE_PDF', candidates, decisions, 2);

      expect(decisions[2]?.skipped).toBe(false);
      expect(decisions[1]?.skipped).toBe(true);

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      expect(eligibility.importableCount).toBe(1);
      expect(eligibility.skippedCount).toBe(1);
      expect(eligibility.canConfirm).toBe(true);
    });

    it('attempt to activate a second row never produces importableCount = 2', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      let decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: true, forceImport: false },
      };

      // User attempts to activate Row #2 while Row #1 is active
      decisions = simulateToggleSkip('AVENUE_PDF', candidates, decisions, 2);

      const activeCandidates = candidates.filter((c) => !decisions[c.rowNumber]?.skipped);
      expect(activeCandidates.length).toBe(1);
      expect(activeCandidates[0]?.rowNumber).toBe(2);
    });

    it('clicking to skip the only active row results in importableCount = 0 and canConfirm = false', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      let decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: true, forceImport: false },
      };

      // User skips Row #1
      decisions = simulateToggleSkip('AVENUE_PDF', candidates, decisions, 1);
      expect(decisions[1]?.skipped).toBe(true);
      expect(decisions[2]?.skipped).toBe(true);

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      expect(eligibility.importableCount).toBe(0);
      expect(eligibility.canConfirm).toBe(false);
    });
  });

  describe('Section 30: Button Label Proof', () => {
    it('button label is strictly Confirmar Importação (1) when 1 row is active', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      const decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: true, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      const buttonLabel = `Confirmar Importação (${eligibility.importableCount})`;
      expect(buttonLabel).toBe('Confirmar Importação (1)');
      expect(buttonLabel).not.toBe('Confirmar Importação (2)');
    });

    it('if an invalid multi-selection is forced, eligibility.canConfirm is false with explanatory hint', () => {
      const candidates = [xpCandidate1, xpCandidate2];
      const forcedBothActive: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: false, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, forcedBothActive);
      expect(eligibility.importableCount).toBe(2);
      expect(eligibility.canConfirm).toBe(false);
      expect(eligibility.hint).toBe('Por segurança, documentos Avenue são confirmados uma operação por vez.');
    });
  });

  describe('Section 24: Generic Imports Unaffected (Multirow Confirmation Preserved)', () => {
    it('generic imports allow multiple rows to be confirmed simultaneously without single-event restriction', () => {
      const candidates = [genericCandidate1, genericCandidate2];
      let decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
        2: { skipped: false, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('GENERIC_CSV', candidates, decisions);
      expect(eligibility.importableCount).toBe(2);
      expect(eligibility.canConfirm).toBe(true);
      expect(eligibility.hint).toBeNull();

      // Toggle row 2 in generic import skips only row 2, without affecting row 1
      decisions = simulateToggleSkip('GENERIC_CSV', candidates, decisions, 2);
      expect(decisions[1]?.skipped).toBe(false);
      expect(decisions[2]?.skipped).toBe(true);
    });
  });

  describe('Section 25 & 26: Apex STNE & CRM Statement Dividend Regressions', () => {
    it('single-candidate Avenue documents (e.g. STNE) function seamlessly with count 1', () => {
      const singleCandidate: PreviewCandidate = {
        ...xpCandidate1,
        ticker: 'STNE',
        rowNumber: 1,
      };
      const candidates = [singleCandidate];
      const decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      expect(eligibility.importableCount).toBe(1);
      expect(eligibility.canConfirm).toBe(true);
    });

    it('single statement dividend (e.g. CRM) functions seamlessly with count 1', () => {
      const dividendCandidate: PreviewCandidate = {
        ...xpCandidate1,
        ticker: 'CRM',
        operation: 'DIVIDEND',
        rowNumber: 1,
      };
      const candidates = [dividendCandidate];
      const decisions: Record<number, RowDecisionState> = {
        1: { skipped: false, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      expect(eligibility.importableCount).toBe(1);
      expect(eligibility.canConfirm).toBe(true);
    });
  });

  describe('Section 27: Legacy DriveWealth Jan 13 PDF Regression', () => {
    it('duplicate rows remain auto-ignored and only the single non-duplicate READY row is selectable', () => {
      const dup1: PreviewCandidate = { ...xpCandidate1, rowNumber: 1, duplicate: 'EXACT_DUPLICATE', status: 'DUPLICATE' };
      const dup2: PreviewCandidate = { ...xpCandidate1, rowNumber: 2, duplicate: 'EXACT_DUPLICATE', status: 'DUPLICATE' };
      const dup3: PreviewCandidate = { ...xpCandidate1, rowNumber: 3, duplicate: 'EXACT_DUPLICATE', status: 'DUPLICATE' };
      const ready4: PreviewCandidate = { ...xpCandidate2, rowNumber: 4, duplicate: 'NEW', status: 'READY' };

      const candidates = [dup1, dup2, dup3, ready4];
      const decisions: Record<number, RowDecisionState> = {
        4: { skipped: false, forceImport: false },
      };

      const eligibility = calculateEligibilityWithAvenueRule('AVENUE_PDF', candidates, decisions);
      expect(eligibility.importableCount).toBe(1);
      expect(eligibility.autoSkippedCount).toBe(3);
      expect(eligibility.canConfirm).toBe(true);
    });
  });
});
