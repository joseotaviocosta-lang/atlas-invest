import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  deriveForeignPortfolioCompleteness,
  PORTFOLIO_COMPLETENESS_STATUS_LABELS,
  PORTFOLIO_COMPLETENESS_BADGE_VARIANTS,
  type ForeignPortfolioCompletenessViewModel,
  type ForeignReconciliationResponse,
} from '@atlas/ui';
import { ForeignPortfolioCompletenessCard } from '../../apps/atlas-app/src/features/portfolio/components/ForeignPortfolioCompletenessCard';
import * as hooks from '../../apps/atlas-app/src/features/imports/hooks';

// Mock react-router-dom
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('PROJECT ATLAS — APP-23C-R4A-R12: Foreign Portfolio Completeness & Documentation Status', () => {
  const mockCurrentBaselineReconciliation: ForeignReconciliationResponse = {
    account: {
      id: 'acc-avenue-usd-uuid',
      name: 'Avenue Securities LLC',
      label: 'Conta Internacional (Avenue)',
      currency: 'USD',
      status: 'RESOLVED',
    },
    asOfDate: '2026-10-31',
    summary: {
      totalStatementPositions: 7,
      matched: 5,
      quantityMismatch: 2,
      statementOnly: 0,
      ledgerOnly: 0,
      unresolvedAssets: 0,
    },
    items: [
      {
        assetId: 'asset-xp-uuid',
        ticker: 'XP',
        name: 'XP Inc. Class A',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '23.3454',
        ledgerQuantity: '14.0854',
        deltaQuantity: '9.2600',
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
        documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
        isSourceExhausted: true,
        processedEvidence: [
          {
            documentName: 'tcJan 08, 2021 Trade Confirm_33ff905a.pdf',
            documentType: 'Nota de Corretagem',
            date: '2021-01-08',
            eventsCount: 2,
            notes: 'Processado com sucesso e exaurido',
            isExhausted: true,
          },
        ],
        documentaryMessage:
          'Reconstrução parcial: custódia no extrato é 23.3454, mas o ledger possui apenas 14.0854 (faltam 9.2600).',
        recommendedUserAction: 'Aguardando notas de corretagem adicionais.',
      },
      {
        assetId: 'asset-dis-uuid',
        ticker: 'DIS',
        name: 'The Walt Disney Company',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '1.85561',
        ledgerQuantity: '0.56561',
        deltaQuantity: '1.29000',
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
        documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
        isSourceExhausted: true,
        processedEvidence: [
          {
            documentName: 'Doc_101579_CONFIRMATION..._bvYUjNLD.pdf',
            documentType: 'Nota de Corretagem',
            date: '2021-06-24',
            eventsCount: 1,
            notes: 'Processado com sucesso e exaurido',
            isExhausted: true,
          },
        ],
        documentaryMessage:
          'Reconstrução parcial: custódia no extrato é 1.85561, mas o ledger possui apenas 0.56561 (faltam 1.29000).',
        recommendedUserAction: 'Aguardando notas de corretagem adicionais.',
      },
      {
        assetId: 'asset-googl-uuid',
        ticker: 'GOOGL',
        name: 'Alphabet Inc. Class A',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '1.2502',
        ledgerQuantity: '1.2502',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'MATCHED',
        documentaryStatus: 'RECONCILED',
        isSourceExhausted: true,
        processedEvidence: [
          {
            documentName: 'Doc_101579_CONFIRMATION..._C7jhGhVn.pdf',
            documentType: 'Nota de Corretagem',
            date: '2021-06-10',
            eventsCount: 1,
            notes: 'Processado com sucesso e exaurido',
            isExhausted: true,
          },
          {
            documentName: 'Desdobramento de Ações (Split 20:1)',
            documentType: 'Ação Corporativa',
            date: '2022-07-18',
            eventsCount: 1,
            notes: 'Split 20:1 canônico homologado',
            isExhausted: true,
          },
        ],
        documentaryMessage:
          'Posição 100% conciliada com o extrato (compra histórica + desdobramento 20:1).',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-stne-uuid',
        ticker: 'STNE',
        name: 'StoneCo Ltd.',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '5.13513',
        ledgerQuantity: '5.13513',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'MATCHED',
        documentaryStatus: 'RECONCILED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Posição 100% conciliada com o extrato.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-brkb-uuid',
        ticker: 'BRKB',
        name: 'Berkshire Hathaway Inc.',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '0.9432',
        ledgerQuantity: '0.9432',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'MATCHED',
        documentaryStatus: 'RECONCILED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Posição 100% conciliada com o extrato.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-crm-uuid',
        ticker: 'CRM',
        name: 'Salesforce Inc.',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '0.9173',
        ledgerQuantity: '0.9173',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'MATCHED',
        documentaryStatus: 'RECONCILED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Posição 100% conciliada com o extrato.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-jnj-uuid',
        ticker: 'JNJ',
        name: 'Johnson & Johnson',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '1.2664',
        ledgerQuantity: '1.2664',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'MATCHED',
        documentaryStatus: 'RECONCILED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Posição 100% conciliada com o extrato.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
    ],
  };

  const createWrapper = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  describe('Pure Derivation Logic & Business Invariants', () => {
    it('Section 38: accurately classifies current baseline as PARTIAL with 5 reconciled and 2 incomplete', () => {
      const result = deriveForeignPortfolioCompleteness(mockCurrentBaselineReconciliation);

      expect(result.portfolioCompletenessStatus).toBe('PARTIAL');
      expect(result.statusLabel).toBe('Parcial');
      expect(result.statusBadgeVariant).toBe('warning');
      expect(result.totalForeignPositions).toBe(7);
      expect(result.reconciledPositions).toBe(5);
      expect(result.incompletePositions).toBe(2);
      expect(result.missingEvidencePositions).toBe(0);
      expect(result.unresolvedPositions).toBe(0);
      expect(result.progressText).toBe('5 de 7 posições reconciliadas');
      expect(result.summaryCopy).toBe(
        'A carteira internacional está parcialmente reconstruída. Existem 2 posições com histórico documental incompleto.',
      );
    });

    it('Section 39: classifies portfolio as COMPLETE when 7/7 positions are matched and zero gaps exist', () => {
      const allMatched: ForeignReconciliationResponse = {
        ...mockCurrentBaselineReconciliation,
        summary: {
          ...mockCurrentBaselineReconciliation.summary,
          matched: 7,
          quantityMismatch: 0,
        },
        items: mockCurrentBaselineReconciliation.items.map((i) => ({
          ...i,
          statementQuantity: i.statementQuantity,
          ledgerQuantity: i.statementQuantity,
          deltaQuantity: '0',
          status: 'MATCHED',
          reason: 'MATCHED',
          documentaryStatus: 'RECONCILED',
        })),
      };

      const result = deriveForeignPortfolioCompleteness(allMatched);

      expect(result.portfolioCompletenessStatus).toBe('COMPLETE');
      expect(result.statusLabel).toBe('Completa');
      expect(result.statusBadgeVariant).toBe('positive');
      expect(result.reconciledPositions).toBe(7);
      expect(result.incompletePositions).toBe(0);
      expect(result.progressText).toBe('7 de 7 posições reconciliadas');
      expect(result.summaryCopy).toContain('integralmente reconciliada');
    });

    it('Section 40: classifies portfolio as PARTIAL when 6 matched and 1 mismatch', () => {
      const oneMismatch: ForeignReconciliationResponse = {
        ...mockCurrentBaselineReconciliation,
        items: [
          mockCurrentBaselineReconciliation.items[0], // XP mismatch
          ...mockCurrentBaselineReconciliation.items.slice(2), // 5 matched
        ],
      };

      const result = deriveForeignPortfolioCompleteness(oneMismatch);

      expect(result.portfolioCompletenessStatus).toBe('PARTIAL');
      expect(result.totalForeignPositions).toBe(6);
      expect(result.reconciledPositions).toBe(5);
      expect(result.incompletePositions).toBe(1);
    });

    it('Section 41: classifies portfolio as PARTIAL when statement-only positions exist', () => {
      const withStatementOnly: ForeignReconciliationResponse = {
        ...mockCurrentBaselineReconciliation,
        items: [
          ...mockCurrentBaselineReconciliation.items,
          {
            assetId: 'asset-aapl-uuid',
            ticker: 'AAPL',
            currency: 'USD',
            statementQuantity: '10.0',
            ledgerQuantity: '0',
            deltaQuantity: '10.0',
            status: 'STATEMENT_POSITION_ONLY',
            reason: 'NO_LEDGER_HISTORY',
            documentaryStatus: 'NO_PRIMARY_EVIDENCE',
            isSourceExhausted: false,
            processedEvidence: [],
            documentaryMessage: 'Posição existente apenas no extrato.',
            recommendedUserAction: 'Importar notas de corretagem.',
          },
        ],
      };

      const result = deriveForeignPortfolioCompleteness(withStatementOnly);

      expect(result.portfolioCompletenessStatus).toBe('PARTIAL');
      expect(result.missingEvidencePositions).toBe(1);
    });

    it('Section 42: classifies portfolio as REQUIRES_REVIEW when unresolved assets exist', () => {
      const withUnresolved: ForeignReconciliationResponse = {
        ...mockCurrentBaselineReconciliation,
        items: [
          ...mockCurrentBaselineReconciliation.items,
          {
            assetId: 'unknown-id',
            ticker: 'UNKNOWN_TICKER',
            currency: 'USD',
            statementQuantity: '5.0',
            ledgerQuantity: '0',
            deltaQuantity: '5.0',
            status: 'ASSET_UNRESOLVED',
            reason: 'ASSET_NOT_MAPPED',
            documentaryStatus: 'NO_PRIMARY_EVIDENCE',
            isSourceExhausted: false,
            processedEvidence: [],
            documentaryMessage: 'Ativo não cadastrado no catálogo.',
            recommendedUserAction: 'Cadastrar ativo.',
          },
        ],
      };

      const result = deriveForeignPortfolioCompleteness(withUnresolved);

      expect(result.portfolioCompletenessStatus).toBe('REQUIRES_REVIEW');
      expect(result.statusLabel).toBe('Requer Revisão');
      expect(result.unresolvedPositions).toBe(1);
      expect(result.portfolioCompletenessReason).toContain('sem mapeamento');
    });

    it('Section 43: classifies portfolio as NO_DOCUMENTARY_BASELINE when reconciliation is empty or absent', () => {
      const emptyReconciliation: ForeignReconciliationResponse = {
        account: {
          id: 'acc-uuid',
          label: 'Conta Avenue',
          currency: 'USD',
          status: 'RESOLVED',
        },
        asOfDate: '2026-10-31',
        summary: {
          totalStatementPositions: 0,
          matched: 0,
          quantityMismatch: 0,
          statementOnly: 0,
          ledgerOnly: 0,
          unresolvedAssets: 0,
        },
        items: [],
      };

      const result = deriveForeignPortfolioCompleteness(emptyReconciliation);

      expect(result.portfolioCompletenessStatus).toBe('NO_DOCUMENTARY_BASELINE');
      expect(result.statusLabel).toBe('Sem Extrato');
      expect(result.statusBadgeVariant).toBe('neutral');
      expect(result.totalForeignPositions).toBe(0);
      expect(result.reconciledPositions).toBe(0);

      // Null input fallback
      const nullResult = deriveForeignPortfolioCompleteness(null);
      expect(nullResult.portfolioCompletenessStatus).toBe('NO_DOCUMENTARY_BASELINE');
    });

    it('Section 44: CRITICAL — exhausted documents DO NOT imply portfolio complete while gaps are open', () => {
      // In mockCurrentBaselineReconciliation, ALL items have isSourceExhausted === true
      // and all processed documents are exhausted.
      const allExhausted = mockCurrentBaselineReconciliation;
      for (const item of allExhausted.items) {
        expect(item.isSourceExhausted).toBe(true);
      }

      const result = deriveForeignPortfolioCompleteness(allExhausted);

      // Must strictly be PARTIAL, NEVER COMPLETE
      expect(result.portfolioCompletenessStatus).toBe('PARTIAL');
      expect(result.portfolioCompletenessStatus).not.toBe('COMPLETE');
      expect(result.documents.exhaustedDocuments).toBeGreaterThan(0);
      expect(result.incompletePositions).toBe(2);
    });

    it('Section 45 & 46: completeness status is invariant to market data and FX availability', () => {
      // Stripping all prices/market values or currency conversion does not change completeness
      const noMarketData: ForeignReconciliationResponse = {
        ...mockCurrentBaselineReconciliation,
        items: mockCurrentBaselineReconciliation.items.map((i) => ({
          ...i,
          statementPrice: undefined,
          statementMarketValue: undefined,
        })),
      };

      const result = deriveForeignPortfolioCompleteness(noMarketData);

      expect(result.portfolioCompletenessStatus).toBe('PARTIAL');
      expect(result.reconciledPositions).toBe(5);
      expect(result.incompletePositions).toBe(2);
    });

    it('Section 47: preserves decimal scale formatting for gaps (9.2600 for XP, 1.29000 for DIS)', () => {
      const result = deriveForeignPortfolioCompleteness(mockCurrentBaselineReconciliation);

      const xpSummary = result.positions.find((p) => p.ticker === 'XP');
      expect(xpSummary?.deltaQuantity).toBe('9.2600');
      expect(xpSummary?.documentaryStatus).toBe('PARTIALLY_RECONSTRUCTED');
      expect(xpSummary?.evidenceCoverage).toBe('PARTIAL');
      expect(xpSummary?.action).toBe('Aguardando documentação adicional.');

      const disSummary = result.positions.find((p) => p.ticker === 'DIS');
      expect(disSummary?.deltaQuantity).toBe('1.29000');
      expect(disSummary?.documentaryStatus).toBe('PARTIALLY_RECONSTRUCTED');
      expect(disSummary?.evidenceCoverage).toBe('PARTIAL');
      expect(disSummary?.action).toBe('Aguardando documentação adicional.');

      const googlSummary = result.positions.find((p) => p.ticker === 'GOOGL');
      expect(googlSummary?.deltaQuantity).toBe('0');
      expect(googlSummary?.documentaryStatus).toBe('RECONCILED');
      expect(googlSummary?.evidenceCoverage).toBe('FULL');
      expect(googlSummary?.action).toBe('Nenhuma ação necessária.');
      expect(googlSummary?.provenanceSummary).toContain('Ação Corporativa');
    });

    it('Section 20: derives unique document counts and exhaustion metrics', () => {
      const result = deriveForeignPortfolioCompleteness(mockCurrentBaselineReconciliation);

      // Distinct documents: Trade confirm Jan 2021, Doc_101579 Jun 2021 (DIS), Doc_101579 Jun 2021 (GOOGL), Split 20:1
      expect(result.documents.totalProcessedDocuments).toBeGreaterThanOrEqual(3);
      expect(result.documents.exhaustedDocuments).toBe(result.documents.totalProcessedDocuments);
      expect(result.documents.documentsWithRemainingEvents).toBe(0);
    });
  });

  describe('UI Component Rendering: ForeignPortfolioCompletenessCard', () => {
    it('Section 48: renders progress text, summary copy, and open gaps in ForeignPortfolioCompletenessCard', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockCurrentBaselineReconciliation,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const html = renderToString(
        <Wrapper>
          <ForeignPortfolioCompletenessCard portfolioId="port-uuid" />
        </Wrapper>,
      );

      // Header and Status
      expect(html).toContain('Completude da Carteira Internacional');
      expect(html).toContain('Parcial');
      expect(html).toContain('5 de 7 posições reconciliadas');

      // Gaps
      expect(html).toContain('XP');
      expect(html).toContain('9.2600 XP');
      expect(html).toContain('DIS');
      expect(html).toContain('1.29000 DIS');

      // Exhaustion notice
      expect(html).toContain('Documento exaurido');

      // Safe CTA
      expect(html).toContain('Ver pendências documentais');
    });

    it('Section 49 & 50: renders exclusively safe CTA and prohibits synthetic actions', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockCurrentBaselineReconciliation,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const html = renderToString(
        <Wrapper>
          <ForeignPortfolioCompletenessCard portfolioId="port-uuid" />
        </Wrapper>,
      );

      // Safe CTA present
      expect(html).toContain('Ver pendências documentais');

      // Unsafe CTAs strictly absent
      expect(html).not.toContain('Corrigir posição');
      expect(html).not.toContain('Completar automaticamente');
      expect(html).not.toContain('Ajustar saldo');
      expect(html).not.toContain('Forçar conciliação');
    });

    it('returns null when loading or when no foreign positions exist', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: null,
        isLoading: true,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const loadingHtml = renderToString(
        <Wrapper>
          <ForeignPortfolioCompletenessCard portfolioId="port-uuid" />
        </Wrapper>,
      );
      expect(loadingHtml).toBe('');
    });
  });
});
