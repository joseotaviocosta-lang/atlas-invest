import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { HistoricalEvidenceWorkbench } from '../../apps/atlas-app/src/features/portfolio/components/HistoricalEvidenceWorkbench';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';

/**
 * APP-23D-R3A — Historical Evidence Workbench desktop UI.
 * Read-only: the workbench must explain what is missing without any fix action.
 */

function rawResponse() {
  return {
    data: {
      portfolioId: 'p1',
      summary: {
        open: 4,
        blocking: 1,
        warning: 3,
        info: 0,
        evidencePending: 2,
        affectedAssets: 2,
        affectedPeriods: 6,
      },
      gaps: [
        {
          id: 'evg_cash',
          traceIds: ['evg_cash'],
          scope: 'PORTFOLIO',
          code: 'MISSING_EXTERNAL_CASH_FLOWS',
          severity: 'WARNING',
          status: 'OPEN',
          titleKey: 'T',
          descriptionKey: 'D',
          recommendedActionKey: 'A',
          fromDate: '2019-11-28',
          toDate: null,
          ongoing: true,
          affectedAssetIds: [],
          affectedTickers: [],
          impactedMetrics: ['TWR', 'XIRR', 'SERIES'],
          affectedPresets: ['3M', 'INCEPTION'],
          evidencePresent: [{ type: 'TRANSACTION', labelKey: 'EVIDENCE.TRANSACTION' }],
          evidenceMissing: [
            { type: 'CASH_STATEMENT', labelKey: 'EVIDENCE.CASH_STATEMENT' },
            { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
          ],
        },
        {
          id: 'evg_transfer',
          traceIds: ['evg_transfer'],
          scope: 'ASSET',
          code: 'TRANSFER_IN_COST_INCOMPLETE',
          severity: 'WARNING',
          status: 'EVIDENCE_PENDING',
          titleKey: 'T',
          descriptionKey: 'D',
          recommendedActionKey: 'A',
          fromDate: '2025-12-31',
          toDate: '2025-12-31',
          ongoing: false,
          affectedAssetIds: ['a1'],
          affectedTickers: ['ITSA4'],
          impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
          affectedPresets: ['1Y', 'INCEPTION'],
          evidencePresent: [{ type: 'TRANSFER_RECORD', labelKey: 'EVIDENCE.TRANSFER_RECORD' }],
          evidenceMissing: [{ type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' }],
        },
        {
          id: 'evg_corporate',
          traceIds: ['evg_corporate'],
          scope: 'ASSET',
          code: 'CORPORATE_ACTION_GAP',
          severity: 'WARNING',
          status: 'EVIDENCE_PENDING',
          titleKey: 'T',
          descriptionKey: 'D',
          recommendedActionKey: 'A',
          fromDate: '2020-10-29',
          toDate: '2022-09-02',
          ongoing: false,
          affectedAssetIds: ['a2'],
          affectedTickers: ['IRBR3'],
          impactedMetrics: ['TWR', 'SERIES', 'PRICE_CONTINUITY'],
          affectedPresets: ['1M', '1Y'],
          evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
          evidenceMissing: [
            { type: 'CORPORATE_ACTION_NOTICE', labelKey: 'EVIDENCE.CORPORATE_ACTION_NOTICE' },
          ],
        },
        {
          id: 'evg_coverage',
          traceIds: ['evg_coverage'],
          scope: 'PERIOD',
          code: 'PARTIAL_VALUATION_COVERAGE',
          severity: 'BLOCKING',
          status: 'OPEN',
          titleKey: 'T',
          descriptionKey: 'D',
          recommendedActionKey: 'A',
          fromDate: '2026-10-25',
          toDate: '2026-11-25',
          ongoing: false,
          affectedAssetIds: [],
          affectedTickers: [],
          impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION'],
          affectedPresets: ['1M'],
          evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
          evidenceMissing: [
            { type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.OFFICIAL_QUOTE_HISTORY' },
          ],
        },
      ],
    },
  };
}

function mockHook(overrides: {
  data?: unknown;
  isLoading?: boolean;
  isError?: boolean;
} = {}) {
  vi.spyOn(hooks, 'usePerformanceEvidenceGaps').mockReturnValue({
    data: overrides.data ?? rawResponse(),
    isLoading: overrides.isLoading ?? false,
    isError: overrides.isError ?? false,
    refetch: vi.fn(),
  } as never);
}

function renderWorkbench(focusedGapId?: string) {
  return renderToString(
    <HistoricalEvidenceWorkbench portfolioId="p1" focusedGapId={focusedGapId} />,
  );
}

describe('APP-23D-R3A: HistoricalEvidenceWorkbench', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the empty state when no material gap exists', () => {
    mockHook({
      data: {
        data: {
          portfolioId: 'p1',
          summary: {
            open: 0,
            blocking: 0,
            warning: 0,
            info: 0,
            evidencePending: 0,
            affectedAssets: 0,
            affectedPeriods: 0,
          },
          gaps: [],
        },
      },
    });
    const html = renderWorkbench();
    expect(html).toContain('Nenhuma pendência histórica material identificada.');
  });

  it('renders KPIs, filters, grouped gap cards and human-readable copy', () => {
    mockHook();
    const html = renderWorkbench();

    expect(html).toContain('Gaps abertos');
    expect(html).toContain('Bloqueantes');
    expect(html).toContain('Ativos afetados');
    expect(html).toContain('Períodos parciais');
    expect(html).toContain('data-testid="evidence-filters"');
    expect(html).toContain('data-testid="evidence-filter-cash"');
    expect(html).toContain('data-testid="evidence-filter-transfer"');
    expect(html).toContain('data-testid="evidence-filter-corporate"');
    expect(html).toContain('data-testid="evidence-filter-quotes"');
    expect(html).toContain('data-testid="evidence-grouping"');
    expect(html).toContain('data-testid="evidence-group"');
    expect(html).toContain('data-testid="evidence-gap-card"');

    expect(html).toContain('Histórico de aportes e retiradas externas ausente');
    expect(html).toContain('Transferência de entrada sem custo histórico suficiente');
    expect(html).toContain('Possível evento societário não documentado');
    expect(html).toContain('Cobertura histórica de cotações parcial');
    expect(html).toContain('ITSA4');
    expect(html).toContain('IRBR3');
    expect(html).toContain('Evidência pendente');
    expect(html).toContain('Bloqueante');
    expect(html).toContain('data-testid="transfer-evidence-link"');
    expect(html).toContain('href="#/portfolio/transfer-evidence/evg_transfer"');
    expect(html).toContain('Ver detalhes da transferência');

    // Raw enums / internal keys never leak into the primary UX.
    expect(html).not.toContain('MISSING_EXTERNAL_CASH_FLOWS');
    expect(html).not.toContain('TRANSFER_IN_COST_INCOMPLETE');
    expect(html).not.toContain('CORPORATE_ACTION_GAP');
    expect(html).not.toContain('EVIDENCE_PENDING');
    expect(html).not.toContain('EVIDENCE.CASH_STATEMENT');

    // No automatic financial correction / owner write action.
    expect(html).not.toMatch(/Corrigir|Ajustar posição|Inferir custo|Corrigir automaticamente/i);
    expect(html).toContain('Nenhum evento financeiro é alterado automaticamente.');
  });

  it('sorts blocking evidence before warnings in the rendered order', () => {
    mockHook();
    const html = renderWorkbench();
    const coverageIndex = html.indexOf('Cobertura histórica de cotações parcial');
    const cashIndex = html.indexOf('Histórico de aportes e retiradas externas ausente');
    expect(coverageIndex).toBeGreaterThan(-1);
    expect(cashIndex).toBeGreaterThan(-1);
    expect(coverageIndex).toBeLessThan(cashIndex);
  });

  it('expands the focused gap with evidence present/missing and recommended action', () => {
    mockHook();
    const html = renderWorkbench('evg_cash');
    expect(html).toContain('data-testid="evidence-gap-details-evg_cash-toggle"');
    expect(html).toContain(
      'O histórico de aportes e retiradas externas não está registrado.',
    );
    expect(html).toContain('Evidência existente');
    expect(html).toContain('Transações do livro-razão');
    expect(html).toContain('Evidência faltante');
    expect(html).toContain('Extrato bancário / transferências');
    expect(html).toContain('Próxima ação recomendada:');
    expect(html).toContain('Procure extratos bancários');
    expect(html).toContain('Pendência informativa e somente leitura.');
  });

  it('renders a loading skeleton and an error state with retry', () => {
    mockHook({ isLoading: true });
    const loadingHtml = renderWorkbench();
    expect(loadingHtml).not.toContain('Gaps abertos');

    vi.restoreAllMocks();
    mockHook({ isError: true });
    const errorHtml = renderWorkbench();
    expect(errorHtml).toContain('Não foi possível carregar as pendências históricas');
    expect(errorHtml).toContain('Tentar novamente');
  });
});
