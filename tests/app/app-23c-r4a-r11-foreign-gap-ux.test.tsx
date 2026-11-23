import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  deriveDocumentaryStatus,
  filterForeignReconciliationItems,
  sortForeignReconciliationItems,
  getDecimalScale,
  formatDecimalWithScale,
  formatReconciliationGap,
  DOCUMENTARY_STATUS_LABELS,
  DOCUMENTARY_STATUS_BADGE_VARIANTS,
  DOCUMENT_EXHAUSTION_TOOLTIP,
  type ForeignReconciliationResponse,
  type ForeignReconciliationItemViewModel,
} from '@atlas/ui';
import { ForeignReconciliationSection } from '../../apps/atlas-app/src/features/imports/components/ForeignReconciliationSection';
import { PositionDetailModal } from '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal';
import * as hooks from '../../apps/atlas-app/src/features/imports/hooks';

describe('PROJECT ATLAS — APP-23C-R4A-R11: Foreign Documentary Gap Tracking & UX', () => {
  const mockReconciliationData: ForeignReconciliationResponse = {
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
          'Reconstrução parcial: custódia no extrato é 23.3454, mas o ledger possui apenas 14.0854 (faltam 9.2600). As notas de corretagem disponíveis foram processadas e estão exauridas, mas faltam notas de compras/eventos históricos anteriores para completar a posição.',
        recommendedUserAction:
          'Aguardando notas de corretagem ou confirmações históricas adicionais.',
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
          'Reconstrução parcial: custódia no extrato é 1.85561, mas o ledger possui apenas 0.56561 (faltam 1.29000). A nota de corretagem de 24/06/2021 foi processada e está exaurida, mas faltam notas de compras históricas adicionais para completar a posição.',
        recommendedUserAction:
          'Aguardando notas de corretagem ou confirmações históricas adicionais.',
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
            date: '2021-06-08',
            eventsCount: 1,
            notes: 'Processado com sucesso e exaurido',
            isExhausted: true,
          },
          {
            documentName: 'Desdobramento de Ações (Split 20:1)',
            documentType: 'Ação Corporativa',
            date: '2022-07-18',
            eventsCount: 1,
            notes: 'Desdobramento 20:1 com efeitos em 18/07/2022',
            isExhausted: true,
          },
        ],
        documentaryMessage:
          'Posição integralmente reconciliada após a incorporação da compra histórica de 0.06251 e do desdobramento 20:1.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-stne-uuid',
        ticker: 'STNE',
        name: 'StoneCo Ltd. Class A',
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
        documentaryMessage: 'Posição integralmente reconciliada com o extrato Avenue de 2026-10-31.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-brkb-uuid',
        ticker: 'BRKB',
        name: 'Berkshire Hathaway Inc. Class B',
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
        documentaryMessage: 'Posição integralmente reconciliada com o extrato Avenue de 2026-10-31.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
      {
        assetId: 'asset-crm-uuid',
        ticker: 'CRM',
        name: 'Salesforce, Inc.',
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
        documentaryMessage: 'Posição integralmente reconciliada com o extrato Avenue de 2026-10-31.',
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
        documentaryMessage: 'Posição integralmente reconciliada com o extrato Avenue de 2026-10-31.',
        recommendedUserAction: 'Nenhuma ação necessária.',
      },
    ],
  };

  describe('Pure View-Model Logic', () => {
    it('derives correct DocumentaryStatus based on status and evidence presence', () => {
      expect(deriveDocumentaryStatus('MATCHED', true)).toBe('RECONCILED');
      expect(deriveDocumentaryStatus('MATCHED', false)).toBe('RECONCILED');
      expect(deriveDocumentaryStatus('QUANTITY_MISMATCH', true)).toBe('PARTIALLY_RECONSTRUCTED');
      expect(deriveDocumentaryStatus('QUANTITY_MISMATCH', false)).toBe('AWAITING_DOCUMENTATION');
      expect(deriveDocumentaryStatus('STATEMENT_POSITION_ONLY', false)).toBe('NO_PRIMARY_EVIDENCE');
    });

    it('filters items correctly by ALL, MISMATCH, and MATCHED', () => {
      const items = mockReconciliationData.items;
      const all = filterForeignReconciliationItems(items, 'ALL');
      expect(all).toHaveLength(7);

      const mismatches = filterForeignReconciliationItems(items, 'MISMATCH');
      expect(mismatches).toHaveLength(2);
      expect(mismatches.map((i) => i.ticker)).toEqual(['XP', 'DIS']);

      const matched = filterForeignReconciliationItems(items, 'MATCHED');
      expect(matched).toHaveLength(5);
      expect(matched.map((i) => i.ticker)).toEqual(['GOOGL', 'STNE', 'BRKB', 'CRM', 'JNJ']);
    });

    it('sorts mismatches first with larger gap first, then matched alphabetically', () => {
      const items = mockReconciliationData.items;
      const sorted = sortForeignReconciliationItems(items);
      // Mismatches first: XP (gap 9.2600) before DIS (gap 1.29000)
      expect(sorted[0]!.ticker).toBe('XP');
      expect(sorted[1]!.ticker).toBe('DIS');
      // Matched alphabetically: BRKB, CRM, GOOGL, JNJ, STNE
      expect(sorted.slice(2).map((i) => i.ticker)).toEqual(['BRKB', 'CRM', 'GOOGL', 'JNJ', 'STNE']);
    });

    it('has exact mandated document exhaustion copy', () => {
      expect(DOCUMENT_EXHAUSTION_TOOLTIP).toBe(
        'Documento exaurido: todas as operações identificáveis neste arquivo já foram processadas. Isso não garante que todo o histórico da posição esteja disponível.'
      );
    });
  });

  describe('ForeignReconciliationSection UI Component', () => {
    it('renders KPI summary cards, exact quantities, gaps, and badges', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockReconciliationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as any);

      const html = renderToString(
        <ForeignReconciliationSection portfolioId="port-uuid" />
      );

      // Section and account
      expect(html).toContain('Conciliação Documental Internacional');
      expect(html).toContain('Conta Internacional (Avenue)');
      expect(html).toContain('2026-10-31');

      // KPIs
      expect(html).toContain('Posições no Extrato');
      expect(html).toContain('7');
      expect(html).toContain('Reconciliadas');
      expect(html).toContain('5');
      expect(html).toContain('Histórico Incompleto');
      expect(html).toContain('2');

      // Exhaustion notice banner
      expect(html).toContain('Política de honestidade documental:');
      expect(html).toContain(DOCUMENT_EXHAUSTION_TOOLTIP);

      // XP Gap: 23.3454 vs 14.0854 -> 9.2600
      expect(html).toContain('XP');
      expect(html).toContain('23.3454');
      expect(html).toContain('14.0854');
      expect(html).toContain('9.2600');
      expect(html).toContain('Histórico incompleto');

      // DIS Gap: 1.85561 vs 0.56561 -> 1.29000
      expect(html).toContain('DIS');
      expect(html).toContain('1.85561');
      expect(html).toContain('0.56561');
      expect(html).toContain('1.29000');

      // GOOGL: Reconciled
      expect(html).toContain('GOOGL');
      expect(html).toContain('1.2502');
      expect(html).toContain('Reconciliado');

      // ZERO SYNTHETIC ACTION CTA INVARIANT:
      expect(html).not.toContain('Corrigir posição');
      expect(html).not.toContain('Ajustar quantidade');
      expect(html).not.toContain('Ajustar saldo');
      expect(html).not.toContain('Criar compra');
      expect(html).not.toContain('Nova ordem manual');

      // Safe copy
      expect(html).toContain('Aguardando notas de corretagem ou confirmações históricas adicionais.');
    });
  });

  describe('PositionDetailModal Secondary Surface', () => {
    const createWrapper = () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
    };

    it('renders documentary reconciliation card when asset has foreign gap', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockReconciliationData,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const html = renderToString(
        <Wrapper>
          <PositionDetailModal
            position={{
              assetId: 'asset-xp-uuid',
              ticker: 'XP',
              assetType: 'STOCK',
              quantity: '14.0854',
              averageCost: { amount: '38.50', currency: 'USD' },
              costBasisStatus: 'KNOWN',
            } as any}
            isOpen={true}
            onClose={vi.fn()}
            portfolioId="port-uuid"
          />
        </Wrapper>
      );

      expect(html).toContain('Reconciliação Documental (Extrato Avenue)');
      expect(html).toContain('Histórico incompleto');
      expect(html).toContain('23.3454');
      expect(html).toContain('14.0854');
      expect(html).toContain('9.2600');
      expect(html).toContain(DOCUMENT_EXHAUSTION_TOOLTIP);
    });

    it('renders reconciled status for GOOGL with 0 gap', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockReconciliationData,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const html = renderToString(
        <Wrapper>
          <PositionDetailModal
            position={{
              assetId: 'asset-googl-uuid',
              ticker: 'GOOGL',
              assetType: 'STOCK',
              quantity: '1.2502',
              averageCost: { amount: '122.06', currency: 'USD' },
              costBasisStatus: 'KNOWN',
            } as any}
            isOpen={true}
            onClose={vi.fn()}
            portfolioId="port-uuid"
          />
        </Wrapper>
      );

      expect(html).toContain('Reconciliação Documental (Extrato Avenue)');
      expect(html).toContain('Reconciliado');
      expect(html).toContain('1.2502');
      expect(html).toContain('desdobramento 20:1');
    });

    it('does not render foreign reconciliation card for domestic B3 assets', () => {
      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: mockReconciliationData,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();
      const html = renderToString(
        <Wrapper>
          <PositionDetailModal
            position={{
              assetId: 'asset-petr4-uuid',
              ticker: 'PETR4',
              assetType: 'STOCK',
              quantity: '100',
              averageCost: { amount: '30.00', currency: 'BRL' },
              costBasisStatus: 'KNOWN',
            } as any}
            isOpen={true}
            onClose={vi.fn()}
            portfolioId="port-uuid"
          />
        </Wrapper>
      );

      expect(html).not.toContain('Reconciliação Documental (Extrato Avenue)');
    });
  });

  describe('Section HOTFIX-01: Generic Decimal Scale Preservation & Zero-Float Formatters', () => {
    const createWrapper = () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
    };

    it('accurately derives decimal scale using getDecimalScale', () => {
      expect(getDecimalScale('23.3454')).toBe(4);
      expect(getDecimalScale('14.0854')).toBe(4);
      expect(getDecimalScale('1.85561')).toBe(5);
      expect(getDecimalScale('0.56561')).toBe(5);
      expect(getDecimalScale('0')).toBe(0);
      expect(getDecimalScale('100')).toBe(0);
      expect(getDecimalScale('')).toBe(0);
      expect(getDecimalScale(null)).toBe(0);
      expect(getDecimalScale(undefined)).toBe(0);
      expect(getDecimalScale('0.1000')).toBe(4);
      expect(getDecimalScale('0.00001')).toBe(5);
    });

    it('pads decimal strings to target scale without float distortion using formatDecimalWithScale', () => {
      expect(formatDecimalWithScale('9.26', 4)).toBe('9.2600');
      expect(formatDecimalWithScale('1.29', 5)).toBe('1.29000');
      expect(formatDecimalWithScale('0', 4)).toBe('0');
      expect(formatDecimalWithScale('1.234567', 4)).toBe('1.234567');
      expect(formatDecimalWithScale('10', 2)).toBe('10.00');
      expect(formatDecimalWithScale('-1.29', 5)).toBe('-1.29000');
    });

    it('formats reconciliation gaps dynamically preserving operand scale using formatReconciliationGap', () => {
      // XP: 23.3454 - 14.0854 = 9.26 -> padded to 4 decimal places -> 9.2600
      expect(formatReconciliationGap('9.26', '23.3454', '14.0854')).toBe('9.2600');
      // DIS: 1.85561 - 0.56561 = 1.29 -> padded to 5 decimal places -> 1.29000
      expect(formatReconciliationGap('1.29', '1.85561', '0.56561')).toBe('1.29000');
      // Matched: 0 remains 0
      expect(formatReconciliationGap('0', '1.2502', '1.2502')).toBe('0');
      // Edge cases:
      expect(formatReconciliationGap('0.1', '10.0000', '9.9000')).toBe('0.1000');
      expect(formatReconciliationGap('0.00001', '1.00001', '1.00000')).toBe('0.00001');
    });

    it('renders exact preserved scale (9.2600 XP and 1.29000 DIS) in ForeignReconciliationSection even when deltaQuantity is unpadded', () => {
      const unpaddedData: ForeignReconciliationResponse = {
        ...mockReconciliationData,
        items: [
          {
            ...mockReconciliationData.items[0],
            deltaQuantity: '9.26', // unpadded from Decimal.js
          },
          {
            ...mockReconciliationData.items[1],
            deltaQuantity: '1.29', // unpadded from Decimal.js
          },
          mockReconciliationData.items[2],
        ],
      };

      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: unpaddedData,
        isLoading: false,
        error: null,
      } as any);

      const html = renderToString(<ForeignReconciliationSection portfolioId="port-uuid" />);

      // Verify scale is preserved on primary surface
      expect(html).toContain('9.2600 XP');
      expect(html).toContain('1.29000 DIS');
      expect(html).toContain('0 (Exato)');
    });

    it('renders exact preserved scale (9.2600 for XP, 1.29000 for DIS) in PositionDetailModal even when deltaQuantity is unpadded', () => {
      const unpaddedData: ForeignReconciliationResponse = {
        ...mockReconciliationData,
        items: [
          {
            ...mockReconciliationData.items[0],
            deltaQuantity: '9.26', // unpadded
          },
          {
            ...mockReconciliationData.items[1],
            deltaQuantity: '1.29', // unpadded
          },
          mockReconciliationData.items[2],
        ],
      };

      vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
        data: unpaddedData,
        isLoading: false,
        error: null,
      } as any);

      const Wrapper = createWrapper();

      // Test XP modal
      const xpHtml = renderToString(
        <Wrapper>
          <PositionDetailModal
            position={{
              assetId: 'asset-xp-uuid',
              ticker: 'XP',
              assetType: 'STOCK',
              quantity: '14.0854',
              averageCost: { amount: '38.50', currency: 'USD' },
              costBasisStatus: 'KNOWN',
            } as any}
            isOpen={true}
            onClose={vi.fn()}
            portfolioId="port-uuid"
          />
        </Wrapper>
      );
      expect(xpHtml).toContain('9.2600');

      // Test DIS modal
      const disHtml = renderToString(
        <Wrapper>
          <PositionDetailModal
            position={{
              assetId: 'asset-dis-uuid',
              ticker: 'DIS',
              assetType: 'STOCK',
              quantity: '0.56561',
              averageCost: { amount: '175.20', currency: 'USD' },
              costBasisStatus: 'KNOWN',
            } as any}
            isOpen={true}
            onClose={vi.fn()}
            portfolioId="port-uuid"
          />
        </Wrapper>
      );
      expect(disHtml).toContain('1.29000');
    });
  });
});
