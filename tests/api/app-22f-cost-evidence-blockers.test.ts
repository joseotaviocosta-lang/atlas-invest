import 'reflect-metadata';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import { GetMonthlyTaxLiabilityUseCase } from '../../apps/api/src/application/fiscal/get-monthly-tax-liability.use-case';
import { FISCAL_RULE_REGISTRY } from '../../apps/api/src/application/fiscal/fiscal-rule-registry';

/**
 * APP-22F PILOT-005: monthly liability exposes per-asset cost-basis blockers.
 *
 * Fixture mirrors the real pilot state (ITSA4): pre-2019 baseline lot
 * (TRANSFER_IN, unknown cost), one later SELL, and VERIFIED evidence covering
 * only the post-sale remainder — the sold quantity stays unresolved (PARTIAL).
 *
 * - Flag OFF  -> blockers carry NOT_EVALUATED, enrichment disabled (gate blind).
 * - Flag ON + partial evidence -> blockers carry PARTIAL, equity stays BLOCKED
 *   with MISSING_CANONICAL_COST_BASIS (USER_ACTION_STILL_REQUIRED).
 * - Flag ON + full evidence -> no blockers, canonical turns KNOWN.
 */
describe('APP-22F: monthly liability cost-basis blockers', () => {
  const PORTFOLIO = 'a1111111-1111-4111-8111-111111111111';
  const ACCOUNT = 'a2222222-2222-4111-8111-111111111111';
  const ASSET = 'a3333333-3333-4111-8111-111111111111';
  const USER = 'user-22f';
  const INST = 'inst-22f';
  const OLD_ENV = process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED;

  const transferIn = TransactionFactory.createTransfer({
    portfolioId: PORTFOLIO,
    accountId: ACCOUNT,
    assetId: ASSET,
    type: 'TRANSFER_IN',
    quantity: '1200.54',
    currency: 'BRL',
    tradeDate: '2025-12-31',
  });

  const sell = TransactionFactory.createSell({
    portfolioId: PORTFOLIO,
    accountId: ACCOUNT,
    assetId: ASSET,
    quantity: '200',
    unitPrice: '16.10',
    currency: 'BRL',
    tradeDate: '2026-10-08',
  });

  function evRow(quantityCovered: string, totalCost: string) {
    return {
      id: `ev-${quantityCovered}`,
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSET,
      evidenceType: 'BROKERAGE_NOTE',
      source: 'MANUAL_CONFIRMED',
      quantityCovered,
      unitCost: '8.08',
      totalCost,
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
      evidenceDate: null,
      status: 'VERIFIED',
      sourceReference: 'XP-22F',
      notes: null,
      version: 2,
      supersedesId: null,
      fingerprint: '9'.repeat(64),
      confirmedBy: USER,
      confirmedAt: new Date('2026-11-18T10:40:31.000Z'),
      createdAt: new Date('2026-11-18T10:35:00.000Z'),
    };
  }

  function repos(evidence: unknown[]) {
    return {
      portfolioRepository: { findByUserId: vi.fn(async () => [{ id: PORTFOLIO }]) },
      transactionRepository: { findByPortfolioId: vi.fn(async () => [transferIn, sell]) },
      accountRepository: {
        findByPortfolioId: vi.fn(async () => [{ id: ACCOUNT, institutionId: INST }]),
      },
      assetRepository: {
        findByIds: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, type: 'STOCK' }))),
      },
      electionRepository: { listCurrentBySubject: vi.fn(async () => []) },
      evidenceRepository: { listCurrentByScope: vi.fn(async () => evidence) },
      taxInputProvider: {
        getWithholdingInputs: vi.fn(async () => []),
        getAllWithholdingInputs: vi.fn(async () => []),
      },
    };
  }

  function useCase(r: ReturnType<typeof repos>) {
    return new GetMonthlyTaxLiabilityUseCase(
      r.portfolioRepository as never,
      r.transactionRepository as never,
      r.assetRepository as never,
      r.accountRepository as never,
      r.electionRepository as never,
      r.evidenceRepository as never,
      FISCAL_RULE_REGISTRY,
      r.taxInputProvider as never,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (OLD_ENV === undefined) delete process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED;
    else process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = OLD_ENV;
  });

  it('flag OFF: gate is blind — blockers carry NOT_EVALUATED even with VERIFIED evidence', async () => {
    process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = 'false';
    const uc = useCase(repos([evRow('1000.54', '8084.3632')]));
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(res.costEvidenceEnrichment).toEqual({ enabled: false });
    expect(res.costBasisBlockers).toHaveLength(1);
    expect(res.costBasisBlockers[0]).toMatchObject({
      assetId: ASSET,
      tradeDate: '2026-10-08',
      competence: '2026-10',
      resolutionStatus: 'NOT_EVALUATED',
    });
  });

  it('flag ON + partial evidence (post-sale remainder only): PARTIAL blocker, equity stays BLOCKED', async () => {
    process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = 'true';
    const uc = useCase(repos([evRow('1000.54', '8084.3632')]));
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(res.costEvidenceEnrichment).toEqual({ enabled: true });
    expect(res.costBasisBlockers).toHaveLength(1);
    expect(res.costBasisBlockers[0]).toMatchObject({
      assetId: ASSET,
      tradeDate: '2026-10-08',
      competence: '2026-10',
      resolutionStatus: 'PARTIAL',
      requiredQuantity: '1200.54',
      missingQuantity: '200',
    });
    // Equity production path keeps failing closed on the unresolved sale.
    const normal = res.equity.normal;
    expect(normal.status).toBe('BLOCKED');
    expect(normal.reasonCode).toBe('MISSING_CANONICAL_COST_BASIS');
  });

  it('flag ON + full VERIFIED coverage: no blockers, canonical turns KNOWN', async () => {
    process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = 'true';
    // 1000.54 (existing remainder) + 200.00 (sold lot) = full pre-sale 1200.54.
    const uc = useCase(repos([evRow('1000.54', '8084.3632'), evRow('200.00', '1616.00')]));
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    expect(res.costEvidenceEnrichment).toEqual({ enabled: true });
    expect(res.costBasisBlockers).toHaveLength(0);
    expect(res.equity.normal.status).not.toBe('BLOCKED');
    // §37 parity vs engine oracle: proceeds 200×16.10=3220, cost 200×8.08=1616.
    // (matchedQuantity is day-trade-only by contract; NORMAL legs carry null.)
    expect(res.equity.normal.grossSales).toBe('3220');
    expect(res.equity.normal.currentResult).toBe('1604');
  });

  it('blockers never leak amounts and are deterministically ordered', async () => {
    process.env.TAX_COST_EVIDENCE_ENRICHMENT_ENABLED = 'true';
    const uc = useCase(repos([evRow('1000.54', '8084.3632')]));
    const res = await uc.execute({ userId: USER, competence: '2026-10' });

    const serialized = JSON.stringify(res.costBasisBlockers);
    expect(serialized).not.toContain('8084');
    expect(serialized).not.toContain('8.08');
    for (const b of res.costBasisBlockers) {
      expect(Object.keys(b).sort()).toEqual([
        'assetId',
        'competence',
        'missingQuantity',
        'requiredQuantity',
        'resolutionStatus',
        'tradeDate',
        'transactionId',
      ]);
      expect(b).toMatchObject({ requiredQuantity: '1200.54', missingQuantity: '200' });
    }
  });
});
