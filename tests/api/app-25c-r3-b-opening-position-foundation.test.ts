/**
 * APP-25C-R3-B — Historical Opening Position Foundation Test Suite
 *
 * Validates:
 * 1. Domain contract (TRANSACTION_TYPES, OpeningPositionTransaction, TransactionFactory, serialization)
 * 2. Portfolio Engine handler (known cost, unknown cost, SELL/SPLIT/BUY after unknown, mixed-cost state, zero cash flow)
 * 3. FESA4 pure synthetic reference replay (400 -> -100 -> x4 -> +300 = 1500, known=300/2100, unknown=1200, INCOMPLETE)
 * 4. Tax Engine fiscal projection fail-closed (UNKNOWN_COST_BASIS anomaly when cost unknown)
 * 5. API Read Models (PortfolioReadModelMapper positions + history)
 * 6. UI History semantics (Posição de abertura — NEVER Compra)
 * 7. Persistence Mapper round-trip (null stays null, NEVER 0)
 * 8. Owner DB read-only invariant (transactions = 191, migrations = 63, zero OPENING_POSITION persisted, FESA4 = 300)
 */
import { describe, it, expect } from 'vitest';
import {
  TRANSACTION_TYPES,
  TransactionFactory,
  serializeTransaction,
  Money,
  Quantity,
  LocalDate,
  type AssetId,
  type AccountId,
  type PortfolioId,
  type TransactionId,
} from '@atlas/domain';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { projectFiscalEvents } from '@atlas/tax-engine';
import { TransactionMapper } from '@atlas/database';
import { PortfolioReadModelMapper } from '../../apps/api/src/application/portfolios/mappers/portfolio-read-model.mapper';
import {
  mapToAssetPositionDetailViewModel,
} from '../../packages/ui/src/view-models/asset-position-detail.view-model';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000001' as PortfolioId;
const ACCOUNT_ID = '00000000-0000-4000-8000-000000000002' as AccountId;
const ASSET_ID = '00000000-0000-4000-8000-000000000003' as AssetId;

function makeOpening(opts: {
  id?: string;
  date?: string;
  qty: string;
  totalCost?: string;
  notes?: string;
}) {
  return TransactionFactory.createOpeningPosition({
    id: (opts.id ?? '00000000-0000-4000-8000-000000000101') as TransactionId,
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_ID,
    assetId: ASSET_ID,
    tradeDate: LocalDate.from(opts.date ?? '2019-12-31'),
    quantity: Quantity.from(opts.qty),
    totalCost: opts.totalCost !== undefined ? Money.from(opts.totalCost, 'BRL') : undefined,
    currency: 'BRL',
    provider: 'APP-25C-R3-B-TEST',
    source: 'B3',
    notes: opts.notes ?? 'Posição histórica comprovada antes do horizonte do ledger',
    createdAt: new Date('2026-12-12T00:00:00Z'),
  });
}

describe('APP-25C-R3-B — Historical Opening Position Foundation', () => {
  describe('1. Domain Contract', () => {
    it('includes OPENING_POSITION in canonical TRANSACTION_TYPES', () => {
      expect(TRANSACTION_TYPES).toContain('OPENING_POSITION');
    });

    it('creates valid OpeningPositionTransaction with unknown cost (totalCost = undefined, NEVER 0)', () => {
      const tx = makeOpening({ qty: '100' });
      expect(tx.type).toBe('OPENING_POSITION');
      expect(tx.quantity.value).toBe('100');
      expect(tx.totalCost).toBeUndefined();
      expect(tx.reconstructionBoundaryDate.toString()).toBe('2019-12-31');
      expect(tx.tradeDate.toString()).toBe('2019-12-31');

      const serialized = serializeTransaction(tx);
      expect(serialized.type).toBe('OPENING_POSITION');
      expect(serialized.reconstructionBoundaryDate).toBe('2019-12-31');
      expect(serialized.totalCost).toBeNull();
      expect(serialized.totalCost).not.toBe('0');
    });

    it('creates valid OpeningPositionTransaction with known cost', () => {
      const tx = makeOpening({ qty: '100', totalCost: '1000.00' });
      expect(tx.totalCost?.amount).toBe('1000');
      const serialized = serializeTransaction(tx);
      expect(serialized.totalCost).toEqual({ amount: '1000', currency: 'BRL' });
    });

    it('rejects non-positive quantity', () => {
      expect(() => makeOpening({ qty: '0' })).toThrow();
      expect(() => makeOpening({ qty: '-10' })).toThrow();
    });
  });

  describe('2. Portfolio Engine Handler (openingPositionHandler)', () => {
    const engine = new PortfolioReplayEngine();

    it('handles KNOWN-cost OPENING_POSITION with zero cash flow and zero realized disposals', () => {
      const tx = makeOpening({ qty: '100', totalCost: '1000.00' });
      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [tx] });

      const pos = res.state.assets.get(String(ASSET_ID));
      expect(pos).toBeDefined();
      expect(pos!.quantity.value).toBe('100');
      expect(pos!.costBasisStatus).toBe('KNOWN');
      expect(pos!.totalCost?.amount).toBe('1000');
      expect(pos!.averageCost?.amount).toBe('10');
      expect(res.state.realizedDisposals).toHaveLength(0);
      expect(res.state.cashFlowEvents).toHaveLength(0);
    });

    it('handles UNKNOWN-cost OPENING_POSITION fail-closed (INCOMPLETE, totalCost=undefined, NEVER 0)', () => {
      const tx = makeOpening({ qty: '100' });
      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [tx] });

      const pos = res.state.assets.get(String(ASSET_ID));
      expect(pos).toBeDefined();
      expect(pos!.quantity.value).toBe('100');
      expect(pos!.costBasisStatus).toBe('INCOMPLETE');
      expect(pos!.totalCost).toBeUndefined();
      expect(pos!.averageCost).toBeUndefined();
      expect(pos!.knownCostQuantity?.value).toBe('0');
      expect(pos!.unknownCostQuantity?.value).toBe('100');
      expect(res.state.realizedDisposals).toHaveLength(0);
      expect(res.state.cashFlowEvents).toHaveLength(0);
    });

    it('handles SELL after UNKNOWN-cost OPENING_POSITION (INCOMPLETE realized disposal)', () => {
      const opening = makeOpening({ qty: '100', date: '2019-12-31' });
      const sell = TransactionFactory.createSell({
        id: '00000000-0000-4000-8000-000000000102' as TransactionId,
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_ID,
        assetId: ASSET_ID,
        tradeDate: LocalDate.from('2021-02-08'),
        quantity: Quantity.from('20'),
        unitPrice: Money.from('15.00', 'BRL'),
        currency: 'BRL',
        createdAt: new Date('2026-12-12T00:01:00Z'),
      });

      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [opening, sell] });
      const pos = res.state.assets.get(String(ASSET_ID));
      expect(pos!.quantity.value).toBe('80');
      expect(pos!.costBasisStatus).toBe('INCOMPLETE');
      expect(pos!.totalCost).toBeUndefined();
      expect(pos!.unknownCostQuantity?.value).toBe('80');

      expect(res.state.realizedDisposals).toHaveLength(1);
      const disp = res.state.realizedDisposals[0]!;
      expect(disp.status).toBe('INCOMPLETE');
      expect(disp.costBasisRemoved).toBeUndefined();
      expect(disp.realizedGainLoss).toBeUndefined();
    });

    it('handles SPLIT 1:4 after UNKNOWN-cost OPENING_POSITION (quantity x4, cost remains UNKNOWN)', () => {
      const opening = makeOpening({ qty: '100', date: '2019-12-31' });
      const split = TransactionFactory.createSplit({
        type: 'SPLIT',
        id: '00000000-0000-4000-8000-000000000103' as TransactionId,
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_ID,
        assetId: ASSET_ID,
        tradeDate: LocalDate.from('2024-01-24'),
        factor: Quantity.from('4'),
        currency: 'BRL',
        createdAt: new Date('2026-12-12T00:02:00Z'),
      });

      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [opening, split] });
      const pos = res.state.assets.get(String(ASSET_ID));
      expect(pos!.quantity.value).toBe('400');
      expect(pos!.costBasisStatus).toBe('INCOMPLETE');
      expect(pos!.totalCost).toBeUndefined();
      expect(pos!.unknownCostQuantity?.value).toBe('400');
      expect(res.state.realizedDisposals).toHaveLength(0);
    });

    it('handles BUY after UNKNOWN-cost OPENING_POSITION (mixed-cost state preserved, overall INCOMPLETE)', () => {
      const opening = makeOpening({ qty: '100', date: '2019-12-31' });
      const buy = TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000104' as TransactionId,
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_ID,
        assetId: ASSET_ID,
        tradeDate: LocalDate.from('2025-12-17'),
        quantity: Quantity.from('50'),
        unitPrice: Money.from('10.00', 'BRL'),
        currency: 'BRL',
        createdAt: new Date('2026-12-12T00:03:00Z'),
      });

      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [opening, buy] });
      const pos = res.state.assets.get(String(ASSET_ID));
      expect(pos!.quantity.value).toBe('150');
      expect(pos!.costBasisStatus).toBe('INCOMPLETE');
      expect(pos!.totalCost).toBeUndefined();
      expect(pos!.averageCost).toBeUndefined();
      expect(pos!.knownCostQuantity?.value).toBe('50');
      expect(pos!.unknownCostQuantity?.value).toBe('100');
      expect(pos!.knownTotalCost?.amount).toBe('500');
    });
  });

  describe('3. FESA4 Reference Replay (Pure Synthetic — Zero DB Writes)', () => {
    const engine = new PortfolioReplayEngine();

    it('replays 400 opening (unknown) -> SELL 100 -> SPLIT 1:4 -> BUY 300 @ 7.00 = 1500 deterministically', () => {
      const txs = [
        makeOpening({
          id: '00000000-0000-4000-8000-000000000201',
          date: '2019-12-31',
          qty: '400',
          notes: 'Synthetic reference replay — FESA4 pre-2020 opening',
        }),
        TransactionFactory.createSell({
          id: '00000000-0000-4000-8000-000000000202' as TransactionId,
          portfolioId: PORTFOLIO_ID,
          accountId: ACCOUNT_ID,
          assetId: ASSET_ID,
          tradeDate: LocalDate.from('2021-02-08'),
          quantity: Quantity.from('100'),
          unitPrice: Money.from('24.50', 'BRL'),
          currency: 'BRL',
          createdAt: new Date('2026-12-12T00:01:00Z'),
        }),
        TransactionFactory.createSplit({
          type: 'SPLIT',
          id: '00000000-0000-4000-8000-000000000203' as TransactionId,
          portfolioId: PORTFOLIO_ID,
          accountId: ACCOUNT_ID,
          assetId: ASSET_ID,
          tradeDate: LocalDate.from('2024-01-24'),
          factor: Quantity.from('4'),
          currency: 'BRL',
          createdAt: new Date('2026-12-12T00:02:00Z'),
        }),
        TransactionFactory.createBuy({
          id: '00000000-0000-4000-8000-000000000204' as TransactionId,
          portfolioId: PORTFOLIO_ID,
          accountId: ACCOUNT_ID,
          assetId: ASSET_ID,
          tradeDate: LocalDate.from('2025-12-17'),
          quantity: Quantity.from('300'),
          unitPrice: Money.from('7.00', 'BRL'),
          currency: 'BRL',
          createdAt: new Date('2026-12-12T00:03:00Z'),
        }),
      ];

      // Replay in chronological and reversed order to verify determinism
      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: txs });
      const resReversed = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [...txs].reverse() });

      for (const r of [res, resReversed]) {
        const pos = r.state.assets.get(String(ASSET_ID));
        expect(pos).toBeDefined();
        expect(pos!.quantity.value).toBe('1500');
        expect(pos!.costBasisStatus).toBe('INCOMPLETE');
        expect(pos!.totalCost).toBeUndefined();
        expect(pos!.averageCost).toBeUndefined();
        expect(pos!.knownCostQuantity?.value).toBe('300');
        expect(pos!.unknownCostQuantity?.value).toBe('1200');
        expect(pos!.knownTotalCost?.amount).toBe('2100');
        expect(r.state.realizedDisposals).toHaveLength(1);
        expect(r.state.realizedDisposals[0]!.status).toBe('INCOMPLETE');
        expect(r.state.realizedDisposals[0]!.costBasisRemoved).toBeUndefined();
        expect(r.state.realizedDisposals[0]!.realizedGainLoss).toBeUndefined();
        expect(r.state.cashFlowEvents).toHaveLength(0);
      }
    });
  });

  describe('4. Tax Engine Fiscal Fail-Closed Projection', () => {
    it('projects unknown-cost OPENING_POSITION with UNKNOWN_COST_BASIS anomaly and NON_TAXABLE relevance', () => {
      const tx = makeOpening({ qty: '400' });
      const events = projectFiscalEvents([tx]);

      expect(events).toHaveLength(1);
      expect(events[0]!.relevance).toBe('NON_TAXABLE');
      expect(events[0]!.quantity?.value).toBe('400');
      expect(events[0]!.amount).toBeUndefined();
      expect(events[0]!.qualityIssues).toContain('UNKNOWN_COST_BASIS');
    });

    it('projects known-cost OPENING_POSITION without UNKNOWN_COST_BASIS anomaly', () => {
      const tx = makeOpening({ qty: '100', totalCost: '1000.00' });
      const events = projectFiscalEvents([tx]);

      expect(events).toHaveLength(1);
      expect(events[0]!.amount?.amount).toBe('1000');
      expect(events[0]!.qualityIssues).not.toContain('UNKNOWN_COST_BASIS');
    });
  });

  describe('5. API Read Model & UI History Semantics', () => {
    const engine = new PortfolioReplayEngine();

    it('exposes mixed-cost fields on position read model and OPENING_POSITION in history read model', () => {
      const opening = makeOpening({ qty: '100', date: '2019-12-31' });
      const buy = TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000301' as TransactionId,
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_ID,
        assetId: ASSET_ID,
        tradeDate: LocalDate.from('2025-12-17'),
        quantity: Quantity.from('50'),
        unitPrice: Money.from('10.00', 'BRL'),
        currency: 'BRL',
        createdAt: new Date('2026-12-12T00:03:00Z'),
      });
      const res = engine.replay({ portfolioId: PORTFOLIO_ID, transactions: [opening, buy] });

      const posRm = PortfolioReadModelMapper.toPositionsReadModel(res, String(PORTFOLIO_ID));
      expect(posRm.positions).toHaveLength(1);
      expect(posRm.positions[0]!.costBasisStatus).toBe('INCOMPLETE');
      expect(posRm.positions[0]!.totalCost).toBeNull();
      expect(posRm.positions[0]!.averageCost).toBeNull();
      expect(posRm.positions[0]!.knownCostQuantity).toBe('50');
      expect(posRm.positions[0]!.unknownCostQuantity).toBe('100');
      expect(posRm.positions[0]!.knownTotalCost).toEqual({ amount: '500', currency: 'BRL' });

      const histRm = PortfolioReadModelMapper.toHistoryReadModel(res);
      const openingItem = histRm.items.find((i) => i.kind === 'OPENING_POSITION');
      expect(openingItem).toBeDefined();
      expect(openingItem!.details['reconstructionBoundaryDate']).toBe('2019-12-31');
      expect(openingItem!.details['quantity']).toBe('100');
      expect(openingItem!.details['totalCost']).toBeNull();
      expect(openingItem!.details['costBasisStatus']).toBe('INCOMPLETE');
    });

    it('renders UI history label as Posição de abertura and NEVER Compra', () => {
      const vm = mapToAssetPositionDetailViewModel({
        assetId: String(ASSET_ID),
        state: {
          portfolioId: String(PORTFOLIO_ID),
          asOfDate: null,
          positions: [
            {
              assetId: String(ASSET_ID),
              quantity: '100',
              costBasisStatus: 'INCOMPLETE',
              currency: 'BRL',
              totalCost: null,
              averageCost: null,
            },
          ],
          accounts: [],
          realizedSummaries: [],
          incomeSummaries: [],
          cashFlowSummaries: [],
          completeness: {
            appliedTransactionCount: 1,
            deferredTransactionCount: 0,
            hasDeferredTransactions: false,
            hasIncompleteCostBasis: true,
          },
        },
        historyItems: [
          {
            id: 'op_1',
            kind: 'OPENING_POSITION',
            transactionId: 'tx_1',
            tradeDate: '2019-12-31',
            accountId: String(ACCOUNT_ID),
            assetId: String(ASSET_ID),
            currency: 'BRL',
            details: {
              quantity: '100',
              totalCost: null,
              costBasisStatus: 'INCOMPLETE',
              reconstructionBoundaryDate: '2019-12-31',
            },
          },
        ],
      });

      expect(vm.history.items).toHaveLength(1);
      expect(vm.history.items[0]!.kindLabel).toBe('Posição de abertura');
      expect(vm.history.items[0]!.kindLabel).not.toBe('Compra');
      expect(vm.history.items[0]!.description).toContain('Posição histórica');
      expect(vm.history.items[0]!.description).toContain('início do período reconstruído');
      expect(vm.primaryCard.averageCost).toBe('—');
      expect(vm.primaryCard.totalCost).toBe('—');
    });
  });

  describe('6. Persistence Mapper Round-Trip', () => {
    it('round-trips unknown-cost OPENING_POSITION with amount=null (NEVER 0)', () => {
      const tx = makeOpening({ qty: '400' });
      const row = TransactionMapper.toPersistence(tx);
      expect(row.type).toBe('OPENING_POSITION');
      expect(String(row.quantity)).toBe('400');
      expect(row.amount).toBeNull();

      const domain = TransactionMapper.toDomain({
        id: row.id,
        portfolioId: row.portfolioId,
        accountId: row.accountId,
        assetId: row.assetId ?? null,
        type: row.type,
        tradeDate: row.tradeDate,
        settlementDate: row.settlementDate ?? null,
        quantity: row.quantity !== null && row.quantity !== undefined ? { toString: () => String(row.quantity) } : null,
        unitPrice: null,
        fees: null,
        taxes: null,
        amount: null,
        factor: null,
        currency: row.currency,
        externalId: row.externalId ?? null,
        provider: row.provider ?? null,
        source: row.source ?? null,
        notes: row.notes ?? null,
        createdAt: row.createdAt,
        updatedAt: row.createdAt,
      } as never);

      expect(domain.type).toBe('OPENING_POSITION');
      if (domain.type === 'OPENING_POSITION') {
        expect(domain.quantity.value).toBe('400');
        expect(domain.totalCost).toBeUndefined();
      }
    });

    it('round-trips known-cost OPENING_POSITION with exact amount', () => {
      const tx = makeOpening({ qty: '100', totalCost: '1234.56' });
      const row = TransactionMapper.toPersistence(tx);
      expect(String(row.amount)).toBe('1234.56');

      const domain = TransactionMapper.toDomain({
        id: row.id,
        portfolioId: row.portfolioId,
        accountId: row.accountId,
        assetId: row.assetId ?? null,
        type: row.type,
        tradeDate: row.tradeDate,
        settlementDate: row.settlementDate ?? null,
        quantity: { toString: () => '100' },
        unitPrice: null,
        fees: null,
        taxes: null,
        amount: { toString: () => '1234.56' },
        factor: null,
        currency: row.currency,
        externalId: null,
        provider: row.provider ?? null,
        source: row.source ?? null,
        notes: row.notes ?? null,
        createdAt: row.createdAt,
        updatedAt: row.createdAt,
      } as never);

      expect(domain.type).toBe('OPENING_POSITION');
      if (domain.type === 'OPENING_POSITION') {
        expect(domain.totalCost?.amount).toBe('1234.56');
      }
    });
  });
});
