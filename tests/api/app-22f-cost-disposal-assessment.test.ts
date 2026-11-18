import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import { CostEvidenceAssessmentUseCase } from '../../apps/api/src/application/cost-evidence/cost-evidence-assessment.use-case';

const PORTFOLIO = 'c1111111-1111-4111-8111-111111111111';
const ACCOUNT = 'c2222222-2222-4111-8111-111111111111';
const ACCOUNT_B = 'c2222222-2222-4111-8111-111111111112';
const ASSET = 'c3333333-3333-4111-8111-111111111111';
const USER = 'user-22f-r1';
const INST = 'inst-22f-r1';

function transferIn(params: {
  quantity: string;
  assetId?: string;
  accountId?: string;
  tradeDate?: string;
}) {
  return TransactionFactory.createTransfer({
    portfolioId: PORTFOLIO,
    accountId: params.accountId ?? ACCOUNT,
    assetId: params.assetId ?? ASSET,
    type: 'TRANSFER_IN',
    quantity: params.quantity,
    currency: 'BRL',
    tradeDate: params.tradeDate ?? '2025-12-31',
  });
}

function sell(params: {
  quantity: string;
  unitPrice?: string;
  assetId?: string;
  accountId?: string;
  tradeDate?: string;
  id?: string;
}) {
  return TransactionFactory.createSell({
    id: params.id,
    portfolioId: PORTFOLIO,
    accountId: params.accountId ?? ACCOUNT,
    assetId: params.assetId ?? ASSET,
    quantity: params.quantity,
    unitPrice: params.unitPrice ?? '16.10',
    currency: 'BRL',
    tradeDate: params.tradeDate ?? '2026-10-08',
  });
}

function buy(params: { quantity: string; unitPrice: string; tradeDate: string }) {
  return TransactionFactory.createBuy({
    portfolioId: PORTFOLIO,
    accountId: ACCOUNT,
    assetId: ASSET,
    quantity: params.quantity,
    unitPrice: params.unitPrice,
    currency: 'BRL',
    tradeDate: params.tradeDate,
  });
}

function evRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ev-r1',
    portfolioId: PORTFOLIO,
    accountId: ACCOUNT,
    assetId: ASSET,
    evidenceType: 'BROKERAGE_NOTE',
    source: 'MANUAL_CONFIRMED',
    quantityCovered: '1000.54',
    unitCost: '8.08',
    totalCost: '8084.3632',
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    evidenceDate: null,
    status: 'VERIFIED',
    sourceReference: 'XP-R1',
    notes: null,
    version: 2,
    supersedesId: null,
    fingerprint: 'a'.repeat(64),
    confirmedBy: USER,
    confirmedAt: new Date('2026-11-18T10:40:31.000Z'),
    createdAt: new Date('2026-11-18T10:35:00.000Z'),
    ...overrides,
  };
}

function repos(
  ledger: unknown[],
  evidence: unknown[],
  accounts: unknown[] = [{ id: ACCOUNT, portfolioId: PORTFOLIO, institutionId: INST }],
) {
  return {
    evidenceRepository: { listCurrentByScope: vi.fn(async () => evidence) },
    transactionRepository: { findByPortfolioId: vi.fn(async () => ledger) },
    portfolioRepository: {
      findByUserId: vi.fn(async () => [{ id: PORTFOLIO }]),
      findById: vi.fn(async () => ({ id: PORTFOLIO, userId: USER })),
    },
    accountRepository: {
      findById: vi.fn(
        async (id: string) => accounts.find((a) => (a as { id: string }).id === id) ?? null,
      ),
      findByPortfolioId: vi.fn(async () => accounts),
    },
    assetRepository: { findByIds: vi.fn(async () => [{ id: ASSET }]) },
  };
}

function useCase(r: ReturnType<typeof repos>) {
  return new CostEvidenceAssessmentUseCase(
    r.evidenceRepository as never,
    r.transactionRepository as never,
    r.portfolioRepository as never,
    r.accountRepository as never,
    r.assetRepository as never,
  );
}

describe('APP-22F R1: custody vs historical disposal coverage', () => {
  it('pilot mirror: custody COMPLETE, single disposal PARTIAL missing 200', async () => {
    const uc = useCase(
      repos([transferIn({ quantity: '1200.54' }), sell({ quantity: '200' })], [evRow()]),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.custody?.status).toBe('COMPLETE');
    expect(res.custody?.positionQuantity).toBe('1000.54');
    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]).toMatchObject({
      soldQuantity: '200',
      requiredQuantity: '1200.54',
      coveredQuantity: '1000.54',
      missingQuantity: '200',
      status: 'PARTIAL',
    });
  });

  it('fully sold asset: custody null, historical pendency still visible', async () => {
    const uc = useCase(
      repos(
        [
          transferIn({ quantity: '1200.54' }),
          sell({ quantity: '200' }),
          sell({ quantity: '1000.54', tradeDate: '2026-11-02' }),
        ],
        [evRow()],
      ),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.custody).toBeNull();
    expect(res.disposals).toHaveLength(2);
    // Newest sale first.
    expect(res.disposals[0]?.tradeDate).toBe('2026-11-02');
  });

  it('full VERIFIED coverage clears every disposal (unblock path)', async () => {
    // Existing remainder evidence (1000.54) + the missing sold lot (200.00)
    // = exact pre-sale position. No overlap, no double counting.
    const remainder = {
      ...evRow(),
      id: 'ev-remainder',
      quantityCovered: '200.00',
      totalCost: '1616.00',
      version: 3,
    };
    const uc = useCase(
      repos([transferIn({ quantity: '1200.54' }), sell({ quantity: '200' })], [evRow(), remainder]),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]?.status).toBe('COMPLETE_WITH_VERIFIED_EVIDENCE');
    expect(res.disposals[0]?.missingQuantity).toBe('0');
    expect(res.disposals[0]?.coveredQuantity).toBe('1200.54');
  });

  it('rebuy does not erase the old sale pendency; current position can still be complete', async () => {
    const uc = useCase(
      repos(
        [
          transferIn({ quantity: '30', tradeDate: '2020-01-10' }),
          sell({ quantity: '30', tradeDate: '2021-05-10' }),
          buy({ quantity: '100', unitPrice: '10.00', tradeDate: '2024-02-01' }),
        ],
        [],
      ),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    // Current position is fully ledger-known (rebuy), old sale still incomplete.
    expect(res.custody?.status).toBe('COMPLETE');
    expect(res.custody?.positionQuantity).toBe('100');
    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]).toMatchObject({
      status: 'PARTIAL',
      requiredQuantity: '30',
      missingQuantity: '30',
    });
  });

  it('same-day rebuy/sell pair: day-trade quantity identified, normal remainder drives the gate', async () => {
    const uc = useCase(
      repos(
        [
          transferIn({ quantity: '1200.54' }),
          buy({ quantity: '200', unitPrice: '16.00', tradeDate: '2026-10-08' }),
          sell({ quantity: '200', tradeDate: '2026-10-08' }),
        ],
        [evRow()],
      ),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(1);
    // Same-day buy fully matches the sale as day trade; nothing normal remains.
    expect(res.disposals[0]?.dayTradeQuantity).toBe('200');
    expect(res.disposals[0]?.normalQuantity).toBe('0');
  });

  it('multi-account isolation: evidence in another account does not cover this scope', async () => {
    const otherEvidence = { ...evRow(), id: 'ev-other', accountId: ACCOUNT_B };
    const uc = useCase(
      repos([transferIn({ quantity: '1200.54' }), sell({ quantity: '200' })], [otherEvidence]),
      [
        { id: ACCOUNT, portfolioId: PORTFOLIO, institutionId: INST },
        { id: ACCOUNT_B, portfolioId: PORTFOLIO, institutionId: INST },
      ],
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]?.coveredQuantity).toBe('0');
    expect(res.disposals[0]?.missingQuantity).toBe('1200.54');
    expect(res.disposals[0]?.status).toBe('PARTIAL');
  });

  it('over-coverage fails closed instead of double counting', async () => {
    const tooMuch = {
      ...evRow(),
      id: 'ev-much',
      quantityCovered: '1300.00',
      totalCost: '10504.00',
      version: 3,
    };
    const uc = useCase(
      repos([transferIn({ quantity: '1200.54' }), sell({ quantity: '200' })], [evRow(), tooMuch]),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]?.status).toBe('BLOCKED');
  });

  it('fractional quantities stay exact (no float drift)', async () => {
    const uc = useCase(
      repos(
        [transferIn({ quantity: '0.54' }), sell({ quantity: '0.54', tradeDate: '2026-10-08' })],
        [evRow({ quantityCovered: '0.54', totalCost: '4.3632', version: 2 })],
      ),
    );
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(1);
    expect(res.disposals[0]?.status).toBe('COMPLETE_WITH_VERIFIED_EVIDENCE');
    expect(res.disposals[0]?.missingQuantity).toBe('0');
  });

  it('no sales: empty disposals (nothing historical to prove)', async () => {
    const uc = useCase(repos([transferIn({ quantity: '1200.54' })], [evRow()]));
    const res = await uc.assess(PORTFOLIO, USER, ACCOUNT, ASSET);

    expect(res.disposals).toHaveLength(0);
    // Current custody itself is only partial (evidence covers the remainder,
    // 1000.54 of 1200.54) — but there is no historical sale to block.
    expect(res.custody?.status).toBe('PARTIAL');
    expect(res.custody?.uncoveredQuantity).toBe('200');
  });
});
