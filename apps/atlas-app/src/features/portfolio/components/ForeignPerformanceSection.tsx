import React from 'react';
import {
  Card,
  StatCard,
  Badge,
  Skeleton,
  EmptyState,
} from '../../../components/ui';
import {
  colors,
  spacing,
  borderRadius,
  formatCurrency,
  formatPercentage,
  formatQuantity,
} from '@atlas/ui';
import { useForeignPerformance } from '../hooks';
import type { ForeignPerformancePosition } from '../types';

export interface ForeignPerformanceSectionProps {
  portfolioId?: string | null;
  style?: React.CSSProperties;
}

export const ForeignPerformanceSection: React.FC<ForeignPerformanceSectionProps> = ({
  portfolioId,
  style,
}) => {
  const { data: perfRes, isLoading, isError } = useForeignPerformance(portfolioId ?? null);

  if (!portfolioId) {
    return null;
  }

  if (isLoading) {
    return (
      <Card style={{ marginBottom: `${spacing.lg}px`, ...style }}>
        <Skeleton height={320} />
      </Card>
    );
  }

  if (isError || !perfRes?.data) {
    return (
      <Card style={{ marginBottom: `${spacing.lg}px`, ...style }}>
        <EmptyState
          title="Desempenho Internacional Indisponível"
          description="Não foi possível calcular o desempenho da carteira internacional no momento."
        />
      </Card>
    );
  }

  const perf = perfRes.data;
  const { totals, confidence, positions, corporateActions } = perf;

  const isUnrealizedPositive = !totals.unrealizedGainLoss.startsWith('-') && totals.unrealizedGainLoss !== '0.00';
  const isUnrealizedNegative = totals.unrealizedGainLoss.startsWith('-');

  const isTotalReturnPositive = !totals.totalReturn.startsWith('-') && totals.totalReturn !== '0.00';
  const isTotalReturnNegative = totals.totalReturn.startsWith('-');

  return (
    <div
      data-testid="foreign-performance-section"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.lg}px`,
        marginBottom: `${spacing.xl}px`,
        ...style,
      }}
    >
      {/* Header Card */}
      <Card>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.sm}px`,
            marginBottom: `${spacing.md}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <span style={{ fontSize: '1.5rem' }}>💵</span>
            <div>
              <h2
                style={{
                  fontSize: '1.125rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  margin: 0,
                }}
                data-testid="foreign-performance-title"
              >
                Desempenho Internacional (USD)
              </h2>
              <span
                style={{
                  fontSize: '0.8125rem',
                  color: colors.textSecondary,
                }}
              >
                {`${perf.account.label} · Moeda Nativa ${perf.currency} · Período: ${perf.period}`}
              </span>
            </div>
          </div>

          <Badge
            variant={confidence.status === 'COMPLETE' ? 'success' : 'warning'}
            data-testid="foreign-performance-confidence-badge"
          >
            {confidence.status === 'COMPLETE'
              ? 'Histórico Completo'
              : `Histórico Parcial (${confidence.completeCount} de ${confidence.positionsCount} Reconciliados)`}
          </Badge>
        </div>

        {/* Documentary Warning Banner */}
        {confidence.status === 'PARTIAL' && (
          <div
            data-testid="foreign-performance-documentary-warning"
            style={{
              padding: `${spacing.sm}px ${spacing.md}px`,
              backgroundColor: `${colors.warning}15`,
              borderRadius: `${borderRadius.md}px`,
              border: `1px solid ${colors.warning}40`,
              marginBottom: `${spacing.sm}px`,
            }}
          >
            <div
              style={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: colors.warning,
                marginBottom: '2px',
              }}
            >
              ⚠️ {confidence.warning}
            </div>
            <div
              style={{
                fontSize: '0.8125rem',
                color: colors.textSecondary,
                lineHeight: 1.4,
              }}
            >
              {confidence.safeCopy}
            </div>
          </div>
        )}

        {/* Tax Boundary Disclaimer */}
        <div
          data-testid="foreign-performance-tax-disclaimer"
          style={{
            padding: `${spacing.xs}px ${spacing.sm}px`,
            backgroundColor: `${colors.border}10`,
            borderRadius: `${borderRadius.sm}px`,
            border: `1px solid ${colors.border}`,
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          🛡️ {confidence.taxDisclaimer}
        </div>
      </Card>

      {/* Summary Cards Grid */}
      <div
        data-testid="foreign-performance-summary-cards"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: `${spacing.md}px`,
        }}
      >
        <StatCard
          label="Valor de Mercado"
          value={formatCurrency(totals.marketValue, 'USD')}
          subValue="Posições abertas (USD)"
          changeType="neutral"
        />
        <StatCard
          label="Custo de Aquisição"
          value={formatCurrency(totals.costBasis, 'USD')}
          subValue="Custo histórico carregado"
          changeType="neutral"
        />
        <StatCard
          label="Resultado Não Realizado"
          value={formatCurrency(totals.unrealizedGainLoss, 'USD')}
          subValue={formatPercentage(totals.unrealizedGainLossPercent, { showSign: true })}
          changeType={isUnrealizedPositive ? 'positive' : isUnrealizedNegative ? 'negative' : 'neutral'}
        />
        <StatCard
          label="Proventos Brutos"
          value={formatCurrency(totals.grossIncome, 'USD')}
          subValue="Dividendos recebidos"
          changeType="neutral"
        />
        <StatCard
          label="Retenção no Exterior"
          value={formatCurrency(totals.foreignWithholding, 'USD')}
          subValue="Imposto retido nos EUA (30%)"
          changeType="neutral"
        />
        <StatCard
          label="Proventos Líquidos"
          value={formatCurrency(totals.netIncome, 'USD')}
          subValue="Caixa disponível exterior"
          changeType="positive"
        />
        <StatCard
          label="Retorno Total Conhecido"
          value={formatCurrency(totals.totalReturn, 'USD')}
          subValue={`${formatPercentage(totals.totalReturnPercent, { showSign: true })} (Não Realizado + Líquido)`}
          changeType={isTotalReturnPositive ? 'positive' : isTotalReturnNegative ? 'negative' : 'neutral'}
        />
      </div>

      {/* Corporate Actions Banner (if any) */}
      {corporateActions && corporateActions.length > 0 && (
        <Card data-testid="foreign-performance-corporate-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px`, marginBottom: `${spacing.xs}px` }}>
            <span style={{ fontSize: '1.125rem' }}>🔄</span>
            <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
              Eventos Corporativos Registrados
            </h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px` }}>
            {corporateActions.map((ca, idx) => (
              <div
                key={idx}
                style={{
                  fontSize: '0.8125rem',
                  color: colors.textSecondary,
                  padding: `${spacing.xs}px ${spacing.sm}px`,
                  backgroundColor: `${colors.border}15`,
                  borderRadius: `${borderRadius.sm}px`,
                }}
              >
                <strong style={{ color: colors.textPrimary }}>{ca.ticker}</strong>
                {` — ${ca.type} ${ca.ratio ? `(${ca.ratio})` : ''} em ${ca.tradeDate}: ${ca.notes}`}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Detailed Performance Table */}
      <Card>
        <div style={{ marginBottom: `${spacing.md}px` }}>
          <h3
            style={{
              margin: '0 0 4px 0',
              fontSize: '1rem',
              fontWeight: 600,
              color: colors.textPrimary,
            }}
          >
            Posições Internacionais e Desempenho por Ativo
          </h3>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
            Custo canônico derivado do ledger, cotações de mercado via Yahoo Finance e segregação de proventos e retenções no exterior.
          </p>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table
            data-testid="foreign-performance-table"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.8125rem',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr style={{ borderBottom: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                <th style={{ padding: '8px 10px', fontWeight: 600 }}>Ativo</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Custódia</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Custo Total</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Preço Médio</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Cotação Atual</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Valor Mercado</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Não Realizado</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Proventos (B/R/L)</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Retorno Total</th>
                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'center' }}>Confiança</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((pos: ForeignPerformancePosition) => {
                const isPosUnrealizedPositive = pos.unrealizedGainLoss && !pos.unrealizedGainLoss.startsWith('-') && pos.unrealizedGainLoss !== '0.00';
                const isPosUnrealizedNegative = pos.unrealizedGainLoss && pos.unrealizedGainLoss.startsWith('-');

                const hasIncome = pos.grossIncome && pos.grossIncome !== '0.00';

                return (
                  <tr
                    key={pos.assetId}
                    data-testid={`foreign-performance-row-${pos.ticker}`}
                    style={{
                      borderBottom: `1px solid ${colors.border}40`,
                      transition: 'background-color 0.1s ease',
                    }}
                  >
                    {/* Ativo */}
                    <td style={{ padding: '10px 10px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontWeight: 700, color: colors.textPrimary }}>{pos.ticker}</span>
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              backgroundColor: `${colors.border}30`,
                              color: colors.textSecondary,
                            }}
                          >
                            {pos.exchange}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{pos.name}</span>
                        {pos.hasCorporateAction && (
                          <span style={{ fontSize: '0.6875rem', color: colors.accent, marginTop: '2px' }}>
                            🔄 Split 20:1 aplicado
                          </span>
                        )}
                        {pos.documentaryGap && (
                          <span style={{ fontSize: '0.6875rem', color: colors.warning, marginTop: '2px' }}>
                            ⚠️ {pos.documentaryGap}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Custódia */}
                    <td style={{ padding: '10px 10px', textAlign: 'right', fontWeight: 600, color: colors.textPrimary }}>
                      {formatQuantity(pos.quantity)}
                    </td>

                    {/* Custo Total */}
                    <td style={{ padding: '10px 10px', textAlign: 'right', color: colors.textPrimary }}>
                      {formatCurrency(pos.costBasis, 'USD')}
                    </td>

                    {/* Preço Médio */}
                    <td style={{ padding: '10px 10px', textAlign: 'right', color: colors.textSecondary }}>
                      {formatCurrency(pos.averageCost, 'USD')}
                    </td>

                    {/* Cotação Atual */}
                    <td style={{ padding: '10px 10px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span style={{ fontWeight: 600, color: colors.textPrimary }}>
                          {formatCurrency(pos.currentPrice, 'USD')}
                        </span>
                        <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
                          {pos.quoteSource}
                        </span>
                      </div>
                    </td>

                    {/* Valor Mercado */}
                    <td style={{ padding: '10px 10px', textAlign: 'right', fontWeight: 700, color: colors.textPrimary }}>
                      {formatCurrency(pos.marketValue, 'USD')}
                    </td>

                    {/* Não Realizado */}
                    <td style={{ padding: '10px 10px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span
                          style={{
                            fontWeight: 700,
                            color: isPosUnrealizedPositive
                              ? colors.positive
                              : isPosUnrealizedNegative
                              ? colors.negative
                              : colors.textPrimary,
                          }}
                        >
                          {formatCurrency(pos.unrealizedGainLoss, 'USD')}
                        </span>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            color: isPosUnrealizedPositive
                              ? colors.positive
                              : isPosUnrealizedNegative
                              ? colors.negative
                              : colors.textSecondary,
                          }}
                        >
                          {formatPercentage(pos.unrealizedGainLossPercent, { showSign: true })}
                        </span>
                      </div>
                    </td>

                    {/* Proventos */}
                    <td style={{ padding: '10px 10px', textAlign: 'right', fontSize: '0.75rem' }}>
                      {hasIncome ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <span style={{ fontWeight: 600, color: colors.positive }}>
                            {`Líq: ${formatCurrency(pos.netIncome, 'USD')}`}
                          </span>
                          <span style={{ color: colors.textSecondary }}>
                            {`B: ${formatCurrency(pos.grossIncome, 'USD')} | Ret: ${formatCurrency(pos.foreignWithholding, 'USD')}`}
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: colors.textSecondary }}>—</span>
                      )}
                    </td>

                    {/* Retorno Total */}
                    <td style={{ padding: '10px 10px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span
                          style={{
                            fontWeight: 700,
                            color: pos.totalReturn && !pos.totalReturn.startsWith('-') && pos.totalReturn !== '0.00'
                              ? colors.positive
                              : pos.totalReturn && pos.totalReturn.startsWith('-')
                              ? colors.negative
                              : colors.textPrimary,
                          }}
                        >
                          {formatCurrency(pos.totalReturn, 'USD')}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                          {formatPercentage(pos.totalReturnPercent, { showSign: true })}
                        </span>
                      </div>
                    </td>

                    {/* Confiança */}
                    <td style={{ padding: '10px 10px', textAlign: 'center' }}>
                      <Badge
                        variant={pos.confidence === 'COMPLETE' ? 'success' : 'warning'}
                        data-testid={`confidence-badge-${pos.ticker}`}
                      >
                        {pos.confidence === 'COMPLETE' ? 'Completo' : 'Parcial'}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
