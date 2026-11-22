import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AvenueStatementReconciliationSection } from '../../apps/atlas-app/src/features/imports/components/AvenueStatementReconciliationSection';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type {
  PreviewResponse,
  PreviewCandidate,
  AvenueStatementReconciliationResult,
} from '../../apps/atlas-app/src/features/imports/types';

describe('APP-23C-R3B: Avenue Statement Read-Only Reconciliation Diagnostics UI', () => {
  const mockReconciliation: AvenueStatementReconciliationResult = {
    account: {
      label: '025847080',
      accountId: 'acc-avenue-usd-uuid',
      status: 'RESOLVED',
    },
    asOfDate: '2026-10-31',
    currency: 'USD',
    summary: {
      totalStatementPositions: 7,
      matched: 0,
      quantityMismatch: 1,
      statementOnly: 1,
      ledgerOnly: 0,
      unresolvedAssets: 5,
    },
    items: [
      {
        ticker: 'STNE',
        description: 'STONECO LTD. CL A',
        assetId: 'asset-stne-uuid',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '5.13513',
        ledgerQuantity: '2.53778',
        deltaQuantity: '2.59735',
        statementPrice: '7.75',
        statementMarketValue: '39.80',
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
      },
      {
        ticker: 'CRM',
        description: 'SALESFORCE INC',
        assetId: 'asset-crm-uuid',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '0.9173',
        ledgerQuantity: '0',
        deltaQuantity: '0.9173',
        statementPrice: '229.17',
        statementMarketValue: '210.22',
        status: 'STATEMENT_POSITION_ONLY',
        reason: 'NO_LEDGER_HISTORY',
      },
      {
        ticker: 'XP',
        description: 'XP INC. CLASS A COMMON SHARES',
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: '23.3454',
        ledgerQuantity: null,
        deltaQuantity: '23.3454',
        statementPrice: '14.29',
        statementMarketValue: '333.61',
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
      },
      {
        ticker: 'BRKB',
        description: 'BERKSHIRE HATHAWAY INC. CL B',
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: '0.9432',
        ledgerQuantity: null,
        deltaQuantity: '0.9432',
        statementPrice: '542.49',
        statementMarketValue: '511.68',
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
      },
      {
        ticker: 'JNJ',
        description: 'JOHNSON & JOHNSON',
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: '1.2541',
        ledgerQuantity: null,
        deltaQuantity: '1.2541',
        statementPrice: '158.42',
        statementMarketValue: '198.67',
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
      },
      {
        ticker: 'GOOGL',
        description: 'ALPHABET INC. CL A',
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: '2.1054',
        ledgerQuantity: null,
        deltaQuantity: '2.1054',
        statementPrice: '172.65',
        statementMarketValue: '363.50',
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
      },
      {
        ticker: 'DIS',
        description: 'WALT DISNEY CO',
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: '3.5512',
        ledgerQuantity: null,
        deltaQuantity: '3.5512',
        statementPrice: '95.61',
        statementMarketValue: '339.53',
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
      },
    ],
    cash: {
      statementTotalCash: '1.67',
      currency: 'USD',
      components: [
        { description: 'JP Morgan Bank DDA', amount: '0.00' },
        { description: 'JP Morgan U.S Government Money Market', amount: '1.67' },
        { description: 'Apex Clearing', amount: '0.00' },
        { description: 'Velocity Clearing', amount: '0.00' },
      ],
      ledgerCash: null,
      status: 'CASH_HISTORY_INCOMPLETE',
      reason: 'LEDGER_CASH_UNAVAILABLE',
      notes:
        'O livro-razão do Atlas ainda não possui histórico de depósitos, retiradas ou câmbio para esta conta Avenue.',
    },
  };

  const duplicateCrmCandidate: PreviewCandidate = {
    rowNumber: 1,
    tradeDate: '2026-09-10',
    ticker: 'CRM',
    operation: 'DIVIDEND',
    rawOperation: 'DIVIDEND',
    quantity: '0',
    unitPrice: '0',
    fees: '0.00',
    amount: '0.40',
    taxes: '0.12',
    withholding: '0.12',
    netAmount: '0.28',
    currency: 'USD',
    accountLabel: '025847080',
    brokerLabel: 'Avenue Securities LLC',
    normalizedInstitution: 'AVENUE',
    externalId: 'AVENUE-DIV-025847080-2026-09-10-CRM',
    status: 'DUPLICATE',
    issues: [{ code: 'EXACT_DUPLICATE', message: 'Operação já existe no livro-razão e será ignorada' }],
    assetId: 'asset-crm-uuid',
    assetResolution: 'RESOLVED',
    accountId: 'acc-avenue-usd-uuid',
    accountResolution: 'RESOLVED',
    exchange: 'NYSE',
    duplicate: 'EXACT_DUPLICATE',
    provider: 'Avenue',
    custodyInstitutionCode: 'AVENUE',
    custodyLabel: 'Avenue Securities LLC',
    custodyStatus: 'RESOLVED',
  };

  const mockPreviewResponse: PreviewResponse = {
    sourceType: 'AVENUE_PDF',
    provider: 'Avenue',
    fileName: 'Stmt_20261031.pdf',
    runId: 'test-run-123',
    detectedLayout: 'AVENUE_INVESTMENT_STATEMENT',
    detectedName: 'Avenue Securities — Investment Account Statement',
    candidates: [duplicateCrmCandidate],
    notices: [],
    custodySummary: [],
    custodyWarnings: [],
    summary: {
      totalRows: 1,
      ready: 0,
      duplicates: 1,
      needsReview: 0,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
    avenueStatement: {
      accountNumber: '025847080',
      statementPeriod: {
        raw: 'October 1, 2026 - October 31, 2026',
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        formatted: '01/10/2026 a 31/10/2026',
      },
      summaryTotals: {
        closingCash: '1.67',
        closingSecuritiesValue: '1997.01',
        closingTotalEquity: '1998.68',
        taxableDividends: '0.40',
        nonResidentTaxPaid: '0.12',
        netAccountBalance: '1998.68',
        totalCash: '1.67',
        securitiesValue: '1997.01',
        totalPricedPortfolio: '1998.68',
      },
      positions: mockReconciliation.items.map((item) => ({
        ticker: item.ticker,
        description: item.description ?? '',
        quantity: item.statementQuantity,
        price: item.statementPrice ?? '0',
        marketValue: item.statementMarketValue ?? '0',
      })),
      cashSnapshots: mockReconciliation.cash.components,
    },
    avenueReconciliation: mockReconciliation,
  };

  it('renders standalone AvenueStatementReconciliationSection with all diagnostic elements', () => {
    const html = renderToString(
      <AvenueStatementReconciliationSection reconciliation={mockReconciliation} />,
    );

    // Container
    expect(html).toContain('data-testid="avenue-reconciliation-section"');

    // Header & metadata
    expect(html).toContain('Conciliação de Custódia e Caixa (Avenue vs. Atlas)');
    expect(html).toContain('31/10/2026');
    expect(html).toContain('025847080');
    expect(html).toContain('Diagnóstico Somente Leitura');
    expect(html).toContain('Conta Vinculada');

    // Explanatory Banner
    expect(html).toContain('data-testid="avenue-reconciliation-banner"');
    expect(html).toContain('Este extrato mostra o estado de custódia em');
    expect(html).toContain('Diferenças não geram operações automaticamente.');

    // 5 Summary Cards
    expect(html).toContain('data-testid="avenue-reconciliation-summary-cards"');
    expect(html).toContain('Total no Extrato');
    expect(html).toContain('Conciliadas');
    expect(html).toContain('Qtd Divergente');
    expect(html).toContain('Apenas Extrato / Não Cat.');
    expect(html).toContain('Caixa Conciliado');

    // Positions Diagnostic Table
    expect(html).toContain('data-testid="avenue-reconciliation-positions-table"');
    expect(html).toContain('data-testid="reconciliation-row-STNE"');
    expect(html).toContain('Qtd Divergente');
    expect(html).toContain('Histórico incompleto');

    expect(html).toContain('data-testid="reconciliation-row-CRM"');
    expect(html).toContain('Apenas no Extrato');
    expect(html).toContain('Nenhuma operação de custódia registrada');

    expect(html).toContain('data-testid="reconciliation-row-XP"');
    expect(html).toContain('Não Catalogado');
    expect(html).toContain('Ativo não cadastrado no catálogo');

    // Cash Diagnostic Card
    expect(html).toContain('data-testid="avenue-reconciliation-cash-card"');
    expect(html).toContain('Diagnóstico de Conciliação de Caixa');
    expect(html).toContain('USD');
    expect(html).toContain('Histórico Incompleto');
    expect(html).toContain('JP Morgan Bank DDA');
    expect(html).toContain('JP Morgan U.S Government Money Market');
    expect(html).toContain('Apex Clearing');
    expect(html).toContain('Velocity Clearing');
    expect(html).toContain('O livro-razão do Atlas ainda não possui histórico');

    // Zero auto-fix action buttons
    expect(html).not.toContain('Criar compra');
    expect(html).not.toContain('Ajustar posição');
    expect(html).not.toContain('Importar saldo');
  });

  it('renders within ImportPreviewSection alongside Statement Snapshot and Candidate Rows in 3 distinct layers', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={mockPreviewResponse}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    // Layer 1: Statement snapshot
    expect(html).toContain('data-testid="avenue-statement-snapshots"');
    expect(html).toContain('Extrato Avenue — Posições e Caixa de Fechamento (Snapshot)');

    // Layer 2: Reconciliation section
    expect(html).toContain('data-testid="avenue-reconciliation-section"');
    expect(html).toContain('Conciliação de Custódia e Caixa (Avenue vs. Atlas)');

    // Layer 3: Candidates table with CRM dividend duplicate
    expect(html).toContain('CRM');
    expect(html).toContain('DIVIDEND');
    expect(html).toContain('Duplicada');
  });
});
