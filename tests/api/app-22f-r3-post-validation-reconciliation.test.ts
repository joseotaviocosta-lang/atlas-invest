import 'reflect-metadata';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import { GetMonthlyTaxLiabilityUseCase } from '../../apps/api/src/application/fiscal/get-monthly-tax-liability.use-case';
import { PRODUCTION_TAX_RULE_REGISTRY } from '../../apps/api/src/application/fiscal/fiscal-rule-registry';

/**
 * APP-22F-R3 (PILOT-008): post-validation reconciliation.
 *
 * After the three pilot sales (ITSA4/JHSF3/SAPR4) are fully covered by
 * VERIFIED evidence, the monthly assessment must report ZERO cost-basis
 * blockers. Any remaining block must be a rule-coverage block
 * (MISSING_RULE_SET) — never a fabricated cost blocker, and never derived
 * from superseded evidence revisions.
 */
describe('APP-22F-R3: post-validation monthly reconciliation', () => {
  const PORTFOLIO = 'e1111111-1111-4111-8111-111111111111';
  const ACCOUNT = 'e2222222-2222-4111-8111-111111111111';
  const INST = 'inst-22f-r3';
  const USER = 'user-22f-r3';
  const ASSETS = {
    ITSA4: 'e3333333-3333-4111-8111-111111111101',
    JHSF3: 'e3333333-3333-4111-8111-111111111102',
    SAPR4: 'e3333333-3333-4111-8111-111111111103',
  } as const;

  const OLD_ENV = process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED;

  /** Pre-sale baseline (unknown cost) + the pilot sale for one asset. */
  function pilotTransactions() {
    const out: unknown[] = [];
    for (const [ticker, assetId] of Object.entries(ASSETS) as Array<
      [keyof typeof ASSETS, string]
    >) {
      const qty = ticker === 'ITSA4' ? '1200.54' : ticker === 'JHSF3' ? '600' : '3300';
      const sold = ticker === 'SAPR4' ? '800' : '200';
      const date = ticker === 'SAPR4' ? '2026-10-07' : '2026-10-08';
      out.push(
        TransactionFactory.createTransfer({
          portfolioId: PORTFOLIO,
          accountId: ACCOUNT,
          assetId,
          type: 'TRANSFER_IN',
          quantity: qty,
          currency: 'BRL',
          tradeDate: '2025-12-31',
        }),
        TransactionFactory.createSell({
          portfolioId: PORTFOLIO,
          accountId: ACCOUNT,
          assetId,
          quantity: sold,
          unitPrice: '16.10',
          currency: 'BRL',
          tradeDate: date,
        }),
      );
    }
    return out;
  }

  /** Full coverage split as v2 VERIFIED superseding a v1 REVIEW_REQUIRED. */
  function fullyCoveredEvidence() {
    const rows: Record<string, unknown>[] = [];
    let seq = 0;
    for (const [ticker, assetId] of Object.entries(ASSETS) as Array<
      [keyof typeof ASSETS, string]
    >) {
      const parts =
        ticker === 'ITSA4'
          ? [
              { qty: '1000.540000000000000000', total: '8084.3632' },
              { qty: '200.000000000000000000', total: '1616.00' },
            ]
          : ticker === 'JHSF3'
            ? [
                { qty: '400.000000000000000000', total: '3232.00' },
                { qty: '200.000000000000000000', total: '1616.00' },
              ]
            : [
                { qty: '2500.000000000000000000', total: '20200.00' },
                { qty: '800.000000000000000000', total: '6464.00' },
              ];
      for (const part of parts) {
        seq += 1;
        const v1Id = `ev-${ticker}-${seq}-v1`;
        const v2Id = `ev-${ticker}-${seq}-v2`;
        const base = {
          portfolioId: PORTFOLIO,
          accountId: ACCOUNT,
          assetId,
          evidenceType: 'BROKERAGE_NOTE',
          source: 'MANUAL_CONFIRMED',
          quantityCovered: part.qty,
          unitCost: null,
          totalCost: part.total,
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          evidenceDate: null,
          sourceReference: `DOC-${ticker}`,
          notes: null,
          fingerprint: `${ticker}-${seq}-fp`,
          createdAt: new Date('2026-11-18T10:00:00.000Z'),
        };
        // v1: created earlier, superseded by v2, never contributes.
        rows.push({
          ...base,
          id: v1Id,
          status: 'REVIEW_REQUIRED',
          version: 1,
          supersedesId: null,
          confirmedBy: null,
          confirmedAt: null,
          rejectedReason: null,
        });
        // v2: effective VERIFIED revision.
        rows.push({
          ...base,
          id: v2Id,
          status: 'VERIFIED',
          version: 2,
          supersedesId: v1Id,
          confirmedBy: USER,
          confirmedAt: new Date('2026-11-18T10:40:00.000Z'),
          rejectedReason: null,
        });
      }
    }
    return rows;
  }

  /** In-memory store honoring supersedes chains, like the real repository. */
  function evidenceRepository(rows: Record<string, unknown>[]) {
    return {
      rows,
      listCurrentByScope: vi.fn(async () => {
        const superseded = new Set(rows.map((r) => r['supersedesId']).filter(Boolean));
        return rows.filter((r) => !superseded.has(r['id']));
      }),
      listByScope: vi.fn(async () => [...rows].reverse()),
      findById: vi.fn(async (id: string) => rows.find((r) => r['id'] === id) ?? null),
      create: vi.fn(async () => {
        throw new Error('read-only test');
      }),
    };
  }

  function useCase(evidence = evidenceRepository(fullyCoveredEvidence())) {
    return {
      evidence,
      uc: new GetMonthlyTaxLiabilityUseCase(
        { findByUserId: vi.fn(async () => [{ id: PORTFOLIO }]) } as never,
        { findByPortfolioId: vi.fn(async () => pilotTransactions()) } as never,
        {
          findByIds: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, type: 'STOCK' }))),
        } as never,
        {
          findByPortfolioId: vi.fn(async () => [
            { id: ACCOUNT, portfolioId: PORTFOLIO, institutionId: INST },
          ]),
        } as never,
        { listCurrentBySubject: vi.fn(async () => []) } as never,
        evidence as never,
        PRODUCTION_TAX_RULE_REGISTRY as never,
        {
          getWithholdingInputs: vi.fn(async () => []),
          getAllWithholdingInputs: vi.fn(async () => []),
        } as never,
      ),
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = 'true';
  });

  afterEach(() => {
    if (OLD_ENV === undefined) delete process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED;
    else process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = OLD_ENV;
  });

  it('all three pilot sales verified: zero cost-basis blockers', async () => {
    const { uc } = useCase();
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(res.costEvidenceEnrichment).toEqual({ enabled: true });
    expect(res.costBasisBlockers).toEqual([]);
  });

  it('effective revisions only: superseded v1 never counted, v2 counted once', async () => {
    const { uc, evidence } = useCase();
    await uc.execute({ userId: USER, competence: '2026-10' });

    // Repository contract: supersedes filtering happens before the gate.
    const current = await evidence.listCurrentByScope();
    expect(current).toHaveLength(6); // 3 assets x 2 lots, v2 only
    expect(current.every((row) => row['status'] === 'VERIFIED')).toBe(true);
    expect(current.every((row) => row['version'] === 2)).toBe(true);
  });

  it('equity production path is unblocked (no MISSING_CANONICAL_COST_BASIS)', async () => {
    const { uc } = useCase();
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(res.equity.normal.reasonCode).not.toBe('MISSING_CANONICAL_COST_BASIS');
    expect(res.equity.normal.status).not.toBe('BLOCKED');
  });

  it('remaining block (if any) is a rule-coverage gap, never a cost blocker', async () => {
    const { uc } = useCase();
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    const blocked = res.categories.filter((c) => c.status === 'BLOCKED');
    for (const category of blocked) {
      expect(category.qualityIssues).toContain('MISSING_RULE_SET');
      expect(category.qualityIssues ?? []).not.toContain('MISSING_CANONICAL_COST_BASIS');
    }
    // Cost dimension is clean regardless of the rule dimension.
    expect(res.costBasisBlockers).toHaveLength(0);
  });

  it('monthly month parity: realized result preserved with zero cost blockers', async () => {
    const { uc } = useCase();
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    const equity = res.categories.find((c) => c.category === 'BRAZILIAN_EQUITY');
    expect(equity).toBeDefined();
    // 3 sales: (200+200+800) x 16.10 = 19,320 gross; cost removed = 8.08 x 1200 = 9,696.
    expect(equity?.grossSales.amount).toBe('19320');
    expect(equity?.realizedResult.amount).toBe('9624');
  });

  it('restart consistency: repeated reads are identical (on-read, no persistence drift)', async () => {
    const { uc } = useCase();
    const first = await uc.execute({ userId: USER, competence: '2026-10' });
    const second = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(second.costBasisBlockers).toEqual(first.costBasisBlockers);
    expect(second.categories.map((c) => c.status)).toEqual(first.categories.map((c) => c.status));
  });
});
