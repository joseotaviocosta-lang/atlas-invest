import React, { useState } from 'react';
import type { PositionValuationDto } from '../types';
import { Card, Badge, EmptyState, CopyTickerButton } from '../../../components/ui';
import { PositionDetailModal } from './PositionDetailModal';
import { colors, spacing, borderRadius, formatCurrency, formatQuantity, formatPercentage } from '@atlas/ui';
import { portfolioApi } from '../api';
import { buildExportFileName, downloadBlobAsFile } from '../export-utils';

interface PositionsTableProps {
  positions: PositionValuationDto[];
  isLoading?: boolean;
  totalMarketValue?: string | null;
  portfolioId?: string | null;
  portfolioName?: string | null;
}

export const PositionsTable: React.FC<PositionsTableProps> = ({
  positions,
  isLoading = false,
  totalMarketValue,
  portfolioId,
  portfolioName,
}) => {
  const [selectedPosition, setSelectedPosition] = useState<PositionValuationDto | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();
  const [exportPeriod, setExportPeriod] = useState<'ALL' | 'CURRENT_YEAR' | 'PREVIOUS_YEAR' | 'CUSTOM'>('ALL');
  const [customFromDate, setCustomFromDate] = useState<string>('');
  const [customToDate, setCustomToDate] = useState<string>('');

  const handleExportExcel = async () => {
    if (!portfolioId || isExporting) return;
    setIsExporting(true);
    setExportError(null);
    setExportSuccessMessage(null);

    let range: { fromDate?: string; toDate?: string } | undefined;
    let dateSuffix: string | null = null;

    if (exportPeriod === 'CURRENT_YEAR') {
      range = { fromDate: `${currentYear}-01-01`, toDate: `${currentYear}-12-31` };
      dateSuffix = `${currentYear}-01-01_a_${currentYear}-12-31`;
    } else if (exportPeriod === 'PREVIOUS_YEAR') {
      const prevYear = currentYear - 1;
      range = { fromDate: `${prevYear}-01-01`, toDate: `${prevYear}-12-31` };
      dateSuffix = `${prevYear}-01-01_a_${prevYear}-12-31`;
    } else if (exportPeriod === 'CUSTOM') {
      if (customFromDate && customToDate && customFromDate > customToDate) {
        setExportError('A data inicial deve ser menor ou igual à data final.');
        setIsExporting(false);
        return;
      }
      range = {
        fromDate: customFromDate || undefined,
        toDate: customToDate || undefined,
      };
      if (customFromDate && customToDate) {
        dateSuffix = `${customFromDate}_a_${customToDate}`;
      } else if (customFromDate) {
        dateSuffix = `desde_${customFromDate}`;
      } else if (customToDate) {
        dateSuffix = `ate_${customToDate}`;
      }
    }

    try {
      const blob = await portfolioApi.exportPositionsExcel(portfolioId, range);
      const filename = buildExportFileName(portfolioName, dateSuffix);
      downloadBlobAsFile(blob, filename);
      setExportSuccessMessage(`Arquivo ${filename} exportado com sucesso!`);
      setTimeout(() => setExportSuccessMessage(null), 5000);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Falha ao exportar posições para Excel.');
      setTimeout(() => setExportError(null), 6000);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isLoading && positions.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Nenhuma posição em custódia"
          description="Sua carteira ainda não possui ativos com saldo positivo no ledger."
        />
      </Card>
    );
  }

  const getAssetTypeLabel = (type?: string | null) => {
    switch (type) {
      case 'STOCK':
        return 'Ação';
      case 'FII':
        return 'FII';
      case 'ETF':
        return 'ETF';
      case 'BDR':
        return 'BDR';
      case 'FIXED_INCOME':
        return 'Renda Fixa';
      case 'TREASURY':
        return 'Tesouro';
      case 'CRYPTO':
        return 'Cripto';
      default:
        return type || 'Ativo';
    }
  };

  return (
    <div>
      {/* Positions Header & Actions Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: `${spacing.sm}px`,
          flexWrap: 'wrap',
          gap: `${spacing.sm}px`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
            Posições em Custódia
          </h3>
          <Badge variant="neutral">{positions.length}</Badge>
        </div>

        {portfolioId && positions.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {/* Period Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <label
                htmlFor="export-period-select"
                style={{ fontSize: '0.75rem', color: colors.textSecondary, fontWeight: 600 }}
              >
                Período:
              </label>
              <select
                id="export-period-select"
                value={exportPeriod}
                onChange={(e) => setExportPeriod(e.target.value as any)}
                data-testid="export-period-select"
                style={{
                  padding: '5px 8px',
                  borderRadius: `${borderRadius.sm}px`,
                  border: `1px solid ${colors.border}`,
                  backgroundColor: colors.surface,
                  color: colors.textPrimary,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  minHeight: '34px',
                }}
              >
                <option value="ALL">Todo o Histórico (padrão)</option>
                <option value="CURRENT_YEAR">Ano Atual ({currentYear})</option>
                <option value="PREVIOUS_YEAR">Ano Anterior ({currentYear - 1})</option>
                <option value="CUSTOM">Personalizado...</option>
              </select>
            </div>

            {/* Custom Date Inputs when CUSTOM is selected */}
            {exportPeriod === 'CUSTOM' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="date"
                  value={customFromDate}
                  onChange={(e) => setCustomFromDate(e.target.value)}
                  data-testid="export-from-date"
                  placeholder="De"
                  style={{
                    padding: '4px 6px',
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}`,
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                    fontSize: '0.75rem',
                    minHeight: '34px',
                  }}
                />
                <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>até</span>
                <input
                  type="date"
                  value={customToDate}
                  onChange={(e) => setCustomToDate(e.target.value)}
                  data-testid="export-to-date"
                  placeholder="Até"
                  style={{
                    padding: '4px 6px',
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}`,
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                    fontSize: '0.75rem',
                    minHeight: '34px',
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              data-testid="export-excel-button"
              title="Exportar posições, proventos e movimentações para planilha Excel (.xlsx) (Ctrl+E)"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${colors.border}`,
                backgroundColor: isExporting ? colors.surfaceElevated : colors.surface,
                color: colors.textPrimary,
                cursor: isExporting ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease',
                minHeight: '34px',
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke={colors.positive}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="13" x2="16" y2="13" />
                <line x1="8" y1="17" x2="16" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              <span>{isExporting ? 'Exportando...' : 'Exportar para Excel'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Export Feedback Messages */}
      {exportSuccessMessage && (
        <div
          data-testid="export-excel-success-msg"
          style={{
            padding: '8px 14px',
            marginBottom: `${spacing.sm}px`,
            borderRadius: `${borderRadius.md}px`,
            backgroundColor: `${colors.positive}15`,
            border: `1px solid ${colors.positive}40`,
            color: colors.positive,
            fontSize: '0.8125rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>✓</span>
          <span>{exportSuccessMessage}</span>
        </div>
      )}

      {exportError && (
        <div
          data-testid="export-excel-error-msg"
          style={{
            padding: '8px 14px',
            marginBottom: `${spacing.sm}px`,
            borderRadius: `${borderRadius.md}px`,
            backgroundColor: `${colors.negative}15`,
            border: `1px solid ${colors.negative}40`,
            color: colors.negative,
            fontSize: '0.8125rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>⚠</span>
          <span>{exportError}</span>
        </div>
      )}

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
                <th style={{ padding: '14px 16px', fontWeight: 600 }}>Tipo</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Qtd.</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Preço Médio</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Cotação Atual</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Valor Total</th>
                <th style={{ padding: '14px 16px', fontWeight: 600, textAlign: 'right' }}>Resultado</th>
                <th style={{ padding: '14px 20px', fontWeight: 600, textAlign: 'right' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((pos) => {
                const ticker = pos.ticker || pos.assetId.slice(0, 8);
                const isIncompleteCost = pos.costBasisStatus === 'INCOMPLETE';
                const avgPriceFormatted = pos.averageCost
                  ? formatCurrency(pos.averageCost.amount, pos.averageCost.currency)
                  : isIncompleteCost
                    ? '— (Pendente)'
                    : '—';
                const currentPriceFormatted = pos.quote
                  ? formatCurrency(pos.quote.price, pos.quote.currency)
                  : '—';
                const marketValueFormatted = pos.marketValue
                  ? formatCurrency(pos.marketValue.amount, pos.marketValue.currency)
                  : '—';

                const unrealizedAmount = pos.unrealizedGainLoss
                  ? formatCurrency(pos.unrealizedGainLoss.amount, pos.unrealizedGainLoss.currency)
                  : null;
                const unrealizedPercent = pos.unrealizedGainLossPercent
                  ? formatPercentage(pos.unrealizedGainLossPercent, { showSign: true })
                  : null;

                const isPositive = pos.unrealizedGainLoss
                  ? !pos.unrealizedGainLoss.amount.startsWith('-') && pos.unrealizedGainLoss.amount !== '0'
                  : false;
                const isNegative = pos.unrealizedGainLoss
                  ? pos.unrealizedGainLoss.amount.startsWith('-')
                  : false;

                const resultColor = isPositive ? colors.positive : isNegative ? colors.negative : colors.textSecondary;

                return (
                  <tr
                    key={pos.assetId}
                    onClick={() => setSelectedPosition(pos)}
                    style={{
                      borderBottom: `1px solid ${colors.border}`,
                      transition: 'background-color 0.15s ease',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '16px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <a
                          href={`#/assets/${encodeURIComponent(pos.assetId)}`}
                          onClick={(event) => event.stopPropagation()}
                          data-testid={`open-asset-${ticker}`}
                          style={{
                            fontWeight: 600,
                            color: colors.accent,
                            fontSize: '0.9375rem',
                            textDecoration: 'underline',
                          }}
                        >
                          {ticker}
                        </a>
                        <CopyTickerButton ticker={ticker} />
                      </div>
                    </td>
                    <td style={{ padding: '16px 16px' }}>
                      <Badge variant="neutral">{getAssetTypeLabel(pos.assetType)}</Badge>
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right', fontWeight: 500, color: colors.textPrimary }}>
                      {formatQuantity(pos.quantity)}
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right', color: isIncompleteCost ? colors.warning : colors.textSecondary }}>
                      {avgPriceFormatted}
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right', fontWeight: 600, color: colors.textPrimary }}>
                      {currentPriceFormatted}
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right', fontWeight: 700, color: colors.textPrimary }}>
                      {marketValueFormatted}
                    </td>
                    <td style={{ padding: '16px 16px', textAlign: 'right' }}>
                      {unrealizedAmount ? (
                        <div>
                          <div style={{ fontWeight: 600, color: resultColor }}>{unrealizedAmount}</div>
                          {unrealizedPercent && (
                            <div style={{ fontSize: '0.75rem', color: resultColor }}>{unrealizedPercent}</div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: colors.textSecondary }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                      {pos.quote ? (
                        <Badge variant={pos.quote.freshness === 'FRESH' ? 'positive' : 'warning'}>
                          {pos.quote.freshness === 'FRESH' ? 'Em dia' : 'D-1'}
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Sem cotação</Badge>
                      )}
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
        data-testid="positions-mobile-list"
      >
        {positions.map((pos) => {
          const ticker = pos.ticker || pos.assetId.slice(0, 8);
          const isIncompleteCost = pos.costBasisStatus === 'INCOMPLETE';
          const currentPriceFormatted = pos.quote
            ? formatCurrency(pos.quote.price, pos.quote.currency)
            : '—';
          const avgPriceFormatted = pos.averageCost
            ? formatCurrency(pos.averageCost.amount, pos.averageCost.currency)
            : isIncompleteCost
              ? '— (Pendente)'
              : '—';
          const marketValueFormatted = pos.marketValue
            ? formatCurrency(pos.marketValue.amount, pos.marketValue.currency)
            : '—';
          const unrealizedAmount = pos.unrealizedGainLoss
            ? formatCurrency(pos.unrealizedGainLoss.amount, pos.unrealizedGainLoss.currency)
            : null;
          const unrealizedPercent = pos.unrealizedGainLossPercent
            ? formatPercentage(pos.unrealizedGainLossPercent, { showSign: true })
            : null;

          const isPositive = pos.unrealizedGainLoss
            ? !pos.unrealizedGainLoss.amount.startsWith('-') && pos.unrealizedGainLoss.amount !== '0'
            : false;
          const isNegative = pos.unrealizedGainLoss
            ? pos.unrealizedGainLoss.amount.startsWith('-')
            : false;
          const resultColor = isPositive ? colors.positive : isNegative ? colors.negative : colors.textSecondary;

          const weightPercent =
            (pos as unknown as { weightPercent?: string }).weightPercent ||
            (pos.marketValue && totalMarketValue && Number(totalMarketValue) > 0
              ? `${((Number(pos.marketValue.amount) / Number(totalMarketValue)) * 100).toFixed(1)}%`
              : null);

          return (
            <div
              key={pos.assetId}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedPosition(pos)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedPosition(pos);
                }
              }}
              data-testid={`position-mobile-card-${ticker}`}
              style={{
                backgroundColor: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: `${borderRadius.lg}px`,
                padding: `${spacing.md}px`,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                minHeight: '64px',
                transition: 'transform 0.1s ease, border-color 0.15s ease',
                outline: 'none',
              }}
            >
              {/* Card Header: Ticker, Type, and Total Market Value */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <a
                      href={`#/assets/${encodeURIComponent(pos.assetId)}`}
                      onClick={(event) => event.stopPropagation()}
                      data-testid={`open-asset-mobile-${ticker}`}
                      style={{
                        fontWeight: 800,
                        fontSize: '1.0625rem',
                        color: colors.accent,
                        textDecoration: 'underline',
                      }}
                    >
                      {ticker}
                    </a>
                    <CopyTickerButton ticker={ticker} />
                    <Badge variant="neutral">{getAssetTypeLabel(pos.assetType)}</Badge>
                    {pos.quote && (
                      <Badge variant={pos.quote.freshness === 'FRESH' ? 'positive' : 'warning'}>
                        {pos.quote.freshness === 'FRESH' ? 'Em dia' : 'D-1'}
                      </Badge>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
                    {`${formatQuantity(pos.quantity)} un. • PM: ${avgPriceFormatted}`}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 800, fontSize: '1.0625rem', color: colors.textPrimary }}>
                    {marketValueFormatted}
                  </div>
                  {unrealizedAmount && (
                    <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: resultColor }}>
                      {unrealizedAmount} ({unrealizedPercent})
                    </div>
                  )}
                </div>
              </div>

              {/* Card Footer: Current Price, Share/Weight, and Tap Cue */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '6px',
                  borderTop: `1px solid ${colors.border}40`,
                  fontSize: '0.75rem',
                  color: colors.textSecondary,
                }}
              >
                <div>
                  Cotação: <strong style={{ color: colors.textPrimary }}>{currentPriceFormatted}</strong>
                  {weightPercent && ` • Peso: ${weightPercent}`}
                </div>
                <span style={{ fontSize: '0.75rem', color: colors.accent, fontWeight: 500 }}>
                  Ver detalhes →
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Position Detail Modal / Sheet */}
      <PositionDetailModal
        position={selectedPosition}
        isOpen={selectedPosition !== null}
        onClose={() => setSelectedPosition(null)}
        totalMarketValue={totalMarketValue}
        portfolioId={portfolioId}
      />
    </div>
  );
};
