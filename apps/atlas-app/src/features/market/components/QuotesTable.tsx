import React from 'react';
import type { PositionValuationDto } from '../../portfolio/types';
import { Card, Badge, EmptyState, CopyTickerButton } from '../../../components/ui';
import { colors, spacing, borderRadius, formatCurrency, formatDate } from '@atlas/ui';

interface QuotesTableProps {
  positions: PositionValuationDto[];
  isLoading?: boolean;
  isConfigured?: boolean;
}

export const QuotesTable: React.FC<QuotesTableProps> = ({
  positions,
  isLoading = false,
  isConfigured = false,
}) => {

  const getStatusBadge = (pos: PositionValuationDto) => {
    const quote = pos.quote;
    if (quote) {
      const isFresh = quote.freshness === 'FRESH';
      return (
        <Badge variant={isFresh ? 'positive' : 'warning'}>
          {isFresh ? 'FRESCA' : 'STALE'}
        </Badge>
      );
    }
    const isSupported = !pos.assetType || ['STOCK', 'FII', 'ETF', 'BDR'].includes(pos.assetType);
    if (!isSupported) {
      return <Badge variant="neutral">NÃO SUPORTADO</Badge>;
    }
    if (!isConfigured) {
      return <Badge variant="warning">REQUER AUTENTICAÇÃO</Badge>;
    }
    return <Badge variant="neutral">SEM COTAÇÃO</Badge>;
  };

  if (!isLoading && positions.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Sem cotações para exibir"
          description="A carteira atual não possui ativos em custódia para acompanhamento de mercado."
        />
      </Card>
    );
  }

  return (
    <div>
      {/* Desktop Table View */}
      <Card className="desktop-only" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
              fontSize: '0.875rem',
              fontFamily: 'Inter, system-ui, sans-serif',
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderBottom: `1px solid ${colors.border}`,
                  color: colors.textSecondary,
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                <th style={{ padding: '14px 20px', fontWeight: 600 }}>Ativo</th>
                <th style={{ padding: '14px 16px', fontWeight: 600 }}>Moeda</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Último Preço</th>
                <th style={{ padding: '14px 16px', fontWeight: 600 }}>Data da Cotação</th>
                <th style={{ padding: '14px 16px', fontWeight: 600 }}>Fonte</th>
                <th style={{ padding: '14px 20px', fontWeight: 600, textAlign: 'right' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((pos) => {
                const ticker = pos.ticker || pos.assetId.slice(0, 8);
                const quote = pos.quote;
                const priceFormatted = quote
                  ? formatCurrency(quote.price, quote.currency)
                  : '—';
                const dateFormatted = quote?.asOf ? formatDate(quote.asOf) : '—';
                const source = quote?.source === 'YAHOO' || (pos.currency === 'USD' && quote?.source === 'BRAPI')
                  ? 'Yahoo Finance'
                  : (quote?.source || (quote ? 'BRAPI EOD' : '—'));

                return (
                  <tr
                    key={pos.assetId}
                    style={{
                      borderBottom: `1px solid ${colors.border}`,
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    <td style={{ padding: '16px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600, color: colors.textPrimary, fontSize: '0.9375rem' }}>
                          {ticker}
                        </span>
                        <CopyTickerButton ticker={ticker} />
                      </div>
                    </td>
                    <td style={{ padding: '16px 16px', color: colors.textSecondary }}>
                      {pos.currency}
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right', fontWeight: 700, color: colors.textPrimary }}>
                      {priceFormatted}
                    </td>
                    <td style={{ padding: '16px 16px', color: colors.textSecondary }}>
                      {dateFormatted}
                    </td>
                    <td style={{ padding: '16px 16px', color: colors.textSecondary }}>
                      {source}
                    </td>
                    <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                      {getStatusBadge(pos)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile Touch Cards View */}
      <div
        className="mobile-only"
        style={{
          flexDirection: 'column',
          gap: `${spacing.sm}px`,
        }}
        data-testid="quotes-mobile-list"
      >
        {positions.map((pos) => {
          const ticker = pos.ticker || pos.assetId.slice(0, 8);
          const quote = pos.quote;
          const priceFormatted = quote
            ? formatCurrency(quote.price, quote.currency)
            : '—';
          const dateFormatted = quote?.asOf ? formatDate(quote.asOf) : '—';
          const source = quote?.source === 'YAHOO' || (pos.currency === 'USD' && quote?.source === 'BRAPI')
            ? 'Yahoo Finance'
            : (quote?.source || (quote ? 'BRAPI EOD' : '—'));

          return (
            <div
              key={pos.assetId}
              style={{
                backgroundColor: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: `${borderRadius.lg}px`,
                padding: `${spacing.md}px`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                minHeight: '56px',
              }}
              data-testid={`quote-mobile-card-${ticker}`}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '1.0625rem', color: colors.textPrimary }}>
                    {ticker}
                  </span>
                  <CopyTickerButton ticker={ticker} />
                  {getStatusBadge(pos)}
                </div>
                <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: '2px' }}>
                  {quote ? `${dateFormatted} • ${source}` : isConfigured ? 'Sem cotação disponível' : 'Requer autenticação BRAPI'}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span style={{ fontWeight: 800, fontSize: '1.125rem', color: colors.textPrimary, display: 'block' }}>
                  {priceFormatted}
                </span>
                <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                  {pos.currency}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
