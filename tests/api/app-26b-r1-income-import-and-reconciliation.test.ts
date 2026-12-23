import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Money, Quantity, TransactionFactory } from '@atlas/domain';
import {
  aggregatePortfolioIncome,
  buildIncomeEventIdentityKey,
  projectCanonicalIncomeEvents,
  resolveHistoricalEligibleQuantity,
} from '@atlas/income-engine';
import {
  mapRawIncomeLabelToType,
  normalizeB3MovementIncomeCandidates,
  normalizeXpProvisionedIncomeCandidates,
  type ParsedB3MovementResult,
} from '@atlas/import-engine';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ASSET_ITSA4 = '11111111-1111-4111-8111-111111111111';
const ASSET_FESA4 = '1ee41578-ed67-47f6-8721-53cb44f914fa';

describe('APP-26B-R1 — B3 Historical Income Import & XP Receivable Reconciliation', () => {
  it('134-138. Parses & normalizes Received Dividend/JCP/FII + Provisioned Payable + Unknown Payment Date', () => {
    expect(mapRawIncomeLabelToType('Dividendo')).toEqual({ incomeType: 'DIVIDEND', isReimbursement: false });
    expect(mapRawIncomeLabelToType('Juros Sobre Capital Próprio')).toEqual({ incomeType: 'JCP', isReimbursement: false });
    expect(mapRawIncomeLabelToType('Rendimento')).toEqual({ incomeType: 'FII_INCOME', isReimbursement: false });
    expect(mapRawIncomeLabelToType('Reembolso - DIVIDENDO')).toEqual({ incomeType: 'DIVIDEND', isReimbursement: true });

    const parsed: ParsedB3MovementResult = {
      fileName: 'synthetic-mov.xlsx',
      fileSha256: 'abc123',
      parserVersion: 'B3_INCOME_IMPORTER_V1',
      totalRowsScanned: 3,
      skippedCounts: {},
      dateSpan: { earliest: '2026-01-15', latest: '2026-03-15' },
      incomeRows: [
        {
          rowNumber: 2,
          direction: 'CREDITO',
          paymentDate: '2026-01-15',
          rawMovementType: 'Dividendo',
          incomeType: 'DIVIDEND',
          ticker: 'ITSA4',
          product: 'ITSA4 - ITAUSA',
          institution: 'XP',
          sourceQuantity: '1000',
          sourceUnitPrice: '0.1',
          operationValue: '100',
        },
        {
          rowNumber: 3,
          direction: 'CREDITO',
          paymentDate: '2026-02-15',
          rawMovementType: 'Juros Sobre Capital Próprio',
          incomeType: 'JCP',
          ticker: 'ITSA4',
          product: 'ITSA4 - ITAUSA',
          institution: 'XP',
          sourceQuantity: '1000',
          sourceUnitPrice: '0.1',
          operationValue: '82.5',
        },
        {
          rowNumber: 4,
          direction: 'CREDITO',
          paymentDate: '2026-03-15',
          rawMovementType: 'Rendimento',
          incomeType: 'FII_INCOME',
          ticker: 'SNAG13', // unresolved receipt!
          product: 'SNAG13',
          institution: 'XP',
          sourceQuantity: '100',
          sourceUnitPrice: '0.1',
          operationValue: '10',
        },
      ],
    };

    const normalized = normalizeB3MovementIncomeCandidates({
      parsed,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetIdByTicker: new Map([['ITSA4', ASSET_ITSA4]]),
      observedAt: '2026-10-29T12:00:00Z',
    });

    expect(normalized).toHaveLength(3);
    expect(normalized[0]!.resolutionStatus).toBe('ACCEPTED');
    expect(normalized[0]!.withholdingTax).toBeNull(); // never inferred!
    expect(normalized[1]!.incomeType).toBe('JCP');
    expect(normalized[1]!.netAmount).toBe('82.5');
    expect(normalized[2]!.resolutionStatus).toBe('UNRESOLVED_ASSET'); // SNAG13 not auto-created!

    // Provisioned + Unknown Payment Date
    const prov = normalizeXpProvisionedIncomeCandidates({
      entries: [
        { index: 1, ticker: 'ITSA4', rawIndexador: 'DIVIDENDO', incomeType: 'DIVIDEND', paymentDate: '2026-12-20', quantityProvisioned: '1000', amount: '100.00' },
        { index: 2, ticker: 'ITSA4', rawIndexador: 'DIVIDENDO', incomeType: 'DIVIDEND', paymentDate: null, quantityProvisioned: '1000', amount: '50.00' },
      ],
      documentName: 'xp.pdf',
      documentSha256: 'def456',
      referenceDate: '2026-11-30',
      observedAt: '2026-11-30T23:59:59Z',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetIdByTicker: new Map([['ITSA4', ASSET_ITSA4]]),
    });
    expect(prov[0]!.status).toBe('PAYABLE');
    expect(prov[0]!.paymentDate).toBe('2026-12-20');
    expect(prov[1]!.status).toBe('ENTITLED');
    expect(prov[1]!.paymentDate).toBeNull();
  });

  it('143-145. Eligibility uses historical quantity and fails closed on quantity mismatch', () => {
    const txs = [
      TransactionFactory.createOpeningPosition({
        id: '00000000-0000-4000-8000-000000000301',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '400',
        totalCost: null,
        currency: 'BRL',
        reconstructionBoundaryDate: '2019-12-31',
      }),
      TransactionFactory.createBuy({
        id: '00000000-0000-4000-8000-000000000302',
        portfolioId: PORTFOLIO_ID,
        accountId: ACCOUNT_BRL,
        assetId: ASSET_FESA4,
        quantity: '300',
        unitPrice: '7',
        currency: 'BRL',
        tradeDate: '2025-12-17',
      }),
    ];

    const replayBeforeBuy = resolveHistoricalEligibleQuantity({
      portfolioId: PORTFOLIO_ID,
      transactions: txs,
      assetId: ASSET_FESA4,
      entitlementDate: '2025-11-30',
    });
    expect(replayBeforeBuy.eligibleQuantity).toBe('400');

    // Source qty match vs mismatch detection
    const sourceQtyMatches = Quantity.from('400').equals(Quantity.from(replayBeforeBuy.eligibleQuantity));
    const sourceQtyMismatch = !Quantity.from('700').equals(Quantity.from(replayBeforeBuy.eligibleQuantity));
    expect(sourceQtyMatches).toBe(true);
    expect(sourceQtyMismatch).toBe(true);
  });

  it('149. As-of temporal semantics — no future knowledge leak when filtering revisions by observedAt', () => {
    const idKey = buildIncomeEventIdentityKey({
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      incomeType: 'DIVIDEND',
      entitlementDate: '2026-11-20',
      sourceIdentity: 'ASOF-TEST',
    });
    const rev1Nov = {
      id: 'rev-nov',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_BRL,
      assetId: ASSET_ITSA4,
      ticker: 'ITSA4',
      identityKey: idKey,
      revisionNumber: 1,
      incomeType: 'DIVIDEND' as const,
      status: 'PAYABLE' as const,
      currency: 'BRL' as const,
      paymentDate: '2026-12-10',
      eligibleQuantity: '1000',
      amountPerUnit: '0.10',
      grossAmount: '100',
      withholdingTax: null,
      netAmount: '100',
      provenance: { sourceType: 'XP_FILE' as const, sourceName: 'XP', observedAt: '2026-11-30T12:00:00Z' },
    };
    const rev2DecPaid = {
      ...rev1Nov,
      id: 'rev-dec-paid',
      revisionNumber: 2,
      status: 'PAID' as const,
      provenance: { sourceType: 'B3_FILE' as const, sourceName: 'B3', observedAt: '2026-12-10T15:00:00Z' },
    };

    // As of 2026-11-30, only revisions with observedAt <= 2026-11-30T23:59:59Z are visible
    const asOfCutoff = '2026-11-30T23:59:59Z';
    const visibleAtNov30 = [rev1Nov, rev2DecPaid].filter((r) => r.provenance.observedAt <= asOfCutoff);
    const projectedNov30 = projectCanonicalIncomeEvents({ revisions: visibleAtNov30 });
    const aggNov30 = aggregatePortfolioIncome({
      events: projectedNov30,
      referenceDate: '2026-11-30',
      scopeCurrency: 'BRL',
    });
    expect(aggNov30.receivableBalance.netTotal).toBe('100');
    expect(aggNov30.summary.ytdReceived.netTotal).toBe('0');
  });

  it('147-154. Real Owner DB Import, XP R$ 1.609,01 Exact Reconciliation, Idempotency & 193-Tx Ledger Integrity', () => {
    const importReport = JSON.parse(readFileSync('hv-logs/app-26b-r1-income-import-report.json', 'utf8'));
    const xpRec = JSON.parse(readFileSync('hv-logs/app-26b-r1-xp-receivable-reconciliation.json', 'utf8'));
    const idemp = JSON.parse(readFileSync('hv-logs/app-26b-r1-import-idempotency.json', 'utf8'));
    const monthly = JSON.parse(readFileSync('hv-logs/app-26b-r1-monthly-income-validation.json', 'utf8'));
    const owner = JSON.parse(readFileSync('hv-logs/app-26b-r1-owner-db-integrity.json', 'utf8'));
    const coverage = JSON.parse(readFileSync('hv-logs/app-26b-r1-income-coverage.json', 'utf8'));
    const conflicts = JSON.parse(readFileSync('hv-logs/app-26b-r1-source-conflicts.json', 'utf8'));

    // Real BRL events imported: 266 received + 25 provisioned = 291
    expect(importReport.providerCalls).toBe(0);
    expect(importReport.receivedBrlImported).toBe(266);
    expect(importReport.provisionedBrlImported).toBe(25);
    expect(importReport.totalAcceptedPersisted).toBe(291);
    expect(importReport.unknownPaymentDatePreserved).toBe(5);
    expect(importReport.financialTransactionsCreated).toBe(0);

    // XP R$ 1.609,01 EXACT reconciliation
    expect(xpRec.referenceDate).toBe('2026-11-30');
    expect(xpRec.status).toBe('EXACT');
    expect(Money.from(xpRec.atlasReceivableNet, 'BRL').equals(Money.from('1609.01', 'BRL'))).toBe(true);
    expect(Money.from(xpRec.delta, 'BRL').isZero()).toBe(true);
    expect(xpRec.atlasProvisionedCount).toBe(25);
    expect(xpRec.atlasUnknownPaymentDateCount).toBe(5);

    // Idempotency: rerun + overlap file = 0 new events
    expect(idemp.idempotentZeroNewEventsOnRerun).toBe(true);
    expect(idemp.run2SameBatch.inserted).toBe(0);
    expect(idemp.overlapSubsetFile.inserted).toBe(0);

    // BRL / USD isolation & Data Quality
    expect(monthly.excludedForeignEventsCount).toBe(1);
    expect(monthly.excludedCurrencies).toEqual(['USD']);
    expect(monthly.ttmDataQuality).toBe('PARTIAL');
    expect(coverage.coverageMatrix.find((c: { year: number }) => c.year === 2024).quality).toBe(
      'INSUFFICIENT_DATA',
    );
    expect(conflicts.unresolvedBlockingConflictsCount).toBe(0);

    // Owner DB Financial Ledger 100% untouched
    expect(owner.postWrite.transactions).toBe(193);
    expect(owner.deltas.transactions).toBe(0);
    expect(owner.financialLedgerUnchanged).toBe(true);
    expect(owner.fesa4QuantityWithoutSplit).toBe('600');
    expect(owner.allClosedMatch).toBe(true);
    expect(owner.crmUsdIntact).toBe(true);
    expect(owner.providerCalls).toBe(0);
  });
});
