import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { IMPORT_HUB_CARDS } from '@atlas/ui';
import { IMPORT_SOURCES, getImportSource } from '@atlas/import-engine';
import { InstitutionSourcesCard } from '../../apps/atlas-app/src/features/imports/components/InstitutionSourcesCard';

/**
 * APP-23A — the import hub must present the three institutions honestly.
 *
 * The test pins the presentation to the authoritative source catalogue, so the
 * UI can never advertise support that the backend does not have.
 */

describe('APP-23A — institution sources card', () => {
  it('shows B3, Nubank and Avenue with their honest capability status', () => {
    const html = renderToString(<InstitutionSourcesCard />);

    expect(html).toContain('Fontes &amp; Instituições');
    expect(html).toContain('B3 / Corretoras brasileiras');
    expect(html).toContain('Nubank');
    expect(html).toContain('Avenue');

    expect(html).toContain('Importe arquivo exportado da Área do Investidor da B3.');
    expect(html).toContain('Notas e documentos de investimentos do Nubank.');
    expect(html).toContain('Extratos e documentos da conta de investimentos Avenue.');

    expect(html).toContain('Disponível por arquivo');
    expect((html.match(/Em preparação/g) ?? []).length).toBe(2);
    expect(html).toContain('import-source-card-b3');
    expect(html).toContain('import-source-card-nubank');
    expect(html).toContain('import-source-card-avenue');
  });

  it('never offers a connection action or claims unsupported formats', () => {
    const html = renderToString(<InstitutionSourcesCard />);

    expect(html).not.toContain('Conectar');
    expect(html).not.toContain('Suportado');
    expect(html).not.toContain('API pessoal');
    // The B3 card states the manual-export limitation explicitly.
    expect(html).toContain('Não há conexão automática');
    // Foreign tax is out of scope, stated on the Avenue card.
    expect(html).toContain('fora do escopo fiscal atual');
  });

  it('every card maps to real, non-foundation sources when it claims preparation', () => {
    for (const card of IMPORT_HUB_CARDS) {
      expect(card.sourceIds.length).toBeGreaterThan(0);
      for (const sourceId of card.sourceIds) {
        const source = getImportSource(sourceId);
        expect(source, `source ${sourceId} must exist in the catalogue`).toBeDefined();
        if (card.status === 'IN_PREPARATION') {
          expect(source!.status).toBe('DISCOVERY_REQUIRED');
        }
        if (card.status === 'AVAILABLE') {
          expect(source!.status).toBe('FOUNDATION');
        }
      }
    }
  });

  it('the catalogue has no premature operational support for Nubank or Avenue', () => {
    const premature = IMPORT_SOURCES.filter(
      (source) =>
        (source.issuingInstitutionCode === 'NUBANK' ||
          source.issuingInstitutionCode === 'AVENUE') &&
        source.status === 'FOUNDATION',
    );
    expect(premature).toHaveLength(0);
  });
});
