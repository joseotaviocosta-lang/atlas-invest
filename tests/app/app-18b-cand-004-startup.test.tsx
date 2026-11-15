import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { StartupScreen } from '../../apps/atlas-app/src/features/runtime/StartupScreen';
import { RuntimeStatus } from '../../apps/atlas-app/src/features/runtime/types';

describe('APP-18B — CAND-004 Startup Feedback & Slow Boot Tests', () => {
  it('renders standard startup screen with brand, steps, and honest status message', () => {
    const status: RuntimeStatus = {
      overall: 'starting',
      postgres: 'starting',
      api: 'stopped',
      message: 'Iniciando banco de dados local...',
    };

    const html = renderToString(<StartupScreen status={status} />);
    expect(html).toContain('Iniciando Atlas...');
    expect(html).toContain('Iniciando banco de dados local...');
    expect(html).toContain('Banco de dados local (PostgreSQL 18)');
    expect(html).toContain('Serviço de dados local (Atlas API)');
    expect(html).toContain('Estrutura e integridade patrimonial');
  });

  it('renders completed postgres and active api status correctly', () => {
    const status: RuntimeStatus = {
      overall: 'starting',
      postgres: 'running',
      api: 'starting',
      message: 'Iniciando serviço de dados local do Atlas...',
    };

    const html = renderToString(<StartupScreen status={status} />);
    expect(html).toContain('Iniciando serviço de dados local do Atlas...');
    expect(html).toContain('✓'); // Completed postgres step marker
  });
});
