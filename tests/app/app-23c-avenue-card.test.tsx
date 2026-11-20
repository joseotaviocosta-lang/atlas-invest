import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { FOREIGN_PREVIEW_COPY, IMPORT_HUB_CARDS } from '@atlas/ui';
import {
  InstitutionSourcesCard,
  AvenueCard,
} from '../../apps/atlas-app/src/features/imports/components';

/**
 * APP-23C — Avenue stays honest: preparation only, no connection, no tax claim.
 */

describe('APP-23C — Avenue card', () => {
  const html = renderToString(<InstitutionSourcesCard />);

  it('shows Avenue in preparation with the USD/international scope', () => {
    expect(html).toContain('import-source-card-avenue');
    expect(html).toContain('Avenue');
    expect(html).toContain(
      'Extratos de investimentos em USD, dividendos e operações internacionais serão suportados por arquivo.',
    );
    expect((html.match(/Em preparação/g) ?? []).length).toBe(2);
  });

  it('states that international tax is not available yet', () => {
    expect(html).toContain('Cálculo tributário internacional ainda não disponível');
    expect(html).not.toContain('Imposto calculado');
    expect(html).not.toContain('Suportado');
  });

  it('never offers a connection or an automatic integration', () => {
    expect(html).not.toContain('Conectar');
    expect(html).not.toContain('API');
    expect(html).toContain('Nenhuma conexão automática');
  });

  it('keeps the foreign preview copy explicit about currency and tax', () => {
    expect(FOREIGN_PREVIEW_COPY.badge).toBe('Exterior');
    expect(FOREIGN_PREVIEW_COPY.taxNote).toBe(
      'Cálculo tributário internacional ainda não disponível.',
    );
    expect(FOREIGN_PREVIEW_COPY.currencyNote).toContain('USD');
  });

  it('every Avenue source remains discovery-required (no parser claim)', () => {
    const avenueCard = IMPORT_HUB_CARDS.find((card) => card.id === 'avenue')!;
    expect(avenueCard.status).toBe('IN_PREPARATION');
    expect(avenueCard.sourceIds).toEqual(
      expect.arrayContaining([
        'AVENUE_INVESTMENT_STATEMENT',
        'AVENUE_TRADE_CONFIRMATION',
        'AVENUE_INCOME_REPORT',
        'AVENUE_CAPITAL_GAINS_REPORT',
        'AVENUE_ANNUAL_REPORT',
      ]),
    );
  });

  it('renders AvenueCard with partial file support copy and safety invariants', () => {
    const avenueHtml = renderToString(<AvenueCard />);
    expect(avenueHtml).toContain('Avenue Securities');
    expect(avenueHtml).toContain(
      'Suporte parcial por arquivo: Statement mensal e Confirmação de operação',
    );
    expect(avenueHtml).toContain('Extrato Mensal (Statement)');
    expect(avenueHtml).toContain('Confirmação de Operação (Trade Confirmation)');
    expect(avenueHtml).toContain('Visualização preliminar (preview)');
    expect(avenueHtml).toContain('FOREIGN_WITHHOLDING');
    expect(avenueHtml).toContain('Nenhuma conexão automática');
  });
});
