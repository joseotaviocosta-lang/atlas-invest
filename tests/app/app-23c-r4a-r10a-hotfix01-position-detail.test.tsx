import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PositionDetailModal } from '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal';
import type { PositionValuationDto } from '../../apps/atlas-app/src/features/portfolio/types';
import * as fs from 'fs';
import * as path from 'path';

// Sample test fixtures
const googlPosition: PositionValuationDto = {
  assetId: '764c0dcb-46fb-41d2-9630-5e5a077259b5',
  ticker: 'GOOGL',
  assetType: 'STOCK',
  quantity: '0.06251',
  costBasisStatus: 'KNOWN',
  averageCost: { amount: '2441.24', currency: 'USD' },
  totalCost: { amount: '152.60', currency: 'USD' },
  quote: null, // No market quote (Sem cotação)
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
    price: '10.45',
    currency: 'BRL',
    asOf: '2026-10-31',
    freshness: 'FRESH',
    source: 'B3',
    status: 'ACTIVE',
  },
  marketValue: { amount: '5225.00', currency: 'BRL' },
  unrealizedGainLoss: { amount: '125.00', currency: 'BRL' },
  unrealizedGainLossPercent: '2.45',
  currency: 'BRL',
};

describe('APP-23C-R4A-R10A-HOTFIX-01: Asset Detail Modal & Rules of Hooks', () => {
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
      <QueryClientProvider client={queryClient}>
        {ui}
      </QueryClientProvider>
    );
  };

  it('renders closed state with null position cleanly without crashing', () => {
    const html = renderWithProviders(
      <PositionDetailModal
        position={null}
        isOpen={false}
        onClose={vi.fn()}
      />
    );
    expect(html).toBe('');
  });

  it('renders GOOGL (foreign stock, missing market quote) cleanly', () => {
    const html = renderWithProviders(
      <PositionDetailModal
        position={googlPosition}
        isOpen={true}
        onClose={vi.fn()}
        totalMarketValue="10000.00"
      />
    );
    expect(html).toContain('GOOGL');
    expect(html).toContain('Detalhes de GOOGL');
    expect(html).toContain('0,06251'); // formatted quantity
    expect(html).toContain('—'); // No quote displayed as —
  });

  it('renders DIS (foreign stock with quote and loss) cleanly', () => {
    const html = renderWithProviders(
      <PositionDetailModal
        position={disPosition}
        isOpen={true}
        onClose={vi.fn()}
        totalMarketValue="10000.00"
      />
    );
    expect(html).toContain('DIS');
    expect(html).toContain('Detalhes de DIS');
    expect(html).toContain('0,56561');
  });

  it('renders PETR4 (domestic stock with profit) cleanly', () => {
    const html = renderWithProviders(
      <PositionDetailModal
        position={petr4Position}
        isOpen={true}
        onClose={vi.fn()}
        totalMarketValue="10000.00"
      />
    );
    expect(html).toContain('PETR4');
    expect(html).toContain('Detalhes de PETR4');
    expect(html).toContain('100');
  });

  it('renders MXRF11 (FII asset type) cleanly', () => {
    const html = renderWithProviders(
      <PositionDetailModal
        position={mxrf11Position}
        isOpen={true}
        onClose={vi.fn()}
        totalMarketValue="10000.00"
      />
    );
    expect(html).toContain('MXRF11');
    expect(html).toContain('Detalhes de MXRF11');
    expect(html).toContain('FII');
  });

  it('renders incomplete cost basis status warning note', () => {
    const incompletePos: PositionValuationDto = {
      ...googlPosition,
      costBasisStatus: 'INCOMPLETE',
      averageCost: null,
      totalCost: null,
    };
    const html = renderWithProviders(
      <PositionDetailModal
        position={incompletePos}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('DOCUMENTAÇÃO PENDENTE');
    expect(html).toContain('— (Pendente)');
  });

  it('renders loading state for fundamentals cleanly without crash', () => {
    // Populate query cache with loading query
    queryClient.setQueryData(['asset-fundamentals', 'GOOGL'], undefined);
    const html = renderWithProviders(
      <PositionDetailModal
        position={googlPosition}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Indicadores Fundamentalistas');
  });

  it('renders error / unavailable state when fundamentals are absent cleanly', () => {
    queryClient.setQueryData(['asset-fundamentals', 'GOOGL'], null);
    const html = renderWithProviders(
      <PositionDetailModal
        position={googlPosition}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('INDISPONÍVEL');
  });

  it('renders correctly when position has minimal optional data (no quote, no weight)', () => {
    const minimalPos: PositionValuationDto = {
      assetId: '44444444-5555-6666-7777-888888888888',
      ticker: 'UNKN',
      assetType: null,
      quantity: '10',
      costBasisStatus: 'KNOWN',
      averageCost: null,
      totalCost: null,
      quote: null,
      marketValue: null,
      unrealizedGainLoss: null,
      unrealizedGainLossPercent: null,
      currency: 'BRL',
    };
    const html = renderWithProviders(
      <PositionDetailModal
        position={minimalPos}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('UNKN');
    expect(html).toContain('—');
  });

  it('handles state transition host (null -> position) with identical hook execution', () => {
    // Simulate what PositionsTable does during render:
    // First render with selectedPosition = null
    const htmlClosed = renderWithProviders(
      <PositionDetailModal
        position={null}
        isOpen={false}
        onClose={vi.fn()}
      />
    );
    expect(htmlClosed).toBe('');

    // Second render with selectedPosition = googlPosition
    const htmlOpen = renderWithProviders(
      <PositionDetailModal
        position={googlPosition}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(htmlOpen).toContain('GOOGL');
  });

  it('proves AST invariant: NO component-level return statements exist before hooks in PositionDetailModal', () => {
    const filePath = path.resolve(
      __dirname,
      '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal.tsx'
    );
    const content = fs.readFileSync(filePath, 'utf8');

    // Extract the component body
    const componentStart = content.indexOf('export const PositionDetailModal');
    expect(componentStart).toBeGreaterThan(-1);

    const componentBody = content.slice(componentStart);
    const lines = componentBody.split('\n');

    let braceDepth = 0;
    let firstComponentReturnIndex = -1;
    let lastHookIndex = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Check hook calls at depth <= 1 (directly in component body)
      if (braceDepth <= 1 && /\buse(Query|Mutation|State|Effect|Memo|Callback)\b/.test(line)) {
        lastHookIndex = i;
      }

      // Check component early return at depth <= 1 (directly in component body)
      if (braceDepth <= 1 && /^if\s*\(.*?\)\s*return\b/.test(line)) {
        if (firstComponentReturnIndex === -1) {
          firstComponentReturnIndex = i;
        }
      }

      // Count braces for subsequent lines
      for (const char of line) {
        if (char === '{') braceDepth++;
        if (char === '}') braceDepth--;
      }
    }

    expect(firstComponentReturnIndex).toBeGreaterThan(-1);
    expect(lastHookIndex).toBeGreaterThan(-1);
    // Strict Rule of Hooks Invariant: ALL hooks must be declared before any early return!
    expect(firstComponentReturnIndex).toBeGreaterThan(lastHookIndex);
  });
});
