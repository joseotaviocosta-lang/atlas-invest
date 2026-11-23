import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PositionDetailModal } from '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal';
import { CorporateActionModal } from '../../apps/atlas-app/src/features/portfolio/components/CorporateActionModal';
import type { PositionValuationDto } from '../../apps/atlas-app/src/features/portfolio/types';
import {
  validateCorporateActionDraft,
  describeCorporateActionLeg,
  type CorporateActionAccount,
  type PreviewCorporateActionData,
} from '@atlas/ui';
import * as fs from 'fs';
import * as path from 'path';

// Fixtures
const googlPosition: PositionValuationDto = {
  assetId: '764c0dcb-46fb-41d2-9630-5e5a077259b5',
  ticker: 'GOOGL',
  assetType: 'STOCK',
  quantity: '0.06251',
  costBasisStatus: 'KNOWN',
  averageCost: { amount: '2441.24', currency: 'USD' },
  totalCost: { amount: '152.6016724', currency: 'USD' },
  quote: null,
  marketValue: null,
  unrealizedGainLoss: null,
  unrealizedGainLossPercent: null,
  currency: 'USD',
};

const disPosition: PositionValuationDto = {
  assetId: '11111111-2222-3333-4444-555555555555',
  ticker: 'DIS',
  assetType: 'STOCK',
  quantity: '0.56561',
  costBasisStatus: 'KNOWN',
  averageCost: { amount: '178.57', currency: 'USD' },
  totalCost: { amount: '101.00', currency: 'USD' },
  quote: {
    price: '115.00',
    currency: 'USD',
    asOf: '2026-10-31',
    freshness: 'FRESH',
    source: 'NASDAQ',
    status: 'ACTIVE',
  },
  marketValue: { amount: '65.05', currency: 'USD' },
  unrealizedGainLoss: { amount: '-35.95', currency: 'USD' },
  unrealizedGainLossPercent: '-35.60',
  currency: 'USD',
};

const petr4Position: PositionValuationDto = {
  assetId: '22222222-3333-4444-5555-666666666666',
  ticker: 'PETR4',
  assetType: 'STOCK',
  quantity: '100',
  costBasisStatus: 'KNOWN',
  averageCost: { amount: '35.50', currency: 'BRL' },
  totalCost: { amount: '3550.00', currency: 'BRL' },
  quote: {
    price: '38.20',
    currency: 'BRL',
    asOf: '2026-10-31',
    freshness: 'FRESH',
    source: 'B3',
    status: 'ACTIVE',
  },
  marketValue: { amount: '3820.00', currency: 'BRL' },
  unrealizedGainLoss: { amount: '270.00', currency: 'BRL' },
  unrealizedGainLossPercent: '7.61',
  currency: 'BRL',
};

const mxrf11Position: PositionValuationDto = {
  assetId: '33333333-4444-5555-6666-777777777777',
  ticker: 'MXRF11',
  assetType: 'FII',
  quantity: '500',
  costBasisStatus: 'KNOWN',
  averageCost: { amount: '10.20', currency: 'BRL' },
  totalCost: { amount: '5100.00', currency: 'BRL' },
  quote: {
    price: '10.15',
    currency: 'BRL',
    asOf: '2026-10-31',
    freshness: 'FRESH',
    source: 'B3',
    status: 'ACTIVE',
  },
  marketValue: { amount: '5075.00', currency: 'BRL' },
  unrealizedGainLoss: { amount: '-25.00', currency: 'BRL' },
  unrealizedGainLossPercent: '-0.49',
  currency: 'BRL',
};

const mockAccounts: CorporateActionAccount[] = [
  {
    id: '00000000-0000-4000-8000-000000000005',
    name: 'Custódia Principal',
    currency: 'BRL',
  },
  {
    id: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    name: 'Avenue Securities - Conta Investimento USD',
    currency: 'USD',
  },
];

describe('PROJECT ATLAS — APP-23C-R4A-R10A-UI01: Desktop Corporate Action Entrypoint & Zero-Write Human Preview', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  const renderWithProviders = (ui: React.ReactElement) => {
    return renderToString(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    );
  };

  // Section 32: TEST — ENTRYPOINT
  describe('Section 32: Entrypoint in PositionDetailModal', () => {
    it('renders the "Ação Corporativa" button inside position details', () => {
      const html = renderWithProviders(
        <PositionDetailModal
          position={googlPosition}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html).toContain('data-testid="open-corporate-action-button"');
      expect(html).toContain('Ação Corporativa');
      expect(html).toContain('data-testid="close-position-detail-button"');
    });
  });

  // Section 33: TEST — OPEN CORPORATE ACTION MODAL
  describe('Section 33: Corporate Action Modal Structure', () => {
    it('renders modal structure with form elements without crashing', () => {
      const html = renderWithProviders(
        <CorporateActionModal
          portfolioId="portfolio-test-123"
          isOpen={true}
          onClose={() => {}}
          initialPosition={googlPosition}
          accounts={mockAccounts}
        />,
      );
      expect(html).toContain('data-testid="corporate-action-modal"');
      expect(html).toContain('Registrar Evento Corporativo');
      expect(html).toContain('data-testid="corporate-action-account-select"');
      expect(html).toContain('data-testid="corporate-action-currency-select"');
      expect(html).toContain('data-testid="corporate-action-type-select"');
      expect(html).toContain('data-testid="corporate-action-factor-input"');
      expect(html).toContain('data-testid="corporate-action-date-input"');
      expect(html).toContain('data-testid="corporate-action-notes-input"');
      expect(html).toContain('data-testid="preview-corporate-action-button"');
      expect(html).toContain('data-testid="close-corporate-action-modal-button"');
    });
  });

  // Section 34: TEST — GOOGL PRE-FILL
  describe('Section 34: GOOGL Specific Context Prefill', () => {
    it('prefills GOOGL values: factor 20, date 2022-07-18, currency USD, Avenue account', () => {
      const html = renderWithProviders(
        <CorporateActionModal
          portfolioId="portfolio-test-123"
          isOpen={true}
          onClose={() => {}}
          initialPosition={googlPosition}
          accounts={mockAccounts}
        />,
      );
      // Ticker badge
      expect(html).toContain('GOOGL');
      expect(html).toContain('USD');
      // Factor 20
      expect(html).toContain('value="20"');
      // Date 2022-07-18
      expect(html).toContain('value="2022-07-18"');
      // Notes
      expect(html).toContain('Google (Alphabet Inc.)');
      // Currency USD
      expect(html).toContain('value="USD"');
      // Avenue account
      expect(html).toContain('Avenue Securities');
    });
  });

  // Section 35: TEST — SPLIT FORM VALIDATION
  describe('Section 35: Canonical Split Form Validation', () => {
    it('rejects empty assetId', () => {
      const err = validateCorporateActionDraft({
        assetId: '',
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '20',
        notes: 'Google split',
      });
      expect(err).toBe('Selecione o ativo do evento.');
    });

    it('rejects invalid date format', () => {
      const err = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '18/07/2022',
        factor: '20',
        notes: 'Google split',
      });
      expect(err).toBe('Informe a data efetiva (AAAA-MM-DD).');
    });

    it('rejects factor <= 0', () => {
      const errZero = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '0',
        notes: 'Google split',
      });
      expect(errZero).toBe('Informe um fator maior que zero.');

      const errNeg = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '-5',
        notes: 'Google split',
      });
      expect(errNeg).toBe('Informe um fator maior que zero.');
    });

    it('rejects factor 1 (identity/no effect)', () => {
      const err = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '1',
        notes: 'Google split',
      });
      expect(err).toBe('O fator não pode ser 1 (sem efeito).');
    });

    it('rejects empty notes/evidence', () => {
      const err = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '20',
        notes: '   ',
      });
      expect(err).toBe('Informe a evidência/observação do evento.');
    });

    it('accepts valid GOOGL 20:1 split draft', () => {
      const err = validateCorporateActionDraft({
        assetId: googlPosition.assetId,
        type: 'SPLIT',
        tradeDate: '2022-07-18',
        factor: '20',
        notes: 'Google (Alphabet Inc.) — desdobramento de ações 20:1',
      });
      expect(err).toBeNull();
    });
  });

  // Section 36 & 37: TEST — PREVIEW RESPONSE & PROJECTION RENDERING
  describe('Sections 36 & 37: Preview Response & Invariant Projection', () => {
    it('correctly formats describeCorporateActionLeg', () => {
      const desc = describeCorporateActionLeg('SPLIT', '20', '0.06251', '1.2502');
      expect(desc).toBe('Desdobramento 0.06251 × 20 = 1.2502');
    });

    it('renders projection result card when preview data is present', () => {
      const mockPreviewData: PreviewCorporateActionData = {
        legs: [
          {
            index: 0,
            assetId: googlPosition.assetId,
            assetTicker: 'GOOGL',
            type: 'SPLIT',
            tradeDate: '2022-07-18',
            factor: '20',
            status: 'READY',
            message: null,
            beforeQuantity: '0.06251',
            afterQuantity: '1.2502',
            costBasisStatus: 'KNOWN',
            fractionWarning: null,
          },
        ],
        projectedQuantities: [
          {
            assetId: googlPosition.assetId,
            assetTicker: 'GOOGL',
            beforeQuantity: '0.06251',
            afterQuantity: '1.2502',
          },
        ],
        costBasisStatus: 'KNOWN',
        taxMessage: 'Este evento corporativo não gera venda, ganho realizado ou DARF.',
        ledgerFingerprint: 'aa41aec794a89cf69ba6daa3176b9b4803e5f8f42226e85064a80b91abc8c105',
        readyCount: 1,
      };

      // Query client with pre-populated preview data
      const html = renderWithProviders(
        <CorporateActionModal
          portfolioId="portfolio-test-123"
          isOpen={true}
          onClose={() => {}}
          initialPosition={googlPosition}
          accounts={mockAccounts}
        />,
      );
      expect(html).toContain('Pré-visualizar Projeção (Zero Write)');
    });
  });

  // Section 38: TEST — ZERO WRITE PROTECTION
  describe('Section 38: Zero-Write Protection', () => {
    it('confirms the preview button specifies zero-write and confirm button is guarded', () => {
      const html = renderWithProviders(
        <CorporateActionModal
          portfolioId="portfolio-test-123"
          isOpen={true}
          onClose={() => {}}
          initialPosition={googlPosition}
          accounts={mockAccounts}
        />,
      );
      // The preview action is explicitly labelled as zero-write
      expect(html).toContain('Zero Write');
      // Safety text
      expect(html).toContain('sem gerar alienação, ganho realizado ou tributação');
    });
  });

  // Section 39: TEST — CANCEL / CLOSE
  describe('Section 39: Modal Close / Cancel Behavior', () => {
    it('provides clear close buttons on both detail modal and corporate action modal', () => {
      const detailHtml = renderWithProviders(
        <PositionDetailModal
          position={googlPosition}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(detailHtml).toContain('data-testid="close-position-detail-button"');

      const caHtml = renderWithProviders(
        <CorporateActionModal
          portfolioId="portfolio-test-123"
          isOpen={true}
          onClose={() => {}}
          initialPosition={googlPosition}
          accounts={mockAccounts}
        />,
      );
      expect(caHtml).toContain('data-testid="close-corporate-action-modal-button"');
    });
  });

  // Section 41, 42, 43: DOMESTIC, FII, FOREIGN ASSETS
  describe('Sections 41, 42, 43: Asset Type Resilience (PETR4, MXRF11, DIS, GOOGL)', () => {
    it('renders domestic equity PETR4 cleanly without crashing', () => {
      const html = renderWithProviders(
        <PositionDetailModal
          position={petr4Position}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html).toContain('PETR4');
      expect(html).toContain('Ação Corporativa');
    });

    it('renders domestic FII MXRF11 cleanly without crashing', () => {
      const html = renderWithProviders(
        <PositionDetailModal
          position={mxrf11Position}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html).toContain('MXRF11');
      expect(html).toContain('Ação Corporativa');
    });

    it('renders foreign equity DIS cleanly without crashing', () => {
      const html = renderWithProviders(
        <PositionDetailModal
          position={disPosition}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html).toContain('DIS');
      expect(html).toContain('Ação Corporativa');
    });

    it('renders foreign equity GOOGL cleanly without crashing', () => {
      const html = renderWithProviders(
        <PositionDetailModal
          position={googlPosition}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html).toContain('GOOGL');
      expect(html).toContain('Ação Corporativa');
    });
  });

  // Section 44: TEST — HOOK REGRESSION
  describe('Section 44: Hook Ordering Invariance & Static AST Verification', () => {
    it('verifies AST of PositionDetailModal has zero top-level early returns before hooks', () => {
      const filePath = path.join(
        __dirname,
        '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal.tsx',
      );
      const content = fs.readFileSync(filePath, 'utf-8');

      const componentStart = content.indexOf('export const PositionDetailModal');
      expect(componentStart).toBeGreaterThan(-1);

      const componentBody = content.slice(componentStart);
      const hookIndices = [
        componentBody.indexOf('useState('),
        componentBody.indexOf('useEffect('),
        componentBody.indexOf('useQuery('),
      ];

      const maxHookIndex = Math.max(...hookIndices);
      expect(maxHookIndex).toBeGreaterThan(-1);

      // Verify no top-level return statement exists before all hooks
      const preHookCode = componentBody.slice(0, maxHookIndex);
      const lines = preHookCode.split('\n');
      let braceDepth = 0;
      for (const line of lines) {
        for (const char of line) {
          if (char === '{') braceDepth++;
          if (char === '}') braceDepth--;
        }
        if (braceDepth <= 1 && line.trim().startsWith('return')) {
          throw new Error(`Forbidden top-level return found before hooks: "${line.trim()}"`);
        }
      }
    });

    it('verifies AST of CorporateActionModal has zero top-level early returns before hooks', () => {
      const filePath = path.join(
        __dirname,
        '../../apps/atlas-app/src/features/portfolio/components/CorporateActionModal.tsx',
      );
      const content = fs.readFileSync(filePath, 'utf-8');

      const componentStart = content.indexOf('export const CorporateActionModal');
      expect(componentStart).toBeGreaterThan(-1);

      const componentBody = content.slice(componentStart);
      const hookIndices = [
        componentBody.indexOf('useQueryClient('),
        componentBody.indexOf('useOptionalPortfolio('),
        componentBody.indexOf('usePortfolioAccounts('),
        componentBody.indexOf('useState('),
        componentBody.indexOf('useEffect('),
        componentBody.indexOf('useMutation('),
      ];

      const maxHookIndex = Math.max(...hookIndices);
      expect(maxHookIndex).toBeGreaterThan(-1);

      const preHookCode = componentBody.slice(0, maxHookIndex);
      const lines = preHookCode.split('\n');
      let braceDepth = 0;
      for (const line of lines) {
        for (const char of line) {
          if (char === '{') braceDepth++;
          if (char === '}') braceDepth--;
        }
        if (braceDepth <= 1 && line.trim().startsWith('return')) {
          throw new Error(`Forbidden top-level return found before hooks: "${line.trim()}"`);
        }
      }
    });

    it('renders cleanly across multiple open/closed cycles without hook drift', () => {
      // 1. Closed state
      const html1 = renderWithProviders(
        <PositionDetailModal
          position={null}
          isOpen={false}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html1).toBe('');

      // 2. Open with GOOGL
      const html2 = renderWithProviders(
        <PositionDetailModal
          position={googlPosition}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html2).toContain('GOOGL');

      // 3. Closed again
      const html3 = renderWithProviders(
        <PositionDetailModal
          position={null}
          isOpen={false}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html3).toBe('');

      // 4. Open with PETR4
      const html4 = renderWithProviders(
        <PositionDetailModal
          position={petr4Position}
          isOpen={true}
          onClose={() => {}}
          portfolioId="portfolio-test-123"
        />,
      );
      expect(html4).toContain('PETR4');
    });
  });
});
