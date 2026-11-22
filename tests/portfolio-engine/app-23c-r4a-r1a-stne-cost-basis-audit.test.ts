import { describe, it, expect } from 'vitest';
import {
  TransactionFactory,
  Money,
  Quantity,
  createPortfolioId,
  createAccountId,
  createAssetId
} from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';

describe('APP-23C-R4A-R1A — STNE Cost Basis Projection Audit', () => {
  const portfolioId = createPortfolioId('00000000-0000-4000-8000-000000000002');
  const accountId = createAccountId('73c72bd0-8e77-4e59-803d-930a6fc69b09');
  const assetId = createAssetId('185b503a-ff50-435a-843f-b5d0ed9a98b4');

  // Real persisted economics for AVA0817 (14/08/2026)
  const ava0817 = TransactionFactory.createBuy({
    id: 'df9ca324-7d19-412f-ba9b-efe71dcfae63',
    portfolioId,
    accountId,
    assetId,
    type: 'BUY',
    currency: 'USD',
    tradeDate: '2026-08-14',
    settlementDate: '2026-08-17',
    quantity: '2.53778',
    unitPrice: '9.5477',
    fees: '0',
    externalId: 'AVA0817',
    createdAt: new Date('2026-11-22T13:29:24.962Z')
  });

  // Historical documentary economics for AVA0513 (11/05/2021)
  const ava0513 = TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000513',
    portfolioId,
    accountId,
    assetId,
    type: 'BUY',
    currency: 'USD',
    tradeDate: '2021-05-11',
    settlementDate: '2021-05-13',
    quantity: '2.59735',
    unitPrice: '60.2537',
    fees: '1.50',
    externalId: 'AVA0513',
    createdAt: new Date('2021-05-11T14:00:00.000Z')
  });

  it('1. verifies persisted AVA0817 canonical economics', () => {
    expect(ava0817.quantity.value).toBe('2.53778');
    expect(ava0817.unitPrice.amount).toBe('9.5477');
    expect(ava0817.currency).toBe('USD');
    expect(ava0817.fees?.amount).toBe('0');

    // Gross cost = 2.53778 * 9.5477 = 24.229962106
    const gross = ava0817.unitPrice.multiply(ava0817.quantity);
    expect(gross.amount).toBe('24.229962106');

    // Replay with AVA0817 alone
    const result = replayPortfolio({ portfolioId, transactions: [ava0817] });
    const pos = result.state.assets.get(String(assetId));
    expect(pos).toBeDefined();
    expect(pos!.quantity.value).toBe('2.53778');
    expect(pos!.totalCost?.amount).toBe('24.229962106');
    expect(pos!.averageCost?.amount).toBe('9.5477');
  });

  it('2. verifies AVA0513 documentary economics', () => {
    expect(ava0513.quantity.value).toBe('2.59735');
    expect(ava0513.unitPrice.amount).toBe('60.2537');
    expect(ava0513.currency).toBe('USD');
    expect(ava0513.fees?.amount).toBe('1.5');

    // Gross cost = 2.59735 * 60.2537 = 156.499947695
    const gross = ava0513.unitPrice.multiply(ava0513.quantity);
    expect(gross.amount).toBe('156.499947695');

    // Acquisition cost = gross + fees = 157.999947695
    const acqCost = gross.add(ava0513.fees!);
    expect(acqCost.amount).toBe('157.999947695');
  });

  it('3. verifies canonical BUY cost rule includes explicit commission (1.50 USD)', () => {
    const result = replayPortfolio({ portfolioId, transactions: [ava0513] });
    const pos = result.state.assets.get(String(assetId));
    expect(pos).toBeDefined();
    expect(pos!.quantity.value).toBe('2.59735');
    // Total cost must equal acquisition cost (gross + fees)
    expect(pos!.totalCost?.amount).toBe('157.999947695');
  });

  it('4. verifies combined chronological replay (AVA0513 + AVA0817)', () => {
    // Input in mixed order to assert canonical chronological sorting
    const result = replayPortfolio({ portfolioId, transactions: [ava0817, ava0513] });

    // Assert chronological application: 2021-05-11 then 2026-08-14
    expect(result.appliedTransactions).toHaveLength(2);
    expect(result.appliedTransactions[0]!.externalId).toBe('AVA0513');
    expect(result.appliedTransactions[1]!.externalId).toBe('AVA0817');

    const pos = result.state.assets.get(String(assetId));
    expect(pos).toBeDefined();

    // Combined quantity: 2.59735 + 2.53778 = 5.13513
    expect(pos!.quantity.value).toBe('5.13513');

    // Combined total cost: 157.999947695 (AVA0513) + 24.229962106 (AVA0817) = 182.229909801
    expect(pos!.totalCost?.amount).toBe('182.229909801');

    // Combined average cost: 182.229909801 / 5.13513 = 35.48691265868634289686921265868634289687
    expect(pos!.averageCost?.amount).toBe('35.48691265868634289686921265868634289687');
  });

  it('5. verifies alternative hypothesis: cost basis if fees were excluded', () => {
    const ava0513NoFees = TransactionFactory.createBuy({
      id: '00000000-0000-4000-8000-000000000514',
      portfolioId,
      accountId,
      assetId,
      type: 'BUY',
      currency: 'USD',
      tradeDate: '2021-05-11',
      settlementDate: '2021-05-13',
      quantity: '2.59735',
      unitPrice: '60.2537',
      fees: '0',
      externalId: 'AVA0513-NO-FEES'
    });

    const result = replayPortfolio({ portfolioId, transactions: [ava0513NoFees, ava0817] });
    const pos = result.state.assets.get(String(assetId));
    expect(pos!.quantity.value).toBe('5.13513');
    // Without fees: 156.499947695 + 24.229962106 = 180.729909801
    expect(pos!.totalCost?.amount).toBe('180.729909801');
    expect(pos!.averageCost?.amount).toBe('35.19480710342289289657710710342289289658');
  });

  it('6. verifies zero cash and zero FX side effects', () => {
    const result = replayPortfolio({ portfolioId, transactions: [ava0817, ava0513] });
    // Replay creates no synthetic cash flows
    expect(result.state.cashFlowEvents).toHaveLength(0);
    expect(result.state.incomeEvents).toHaveLength(0);
    expect(result.state.realizedDisposals).toHaveLength(0);
  });
});
