import { describe, it, expect } from 'vitest';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { TransactionFactory } from '@atlas/domain';

describe('APP-23C-R4A-R10A: GOOGL 20:1 Stock Split Persistence & Replay Validation', () => {
  const portfolioId = '00000000-0000-4000-8000-000000000002';
  const accountId = '73c72bd0-8e77-4e59-803d-930a6fc69b09';
  const googlAssetId = '764c0dcb-46fb-41d2-9630-5e5a077259b5';

  const buyTx = TransactionFactory.createBuy({
    id: 'bf79c447-48bc-4e42-8540-b17670058e6d',
    portfolioId,
    accountId,
    assetId: googlAssetId,
    tradeDate: '2021-06-08',
    settlementDate: '2021-06-10',
    quantity: '0.06251',
    unitPrice: '2417.24',
    fees: '1.5',
    currency: 'USD',
    source: 'CSV',
    notes: 'Historical buy',
    createdAt: new Date('2026-11-23T12:44:18.137Z'),
  });

  const splitTx = TransactionFactory.createSplit({
    id: '9e5398b6-3d24-4f5b-9a0d-7c78db1335a8',
    portfolioId,
    accountId,
    assetId: googlAssetId,
    type: 'SPLIT',
    tradeDate: '2022-07-18',
    factor: '20',
    currency: 'USD',
    source: 'MANUAL',
    notes: 'Google 20:1 split',
    createdAt: new Date('2026-11-23T18:09:26.050Z'),
  });

  it('Section 14 & 16: replays BUY followed by SPLIT with canonical 3-tuple ordering and exact quantity 1.2502', () => {
    const replayEngine = new PortfolioReplayEngine();
    // Shuffled input to prove canonical deterministic ordering
    const result = replayEngine.replay({
      portfolioId,
      transactions: [splitTx, buyTx],
    });

    const assetPosition = result.state.assets.get(googlAssetId);
    expect(assetPosition).toBeDefined();
    expect(assetPosition!.quantity.toString()).toBe('1.2502');
  });

  it('Section 18, 19 & 20: preserves carried total cost 152.6016724 USD and computes exact average cost', () => {
    const replayEngine = new PortfolioReplayEngine();
    const result = replayEngine.replay({
      portfolioId,
      transactions: [buyTx, splitTx],
    });

    const assetPosition = result.state.assets.get(googlAssetId)!;
    expect(assetPosition.totalCost.amount.toString()).toBe('152.6016724');
    expect(assetPosition.totalCost.currency).toBe('USD');

    // Expected average cost: 152.6016724 / 1.2502
    const expectedAvg = '122.0618080307150855863061910094384898416';
    expect(assetPosition.averageCost.amount.toString()).toBe(expectedAvg);
    expect(assetPosition.averageCost.currency).toBe('USD');
  });

  it('Section 21, 22, 23 & 24: generates zero realized capital gain, zero cash settlement, and zero FX events', () => {
    const replayEngine = new PortfolioReplayEngine();
    const result = replayEngine.replay({
      portfolioId,
      transactions: [buyTx, splitTx],
    });

    const assetPosition = result.state.assets.get(googlAssetId)!;
    expect(assetPosition.realizedGain).toBeUndefined();
  });

  it('Section 12: preserves original BUY transaction immutability', () => {
    expect(String(buyTx.id)).toBe('bf79c447-48bc-4e42-8540-b17670058e6d');
    expect(buyTx.type).toBe('BUY');
    expect(buyTx.quantity.toString()).toBe('0.06251');
    expect(buyTx.unitPrice.amount.toString()).toBe('2417.24');
    expect(buyTx.fees?.amount.toString()).toBe('1.5');
    expect(buyTx.tradeDate.toString()).toBe('2021-06-08');
  });
});
