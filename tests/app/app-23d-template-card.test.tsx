import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AtlasTemplateCard } from '../../apps/atlas-app/src/features/imports/components/AtlasTemplateCard';

/**
 * APP-23D — the Atlas template card must be honest: it is an Atlas transport,
 * not a broker export, not a backup, and it does not promise foreign tax.
 */

describe('APP-23D — Atlas template card', () => {
  const html = renderToString(<AtlasTemplateCard />);

  it('offers the template download with both formats', () => {
    expect(html).toContain('Modelo de importação do Atlas');
    expect(html).toContain('atlas-template-card');
    expect(html).toContain('Baixar XLSX');
    expect(html).toContain('Baixar CSV');
    expect(html).toContain('Disponível');
  });

  it('explains that it is an Atlas format, not a broker export or backup', () => {
    expect(html).toContain('formato do Atlas');
    expect(html).toContain('não é backup nem extrato da corretora');
    expect(html).toContain('instituições ainda sem integração específica');
  });

  it('states the confirm boundary and the foreign tax limitation', () => {
    expect(html).toContain('Compras e vendas brasileiras e internacionais');
    expect(html).toContain('prévia');
    expect(html).toContain('Tributação internacional não suportada');
    expect(html).not.toContain('Imposto calculado');
    expect(html).not.toContain('Suportado');
  });

  it('never offers an automatic connection', () => {
    expect(html).not.toContain('Conectar');
    expect(html).not.toContain('API');
  });

  it('makes preview-only explicit (nothing auto-imported)', () => {
    expect(html).toContain('nada é importado automaticamente');
  });
});
