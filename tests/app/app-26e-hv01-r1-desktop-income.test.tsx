import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { IncomeMonthlyChartDesktop } from '../../apps/atlas-app/src/features/income/components/IncomeMonthlyChartDesktop';
import {
  formatBlockingReason,
  formatCandidateTypeLabel,
  formatCivilDateBr,
  formatCompetencePt,
  formatDataQualityLabel,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
} from '../../apps/atlas-app/src/features/income/labels';
import type { IncomeMonthDto } from '../../apps/atlas-app/src/features/income/types';

function month(overrides: Partial<IncomeMonthDto>): IncomeMonthDto {
  return {
    competence: '2026-01',
    year: 2026,
    month: 1,
    receivedNet: '0',
    provisionedNet: '0',
    confirmedTotalNet: '0',
    received: { netTotal: '0', grossTotal: '0', eventCount: 0 },
    provisioned: { netTotal: '0', grossTotal: '0', eventCount: 0 },
    dataQuality: 'COMPLETE',
    ...overrides,
  };
}

describe('APP-26E-HV01-R1 — Desktop income pt-BR labels & chart semantics', () => {
  it('translates internal enums without changing them', () => {
    expect(formatDataQualityLabel('PARTIAL')).toBe('Parcial');
    expect(formatDataQualityLabel('COMPLETE')).toBe('Completo');
    expect(formatDataQualityLabel('INSUFFICIENT_DATA')).toBe('Dados insuficientes');
    expect(formatIncomeTypeLabel('JCP')).toBe('Juros sobre capital próprio');
    expect(formatIncomeTypeLabel('FII_INCOME')).toBe('Rendimentos de FII');
    expect(formatIncomeStatusLabel('PAYABLE')).toBe('A receber');
    expect(formatIncomeStatusLabel('PAID')).toBe('Recebido');
    expect(formatBlockingReason('OUTCOME_BLOCKED:SOURCE_CONFLICT')).toBe(
      'As informações do provedor diferem dos registros de uma fonte de maior autoridade. O evento não pode ser incorporado automaticamente.',
    );
    expect(formatCandidateTypeLabel('SOURCE_CONFLICT')).toBe('Divergência entre fontes');
    expect(formatCandidateTypeLabel('REVISION_REQUIRED')).toBe('Revisão necessária');
    expect(formatCivilDateBr('2026-12-07')).toBe('07/12/2026');
    expect(formatCivilDateBr(null)).toBe('—');
    expect(formatCompetencePt('2026-12')).toBe('Dez/2026');
  });

  it('renders pt-BR month axis, money scale, legend and tabular alternative', () => {
    const months = Array.from({ length: 12 }, (_, i) =>
      month({
        competence: `2026-${String(i + 1).padStart(2, '0')}`,
        month: i + 1,
        receivedNet: i === 0 ? '1000.00' : '0',
        provisionedNet: i === 1 ? '500.00' : '0',
        dataQuality: i === 11 ? 'INSUFFICIENT_DATA' : i === 1 ? 'PARTIAL' : 'COMPLETE',
        received: { netTotal: '0', grossTotal: '0', eventCount: i === 0 ? 2 : 0 },
        provisioned: { netTotal: '0', grossTotal: '0', eventCount: i === 1 ? 1 : 0 },
      }),
    );
    const html = renderToString(<IncomeMonthlyChartDesktop year={2026} months={months} currency="BRL" />);
    // Legend in pt-BR
    expect(html).toContain('Recebido');
    expect(html).toContain('Provisionado (confirmado)');
    expect(html).toContain('Sem cobertura (não é zero)');
    // pt-BR short month labels on axis
    for (const label of ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']) {
      expect(html).toContain(label);
    }
    // Money Y-axis scale present (R$ ticks, decimalPlaces 0)
    expect(html).toContain('R$');
    // December has no coverage: flagged, never presented as confirmed zero.
    expect(html).toContain('data-quality="INSUFFICIENT_DATA"');
    expect(html).toContain('Dados insuficientes (sem cobertura)');
    // Tabular alternative exists for screen-reader/text reading.
    expect(html).toContain('Ver dados de');
    expect(html).toContain('Dez/2026');
  });

  it('covered-zero month (COMPLETE, no values) is distinct from no-coverage month', () => {
    const months = [
      month({ competence: '2026-02', month: 2, dataQuality: 'COMPLETE' }),
      month({ competence: '2026-12', month: 12, dataQuality: 'INSUFFICIENT_DATA' }),
    ];
    const html = renderToString(<IncomeMonthlyChartDesktop year={2026} months={months} currency="BRL" />);
    expect(html).toContain('data-quality="COMPLETE"');
    expect(html).toContain('data-quality="INSUFFICIENT_DATA"');
  });
});
