import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import { EntityNotFoundError } from '@atlas/database';
import { CostEvidenceUseCase } from '../../apps/api/src/application/cost-evidence/cost-evidence.use-case';
import { CostEvidenceAssessmentUseCase } from '../../apps/api/src/application/cost-evidence/cost-evidence-assessment.use-case';

/**
 * APP-22F-R1 PILOT-007: disposal-scoped verification.
 *
 * Real pilot mirror (JHSF3): TRANSFER_IN 600 (unknown cost) + SELL 200 +
 * VERIFIED 400 (current custody) + REVIEW_REQUIRED 200 (sold-lot gap).
 * Verifying the sale-scoped evidence must succeed (the disposal universe
 * covers it) even though VERIFIED + candidate exceeds CURRENT custody.
 * Fails before the fix with COST_EVIDENCE_OVER_COVERAGE (409).
 */
describe('APP-22F-R1: disposal-scoped evidence verification', () => {
  const PORTFOLIO = 'd1111111-1111-4111-8111-111111111111';
  const ACCOUNT = 'd2222222-2222-4111-8111-111111111111';
  const ASSET = 'd3333333-3333-4111-8111-111111111111';
  const USER = 'user-22f-r1';
  const INST = 'inst-22f-r1';

  const transferIn = (quantity: string, tradeDate = '2025-12-31') =>
    TransactionFactory.createTransfer({
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSET,
      type: 'TRANSFER_IN',
      quantity,
      currency: 'BRL',
      tradeDate,
    });

  const sell = (quantity: string, tradeDate = '2026-10-08', id?: string) =>
    TransactionFactory.createSell({
      id,
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSET,
      quantity,
      unitPrice: '16.10',
      currency: 'BRL',
      tradeDate,
    });

  function evRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: `ev-${Math.random().toString(36).slice(2, 8)}`,
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSET,
      evidenceType: 'BROKERAGE_NOTE',
      source: 'MANUAL_CONFIRMED',
      quantityCovered: '200',
      unitCost: '8.08',
      totalCost: '1616.00',
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
      evidenceDate: null,
      status: 'REVIEW_REQUIRED',
      sourceReference: 'XP-22F-R1',
      notes: null,
      version: 1,
      supersedesId: null,
      fingerprint: `${Date.now()}-${Math.random()}`,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: new Date('2026-11-18T10:35:00.000Z'),
      ...overrides,
    };
  }

  function store(initial: Record<string, unknown>[] = []) {
    const rows = [...initial] as CostBasisEvidenceRow[];
    let seq = 100;
    return {
      rows,
      findById: vi.fn(async (id: string) => rows.find((r) => r.id === id) ?? null),
      listByScope: vi.fn(async () => [...rows].reverse()),
      listCurrentByScope: vi.fn(async () => {
        const superseded = new Set(rows.map((r) => r.supersedesId).filter(Boolean));
        return rows.filter((r) => !superseded.has(r.id));
      }),
      create: vi.fn(async (input: Record<string, unknown>) => {
        const record = {
          id: `ce-${String(seq++).padStart(4, '0')}`,
          createdAt: new Date(),
          version: input['supersedesId']
            ? (rows.find((r) => r.id === input['supersedesId'])?.version ?? 0) + 1
            : 1,
          confirmedBy: null,
          confirmedAt: null,
          rejectedReason: null,
          evidenceDate: null,
          notes: null,
          ...input,
        } as unknown as CostBasisEvidenceRow;
        rows.push(record);
        return { outcome: 'CREATED' as const, record };
      }),
    };
  }

  function repos(txList: unknown[], evidence: Record<string, unknown>[]) {
    const st = store(evidence as never[]);
    return {
      store: st,
      portfolioRepository: {
        findById: vi.fn(async () => ({ id: PORTFOLIO, userId: USER })),
        findByUserId: vi.fn(async () => [{ id: PORTFOLIO }]),
      },
      accountRepository: {
        findById: vi.fn(async () => ({ id: ACCOUNT, portfolioId: PORTFOLIO, institutionId: INST })),
        findByPortfolioId: vi.fn(async () => [{ id: ACCOUNT, portfolioId: PORTFOLIO, institutionId: INST }]),
      },
      assetRepository: {
        findByIds: vi.fn(async () => [{ id: ASSET, type: 'STOCK' }]),
      },
      transactionRepository: {
        findByPortfolioId: vi.fn(async () => txList),
      },
      evidenceRepository: st,
    };
  }

  function useCases(r: ReturnType<typeof repos>) {
    const assessment = new CostEvidenceAssessmentUseCase(
      r.evidenceRepository as never,
      r.transactionRepository as never,
      r.portfolioRepository as never,
      r.accountRepository as never,
      r.assetRepository as never,
    );
    const crud = new CostEvidenceUseCase(
      r.evidenceRepository as never,
      r.transactionRepository as never,
      r.portfolioRepository as never,
      r.accountRepository as never,
      r.assetRepository as never,
      assessment as never,
    );
    return { crud, assess: assessment, store: r.store };
  }

  function verifiedRow(quantityCovered: string, extra: Record<string, unknown> = {}) {
    const totals: Record<string, string> = {
      '400': '3232.00',
      '200': '1616.00',
      '100': '808.00',
      '600': '4848.00',
      '30': '242.40',
      '1000.54': '8084.3632',
    };
    return evRow({
      id: `ev-verified-${quantityCovered}`,
      quantityCovered,
      totalCost: totals[quantityCovered] ?? '1616.00',
      status: 'VERIFIED',
      version: 2,
      confirmedBy: USER,
      confirmedAt: new Date('2026-11-18T10:40:00.000Z'),
      ...extra,
    });
  }

  it('verifies sale-scoped evidence when custody is complete but a disposal is missing (PILOT-007 mirror)', async () => {
    const r = repos(
      [transferIn('600'), sell('200')],
      [
        verifiedRow('400', { id: 'ev-custody' }),
        evRow({ id: 'ev-sale-gap', quantityCovered: '200', status: 'REVIEW_REQUIRED' }),
      ],
    );
    const { crud, assess } = useCases(r);
    const before = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(before.custody?.status).toBe('COMPLETE');
    expect(before.disposals).toHaveLength(1);
    expect(before.disposals[0]?.missingQuantity).toBe('200');

    const record = await crud.verify(PORTFOLIO, USER, 'ev-sale-gap');
    expect(record.status).toBe('VERIFIED');

    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.custody?.status).toBe('COMPLETE');
    expect(after.custody?.positionQuantity).toBe('400');
    expect(after.disposals).toHaveLength(1);
    expect(after.disposals[0]?.missingQuantity).toBe('0');
    expect(after.disposals[0]?.status).toBe('COMPLETE_WITH_VERIFIED_EVIDENCE');
  });

  it('rejects evidence that fits neither custody nor any disposal gap (genuine over-coverage preserved)', async () => {
    const r = repos(
      [transferIn('300')],
      [evRow({ id: 'ev-big', quantityCovered: '500', totalCost: '4040.00', status: 'REVIEW_REQUIRED' })],
    );
    const { crud } = useCases(r);
    await expect(crud.verify(PORTFOLIO, USER, 'ev-big')).rejects.toMatchObject({ status: 409 });
    expect(r.store.rows.every((row) => row.id !== 'ev-big' || row.status === 'REVIEW_REQUIRED')).toBe(true);
  });

  it('verifies disposal evidence for a fully sold asset (custody null)', async () => {
    const r = repos(
      [transferIn('600'), sell('600', '2026-10-08')],
      [evRow({ id: 'ev-sold', quantityCovered: '600', totalCost: '4848.00', status: 'REVIEW_REQUIRED' })],
    );
    const { crud, assess } = useCases(r);
    const before = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(before.custody).toBeNull();

    const record = await crud.verify(PORTFOLIO, USER, 'ev-sold');
    expect(record.status).toBe('VERIFIED');
    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.custody).toBeNull();
    expect(after.disposals[0]?.missingQuantity).toBe('0');
  });

  it('supports partial remediation: 100 of 200 leaves 100 missing', async () => {
    const r = repos(
      [transferIn('600'), sell('200')],
      [
        verifiedRow('400', { id: 'ev-custody' }),
        evRow({ id: 'ev-partial', quantityCovered: '100', totalCost: '808.00', status: 'REVIEW_REQUIRED' }),
      ],
    );
    const { crud, assess } = useCases(r);
    await crud.verify(PORTFOLIO, USER, 'ev-partial');
    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.custody?.status).toBe('COMPLETE');
    expect(after.disposals[0]?.missingQuantity).toBe('100');
  });

  it('rebuy does not erase the old disposal pendency; old-sale evidence still verifies', async () => {
    const buy = TransactionFactory.createBuy({
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSET,
      quantity: '100',
      unitPrice: '10.00',
      currency: 'BRL',
      tradeDate: '2024-02-01',
    });
    const r = repos(
      [transferIn('30', '2020-01-10'), sell('30', '2021-05-10'), buy],
      [evRow({ id: 'ev-old-sale', quantityCovered: '30', totalCost: '242.40', status: 'REVIEW_REQUIRED' })],
    );
    const { crud, assess } = useCases(r);
    const before = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(before.custody?.status).toBe('COMPLETE');
    expect(before.disposals[0]?.missingQuantity).toBe('30');

    await crud.verify(PORTFOLIO, USER, 'ev-old-sale');
    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.custody?.status).toBe('COMPLETE');
    expect(after.disposals[0]?.missingQuantity).toBe('0');
  });

  it('keeps fractional quantities exact (no float drift)', async () => {
    const r = repos(
      [transferIn('1200.54'), sell('200')],
      [
        verifiedRow('1000.54', { id: 'ev-custody', totalCost: '8084.3632' }),
        evRow({ id: 'ev-frac', quantityCovered: '200', totalCost: '1616.00', status: 'REVIEW_REQUIRED' }),
      ],
    );
    const { crud, assess } = useCases(r);
    await crud.verify(PORTFOLIO, USER, 'ev-frac');
    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.disposals[0]?.missingQuantity).toBe('0');
  });

  it('reject flow: REJECTED evidence never counts toward disposal coverage', async () => {
    const r = repos(
      [transferIn('600'), sell('200')],
      [
        verifiedRow('400', { id: 'ev-custody' }),
        evRow({ id: 'ev-rej', quantityCovered: '200', status: 'REVIEW_REQUIRED' }),
      ],
    );
    const { crud, assess } = useCases(r);
    const rejected = await crud.reject(PORTFOLIO, USER, 'ev-rej', 'Valor incompatível com a nota');
    expect(rejected.status).toBe('REJECTED');
    const after = await assess.assess(PORTFOLIO, USER, ACCOUNT, ASSET);
    expect(after.disposals[0]?.missingQuantity).toBe('200');
  });

  it('verify on already-VERIFIED evidence fails closed (idempotent guard)', async () => {
    const r = repos(
      [transferIn('600'), sell('200')],
      [verifiedRow('400', { id: 'ev-custody' })],
    );
    const { crud } = useCases(r);
    await expect(crud.verify(PORTFOLIO, USER, 'ev-custody')).rejects.toMatchObject({ status: 409 });
  });

  it('verify with unknown id resolves 404 (anti-enumeration preserved)', async () => {
    const r = repos([transferIn('600')], []);
    const { crud } = useCases(r);
    await expect(crud.verify(PORTFOLIO, USER, 'no-such-id')).rejects.toThrowError(EntityNotFoundError);
  });

  it('verify under another user resolves 404 (tenant isolation preserved)', async () => {
    const r = repos(
      [transferIn('600'), sell('200')],
      [evRow({ id: 'ev-x', quantityCovered: '200', status: 'REVIEW_REQUIRED' })],
    );
    const { crud } = useCases(r);
    await expect(crud.verify(PORTFOLIO, 'other-user', 'ev-x')).rejects.toThrowError(EntityNotFoundError);
  });

  it('genuine over-coverage without any disposal still fails closed', async () => {
    const r = repos(
      [transferIn('300')],
      [evRow({ id: 'ev-big', quantityCovered: '500', totalCost: '4040.00', status: 'REVIEW_REQUIRED' })],
    );
    const { crud } = useCases(r);
    await expect(crud.verify(PORTFOLIO, USER, 'ev-big')).rejects.toMatchObject({ status: 409 });
    expect(r.store.rows.every((row) => row.status !== 'VERIFIED')).toBe(true);
  });
});
