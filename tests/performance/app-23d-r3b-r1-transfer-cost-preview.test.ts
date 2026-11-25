import { describe, it, expect } from 'vitest';
import {
  Currency,
  Money,
  Quantity,
  Transaction,
  TransactionFactory,
} from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  PositionValuationInput,
  ValuationQuote,
  valuePortfolio,
} from '@atlas/valuation-engine';
import {
  buildProjectedTransferLedger,
  buildTransferCostPreview,
  computePreviewLedgerFingerprint,
  PreviewPositionState,
  PreviewRealizedDisposal,
  PreviewQuote,
  TransferCostPreviewFailure,
} from '../../apps/api/src/application/performance/performance-transfer-cost-preview';
import { deriveTransferEvidence } from '../../apps/api/src/application/performance/performance-transfer-evidence';
import { computePerformanceGapFingerprint } from '../../apps/api/src/application/performance/performance-evidence-gap';
import {
  PerformanceEvidenceGap,
  PerformanceEvidencePreset,
} from '../../apps/api/src/application/performance/performance-evidence-gap';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_ID = '00000000-0000-4000-8000-000000000005';
const ALL_PRESETS: PerformanceEvidencePreset[] = [
  '1M',
  '3M',
  '6M',
  'YTD',
  '1Y',
  'INCEPTION',
];

interface AssetSpec {
  ticker: string;
  name: string;
  assetId: string;
  transactionId: string;
  quantity: string;
  sale: {
    id: string;
    date: string;
    quantity: string;
    unitPrice: string;
  };
  evidence: Array<{
    id: string;
    quantity: string;
    unitCost: string;
    totalCost: string;
  }>;
  quotePrice: string;
  expected: {
    remainingCost: string;
    averageCost: string;
    consumedCost: string;
    realizedGain: string;
    marketValue: string;
    unrealized: string;
  };
}

const SPECS: AssetSpec[] = [
  {
    ticker: 'ITSA4',
    name: 'Itaúsa PN',
    assetId: '45fdffad-c00e-4ee0-a35f-447cac367a9d',
    transactionId: 'a994483b-f884-4d17-86cf-4e9b58b2038e',
    quantity: '1200.54',
    sale: {
      id: 'b5097c50-7040-4b9f-963a-543b9ed4164b',
      date: '2026-10-08',
      quantity: '200',
      unitPrice: '16.10',
    },
    evidence: [
      { id: 'it-1', quantity: '1000', unitCost: '8.08', totalCost: '8080' },
      { id: 'it-2', quantity: '0.54', unitCost: '8.08', totalCost: '4.3632' },
      { id: 'it-3', quantity: '200', unitCost: '8.08', totalCost: '1616' },
    ],
    quotePrice: '13.05',
    expected: {
      remainingCost: '8084.3632',
      averageCost: '8.08',
      consumedCost: '1616',
      realizedGain: '1604',
      marketValue: '13057.047',
      unrealized: '4972.6838',
    },
  },
  {
    ticker: 'JHSF3',
    name: 'JHSF Participações ON',
    assetId: '531dfa89-6af2-4b82-b58a-c40846293e21',
    transactionId: '04dd37d7-d41a-46c5-800b-314a4a690bbb',
    quantity: '600',
    sale: {
      id: 'ef2b73f4-5014-4aaf-bdab-bc0fa4c05cc8',
      date: '2026-10-08',
      quantity: '200',
      unitPrice: '13.22',
    },
    evidence: [
      { id: 'jh-1', quantity: '400', unitCost: '7.48', totalCost: '2992' },
      { id: 'jh-2', quantity: '200', unitCost: '7.48', totalCost: '1496' },
    ],
    quotePrice: '9.71',
    expected: {
      remainingCost: '2992',
      averageCost: '7.48',
      consumedCost: '1496',
      realizedGain: '1148',
      marketValue: '3884',
      unrealized: '892',
    },
  },
  {
    ticker: 'SAPR4',
    name: 'Sanepar PN',
    assetId: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
    transactionId: 'aa9fae27-92e3-4503-a0af-bd900843d396',
    quantity: '3300',
    sale: {
      id: '7792187f-6be5-4d69-8d69-7e473ff15fb8',
      date: '2026-10-07',
      quantity: '800',
      unitPrice: '8.05',
    },
    evidence: [
      { id: 'sp-1', quantity: '2500', unitCost: '3.47', totalCost: '8675' },
      { id: 'sp-2', quantity: '800', unitCost: '3.47', totalCost: '2776' },
    ],
    quotePrice: '6.72',
    expected: {
      remainingCost: '8675',
      averageCost: '3.47',
      consumedCost: '2776',
      realizedGain: '3664',
      marketValue: '16800',
      unrealized: '8125',
    },
  },
];

function evidenceRows(spec: AssetSpec) {
  return spec.evidence.map((row) => ({
    id: row.id,
    evidenceType: 'BROKERAGE_NOTE',
    source: 'MANUAL_CONFIRMED',
    quantityCovered: row.quantity,
    unitCost: row.unitCost,
    totalCost: row.totalCost,
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    evidenceDate: null,
    status: 'VERIFIED',
    sourceReference: 'app',
    notes: null,
    version: 2,
    confirmedBy: 'owner',
    confirmedAt: '2026-11-18T13:40:31.972Z',
    supersedesId: null,
  }));
}

function transactionFixture(spec: AssetSpec): {
  transfer: Transaction;
  sell: Transaction;
} {
  const note = `Importado de relatorio-consolidado-anual-2025.xlsx; ${spec.ticker}`;
  const transfer = TransactionFactory.createTransfer({
    id: spec.transactionId,
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_ID,
    assetId: spec.assetId,
    type: 'TRANSFER_IN',
    quantity: spec.quantity,
    currency: 'BRL',
    tradeDate: '2025-12-31',
    source: 'B3',
    provider: 'B3',
    notes: note,
    createdAt: new Date('2026-11-06T17:39:02.394Z'),
  });
  const sell = TransactionFactory.createSell({
    id: spec.sale.id,
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_ID,
    assetId: spec.assetId,
    quantity: spec.sale.quantity,
    unitPrice: spec.sale.unitPrice,
    currency: 'BRL',
    tradeDate: spec.sale.date,
    source: 'B3',
    provider: 'B3',
    createdAt: new Date(`${spec.sale.date}T12:00:00.000Z`),
  });
  return { transfer, sell };
}

function recordFixture(spec: AssetSpec) {
  const { transfer } = transactionFixture(spec);
  const evidence = evidenceRows(spec);
  return deriveTransferEvidence({
    transactionId: String(transfer.id),
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_ID,
    accountName: 'Custódia Principal',
    institutionId: '00000000-0000-4000-8000-000000000004',
    institutionName: 'B3 / Corretora Principal',
    institutionType: 'BROKER',
    assetId: spec.assetId,
    ticker: spec.ticker,
    assetName: spec.name,
    assetType: 'STOCK',
    exchange: 'BVMF',
    currency: 'BRL' as Currency,
    tradeDate: '2025-12-31',
    settlementDate: null,
    quantity: spec.quantity,
    source: String(transfer.source),
    provider: transfer.provider ?? null,
    externalId: null,
    notes: transfer.notes ?? null,
    createdAt: transfer.createdAt.toISOString(),
    currentAccountQuantity: (
      Quantity.from(spec.quantity).subtract(Quantity.from(spec.sale.quantity))
    ).value,
    currentPortfolioQuantity: (
      Quantity.from(spec.quantity).subtract(Quantity.from(spec.sale.quantity))
    ).value,
    currentTotalCost: null,
    currentAverageCost: null,
    currentCostBasisStatus: 'INCOMPLETE',
    totalAcquisitionQuantity: spec.quantity,
    transferAcquisitionSharePercent: '100',
    appliedTransferStatus: 'UNMATCHED_IN',
    appliedTransferCarriedCost: null,
    appliedTransferCostBasisStatus: 'INCOMPLETE',
    priorBrokerReference: null,
    evidence,
    impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
    affectedPresets: ALL_PRESETS,
  });
}

function stateOf(
  state: ReturnType<typeof replayPortfolio>['state'],
  spec: AssetSpec,
): PreviewPositionState {
  const position = state.assets.get(spec.assetId)!;
  const applied = state.appliedTransfers.find(
    (row) => String(row.transactionId) === spec.transactionId,
  );
  const disposals: PreviewRealizedDisposal[] = state.realizedDisposals
    .filter((row) => String(row.assetId) === spec.assetId)
    .map((row) => ({
      transactionId: String(row.transactionId),
      tradeDate: row.tradeDate.toString(),
      quantity: row.quantity.value,
      unitPrice: row.unitPrice.amount,
      status: row.status,
      costBasisRemoved: row.costBasisRemoved?.amount ?? null,
      realizedGainLoss: row.realizedGainLoss?.amount ?? null,
      realizedReturnPercentage: row.realizedReturnPercentage?.value ?? null,
    }));
  return {
    quantity: position.quantity.value,
    totalCost: position.totalCost?.amount ?? null,
    averageCost: position.averageCost?.amount ?? null,
    costBasisStatus: position.costBasisStatus,
    appliedTransferStatus: applied?.status ?? null,
    carriedCost: applied?.carriedCost?.amount ?? null,
    realizedDisposals: disposals,
  };
}

function valuationOf(
  spec: AssetSpec,
  state: PreviewPositionState,
  quote: ValuationQuote | null,
) {
  const input: PositionValuationInput = {
    assetId: spec.assetId,
    accountId: null,
    ticker: spec.ticker,
    assetType: 'STOCK',
    quantity: state.quantity,
    currency: 'BRL' as Currency,
    totalCost: state.totalCost,
    averageCost: state.averageCost,
    costBasisStatus: state.costBasisStatus,
  };
  const result = valuePortfolio({
    portfolioId: PORTFOLIO_ID,
    positions: [input],
    accountPositions: new Map(),
    quotes: quote ? new Map([[spec.assetId, quote]]) : new Map(),
  });
  return result.positions[0]!;
}

function quoteOf(spec: AssetSpec, price = spec.quotePrice): ValuationQuote {
  return {
    assetId: spec.assetId,
    price,
    currency: 'BRL' as Currency,
    asOf: '2026-11-25',
    receivedAt: '2026-11-25T17:38:49.388Z',
    source: 'BRAPI',
    status: 'EOD',
    freshness: 'FRESH',
    providerSymbol: spec.ticker,
  };
}

function previewQuoteOf(spec: AssetSpec, price = spec.quotePrice): PreviewQuote {
  return {
    assetId: spec.assetId,
    price,
    currency: 'BRL',
    asOf: '2026-11-25',
    receivedAt: '2026-11-25T17:38:49.388Z',
    source: 'BRAPI',
    status: 'EOD',
    freshness: 'FRESH',
    providerSymbol: spec.ticker,
  };
}

function gapFixture(
  overrides: Partial<PerformanceEvidenceGap> & Pick<PerformanceEvidenceGap, 'id'>,
): PerformanceEvidenceGap {
  return {
    id: overrides.id,
    scope: 'ASSET',
    code: 'TRANSFER_IN_COST_INCOMPLETE',
    severity: 'WARNING',
    status: 'EVIDENCE_PENDING',
    titleKey: 'GAP.TITLE',
    descriptionKey: 'GAP.DESCRIPTION',
    recommendedActionKey: 'GAP.ACTION',
    fromDate: '2025-12-31',
    toDate: null,
    ongoing: false,
    affectedAssetIds: [],
    affectedTickers: [],
    impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
    affectedPresets: ALL_PRESETS,
    evidencePresent: [{ type: 'TRANSFER_RECORD', labelKey: 'EVIDENCE.TRANSFER_RECORD' }],
    evidenceMissing: [
      { type: 'PRIMARY_BROKER_DOCUMENT', labelKey: 'EVIDENCE.PRIMARY_BROKER_DOCUMENT' },
    ],
    traceIds: [overrides.id],
    ...overrides,
  };
}

function gapsFixture(spec: AssetSpec): PerformanceEvidenceGap[] {
  const record = recordFixture(spec);
  return [
    gapFixture({
      id: record.gapId,
      affectedAssetIds: [spec.assetId],
      affectedTickers: [spec.ticker],
      traceIds: record.traceIds,
    }),
    gapFixture({
      id: 'evg_cash',
      scope: 'PORTFOLIO',
      code: 'MISSING_EXTERNAL_CASH_FLOWS',
      status: 'OPEN',
      affectedPresets: ['3M', '6M', 'YTD', '1Y', 'INCEPTION'],
      impactedMetrics: ['TWR', 'XIRR', 'SERIES'],
      traceIds: ['evg_cash'],
    }),
    gapFixture({
      id: 'evg_quote',
      code: 'MISSING_QUOTE_HISTORY',
      status: 'OPEN',
      affectedTickers: ['MALL11'],
      impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION'],
      traceIds: ['evg_quote'],
    }),
    gapFixture({
      id: 'evg_corporate',
      code: 'CORPORATE_ACTION_GAP',
      affectedTickers: ['IRBR3'],
      traceIds: ['evg_corporate'],
    }),
    gapFixture({
      id: 'evg_coverage',
      scope: 'PERIOD',
      code: 'PARTIAL_VALUATION_COVERAGE',
      status: 'OPEN',
      affectedPresets: ['1M'],
      impactedMetrics: ['SERIES', 'INITIAL_POSITION'],
      traceIds: ['evg_coverage'],
    }),
    gapFixture({
      id: 'evg_opening',
      scope: 'PORTFOLIO',
      code: 'UNKNOWN_OPENING_CAPITAL',
      status: 'OPEN',
      affectedPresets: ['INCEPTION'],
      impactedMetrics: ['TWR', 'INITIAL_POSITION', 'COST'],
      traceIds: ['evg_opening'],
    }),
  ];
}

function buildPreview(spec: AssetSpec, quotePrice?: string) {
  const { transfer, sell } = transactionFixture(spec);
  const record = recordFixture(spec);
  const transactions = [transfer, sell];
  const before = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions });
  const projectedLedger = buildProjectedTransferLedger({
    portfolioId: PORTFOLIO_ID,
    transfer: transfer as never,
    evidence: record.evidence.verifiedRecords,
    transactions,
  });
  const projected = replayPortfolio({
    portfolioId: PORTFOLIO_ID,
    transactions: projectedLedger.transactions,
  });
  const beforeState = stateOf(before.state, spec);
  const projectedState = stateOf(projected.state, spec);
  const quote = quoteOf(spec, quotePrice);
  const previewQuote = previewQuoteOf(spec, quotePrice);
  const valuationBefore = valuationOf(spec, beforeState, quote);
  const valuationAfter = valuationOf(spec, projectedState, quote);
  const gaps = gapsFixture(spec);
  const fingerprint = computePreviewLedgerFingerprint({
    portfolioId: PORTFOLIO_ID,
    gapId: record.gapId,
    assetId: spec.assetId,
    transferId: spec.transactionId,
    transactions,
    evidence: record.evidence.verifiedRecords,
    before: beforeState,
    quote: previewQuote,
    gaps,
  });
  const preview = buildTransferCostPreview({
    generatedAt: '2026-11-25T17:00:00.000Z',
    record,
    verifiedEvidence: record.evidence.verifiedRecords,
    before: beforeState,
    projected: projectedState,
    valuationBefore,
    valuationAfter,
    quote: previewQuote,
    gaps,
    expectedLedgerFingerprint: fingerprint,
  });
  return {
    record,
    beforeState,
    projectedState,
    projectedLedger,
    valuationBefore,
    valuationAfter,
    gaps,
    fingerprint,
    preview,
    transactions,
  };
}

describe('APP-23D-R3B-R1: transfer cost reconstruction preview', () => {
  for (const spec of SPECS) {
    it(`${spec.ticker}: projects the exact declared cost with canonical sale consumption`, () => {
      const fixture = buildPreview(spec);
      const { beforeState, projectedState, preview } = fixture;

      expect(beforeState.quantity).toBe(
        Quantity.from(spec.quantity).subtract(Quantity.from(spec.sale.quantity)).value,
      );
      expect(beforeState.totalCost).toBeNull();
      expect(beforeState.averageCost).toBeNull();
      expect(beforeState.costBasisStatus).toBe('INCOMPLETE');
      expect(projectedState.quantity).toBe(beforeState.quantity);
      expect(projectedState.totalCost).toBe(spec.expected.remainingCost);
      expect(projectedState.averageCost).toBe(spec.expected.averageCost);
      expect(projectedState.costBasisStatus).toBe('KNOWN');
      expect(projectedState.appliedTransferStatus).toBe('MATCHED');
      expect(projectedState.carriedCost).toBe(
        Money.from(spec.expected.remainingCost, 'BRL' as Currency)
          .add(Money.from(spec.expected.consumedCost, 'BRL' as Currency))
          .amount,
      );

      expect(preview.evidence.strength).toBe('OWNER_DECLARATION_ONLY');
      expect(preview.evidence.internalStatus).toBe('VERIFIED');
      expect(preview.evidence.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
      expect(preview.evidence.coveragePercent).toBe('100');
      expect(preview.evidence.coveredQuantity).toBe(spec.quantity);
      expect(preview.costProjection.projectedRemainingCost).toBe(
        spec.expected.remainingCost,
      );
      expect(preview.costProjection.projectedAverageCost).toBe(
        spec.expected.averageCost,
      );
      expect(preview.costProjection.projectedCostConsumedBySales).toBe(
        spec.expected.consumedCost,
      );
      expect(preview.costProjection.quantityInvariant).toBe(true);
      expect(preview.costProjection.marketValueInvariant).toBe(true);
      expect(preview.persistenceAllowed).toBe(false);

      expect(preview.realizedImpact.hasPriorSales).toBe(true);
      expect(preview.realizedImpact.sales).toHaveLength(1);
      expect(preview.realizedImpact.sales[0]!.before.status).toBe('INCOMPLETE');
      expect(preview.realizedImpact.sales[0]!.before.costBasisRemoved).toBeNull();
      expect(preview.realizedImpact.sales[0]!.after.status).toBe('KNOWN');
      expect(preview.realizedImpact.sales[0]!.after.costBasisRemoved).toBe(
        spec.expected.consumedCost,
      );
      expect(preview.realizedImpact.sales[0]!.after.realizedGainLoss).toBe(
        spec.expected.realizedGain,
      );

      expect(preview.projectedAfter.marketValue?.amount).toBe(spec.expected.marketValue);
      expect(preview.before.marketValue?.amount).toBe(spec.expected.marketValue);
      expect(preview.before.unrealizedGainLoss).toBeNull();
      expect(preview.projectedAfter.unrealizedGainLoss?.amount).toBe(
        spec.expected.unrealized,
      );
    });
  }

  it('keeps quantity and market value invariant for the same quote snapshot', () => {
    for (const spec of SPECS) {
      const fixture = buildPreview(spec);
      expect(fixture.preview.before.quantity).toBe(
        fixture.preview.projectedAfter.quantity,
      );
      expect(fixture.preview.before.marketValue).toEqual(
        fixture.preview.projectedAfter.marketValue,
      );
      expect(fixture.preview.costProjection.quantityInvariant).toBe(true);
      expect(fixture.preview.costProjection.marketValueInvariant).toBe(true);
    }
  });

  it('never lets market price alter the projected cost', () => {
    const low = buildPreview(SPECS[0]!, '13.05');
    const high = buildPreview(SPECS[0]!, '99.99');
    expect(low.preview.costProjection.projectedRemainingCost).toBe('8084.3632');
    expect(high.preview.costProjection.projectedRemainingCost).toBe('8084.3632');
    expect(low.preview.costProjection.projectedCostConsumedBySales).toBe('1616');
    expect(high.preview.costProjection.projectedCostConsumedBySales).toBe('1616');
    expect(low.preview.projectedAfter.marketValue?.amount).not.toBe(
      high.preview.projectedAfter.marketValue?.amount,
    );
  });

  it('projects the transfer-related gap as resolvable while preserving the other gaps', () => {
    const fixture = buildPreview(SPECS[0]!);
    const confidence = fixture.preview.confidenceImpact;
    expect(confidence.transferGapResolvable).toBe(true);
    expect(confidence.resolvedGapIds).toContain(fixture.record.gapId);
    expect(confidence.remainingGapCount).toBe(fixture.gaps.length - 1);
    expect(confidence.remainingGapIds).not.toContain(fixture.record.gapId);
    expect(confidence.before.twr).toBe('PARTIAL');
    expect(confidence.projected.twr).toBe('PARTIAL');
    expect(confidence.before.costAsset).toBe('INCOMPLETE');
    expect(confidence.projected.costAsset).toBe('KNOWN');
    expect(confidence.before.costPortfolio).toBe('PARTIAL');
    expect(confidence.projected.costPortfolio).toBe('PARTIAL');
    expect(confidence.gapStatusBefore).toBe('EVIDENCE_PENDING');
    expect(confidence.gapStatusAfter).toBe('EVIDENCE_PENDING');
    expect(confidence.falseComplete).toBe(false);
    for (const preset of confidence.presetImpact) {
      expect(preset.transferGapRemoved).toBe(true);
      expect(preset.remainingGapCount).toBeGreaterThan(0);
      expect(preset.projectedOverall).toBe('PARTIAL');
    }
    expect(fixture.preview.performanceImpact.twrValueRecalculated).toBe(false);
    expect(fixture.preview.performanceImpact.twrValueUnchanged).toBe(true);
  });

  it('keeps the owner declaration and primary-document gap explicit', () => {
    const fixture = buildPreview(SPECS[0]!);
    expect(fixture.preview.evidence.strength).toBe('OWNER_DECLARATION_ONLY');
    expect(fixture.preview.evidence.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(fixture.preview.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining([
        'OWNER_DECLARATION_ONLY',
        'PRIMARY_DOCUMENT_MISSING',
        'NO_WRITE',
        'PRIOR_SALES_AFFECTED',
        'OTHER_GAPS_REMAIN',
      ]),
    );
    expect(fixture.preview.taxImpact.priorSalesAffected).toBe(true);
    expect(fixture.preview.taxImpact.officialReassessment).toBe(false);
  });

  it('fails closed when declared coverage does not equal the transferred quantity', () => {
    const spec = SPECS[0]!;
    const { transfer, sell } = transactionFixture(spec);
    const record = recordFixture(spec);
    const partialEvidence = record.evidence.verifiedRecords.map((row, index) =>
      index === 0 ? { ...row, quantityCovered: '900' } : row,
    );
    expect(() =>
      buildProjectedTransferLedger({
        portfolioId: PORTFOLIO_ID,
        transfer: transfer as never,
        evidence: partialEvidence,
        transactions: [transfer, sell],
      }),
    ).toThrow(TransferCostPreviewFailure);
    try {
      buildProjectedTransferLedger({
        portfolioId: PORTFOLIO_ID,
        transfer: transfer as never,
        evidence: partialEvidence,
        transactions: [transfer, sell],
      });
    } catch (error) {
      expect(error).toBeInstanceOf(TransferCostPreviewFailure);
      expect((error as TransferCostPreviewFailure).code).toBe('PREVIEW.COVERAGE_MISMATCH');
    }
  });

  it('is deterministic and invalidates the fingerprint on ledger/evidence changes', () => {
    const fixture = buildPreview(SPECS[0]!);
    const base = {
      portfolioId: PORTFOLIO_ID,
      gapId: fixture.record.gapId,
      assetId: SPECS[0]!.assetId,
      transferId: SPECS[0]!.transactionId,
      transactions: fixture.transactions,
      evidence: fixture.record.evidence.verifiedRecords,
      before: fixture.beforeState,
      quote: previewQuoteOf(SPECS[0]!),
      gaps: fixture.gaps,
    };
    const first = computePreviewLedgerFingerprint(base);
    const second = computePreviewLedgerFingerprint(base);
    expect(first).toBe(second);
    expect(fixture.fingerprint).toBe(first);

    const changedEvidence = computePreviewLedgerFingerprint({
      ...base,
      evidence: base.evidence.map((row, index) =>
        index === 0 ? { ...row, totalCost: '8080.01' } : row,
      ),
    });
    expect(changedEvidence).not.toBe(first);

    const changedSale = computePreviewLedgerFingerprint({
      ...base,
      transactions: [
        fixture.transactions[0]!,
        TransactionFactory.createSell({
          id: SPECS[0]!.sale.id,
          portfolioId: PORTFOLIO_ID,
          accountId: ACCOUNT_ID,
          assetId: SPECS[0]!.assetId,
          quantity: '201',
          unitPrice: SPECS[0]!.sale.unitPrice,
          currency: 'BRL',
          tradeDate: SPECS[0]!.sale.date,
          source: 'B3',
          provider: 'B3',
          createdAt: new Date(`${SPECS[0]!.sale.date}T12:00:00.000Z`),
        }),
      ],
    });
    expect(changedSale).not.toBe(first);

    const changedQuote = computePreviewLedgerFingerprint({
      ...base,
      quote: previewQuoteOf(SPECS[0]!, '13.06'),
    });
    expect(changedQuote).not.toBe(first);
  });
});
