import React, { useState } from 'react';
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
} from '@atlas/ui';
import { useForeignPerformanceHistory } from '../hooks';
import type { ForeignPerformancePeriodType } from '../types';

export interface ForeignPerformanceHistorySectionProps {
  portfolioId?: string | null;
  style?: React.CSSProperties;
}

const PERIOD_LABELS: Record<ForeignPerformancePeriodType, string> = {
  INCEPTION: 'Desde o Início',
  YTD: 'Ano Atual (YTD)',
  '1Y': '12 Meses',
  CUSTOM: 'Personalizado',
};

export const ForeignPerformanceHistorySection: React.FC<ForeignPerformanceHistorySectionProps> = ({
  portfolioId,
  style,
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<ForeignPerformancePeriodType>('INCEPTION');

  const { data: res, isLoading, isError } = useForeignPerformanceHistory(portfolioId ?? null, {
    period: selectedPeriod,
    currency: 'USD',
  });

  if (!portfolioId) {
    return null;
  }

  if (isLoading) {
    return (
      <Card style={{ marginBottom: `${spacing.lg}px`, ...style }}>
        <Skeleton height={280} />
      </Card>
    );
  }

  if (isError || !res?.data) {
    return (
      <Card style={{ marginBottom: `${spacing.lg}px`, ...style }}>
        <EmptyState
          title="Histórico Internacional Indisponível"
          description="Não foi possível carregar a evolução temporal do portfólio internacional."
        />
      </Card>
    );
  }

  const data = res.data;
  const { totals, confidence, methodology, events } = data;

  const isKnownResultPositive = !totals.knownResult.startsWith('-') && totals.knownResult !== '0.00';
  const isKnownResultNegative = totals.knownResult.startsWith('-');

  return (
    <div
      data-testid="foreign-performance-history-section"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.lg}px`,
        marginBottom: `${spacing.xl}px`,
        ...style,
      }}
    >
      {/* Header & Period Selector Card */}
      <Card>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.md}px`,
            marginBottom: `${spacing.md}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <span style={{ fontSize: '1.5rem' }}>⏳</span>
            <div>
              <h2
                style={{
                  fontSize: '1.125rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  margin: 0,
                }}
                data-testid="foreign-performance-history-title"
              >
                Histórico Internacional & Retorno por Período (USD)
              </h2>
              <span
                style={{
                  fontSize: '0.8125rem',
                  color: colors.textSecondary,
                }}
              >
                {`${data.account.name} · ${data.startDate} até ${data.endDate}`}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <Badge
              variant={confidence.status === 'COMPLETE' ? 'success' : 'warning'}
              data-testid="foreign-performance-history-confidence-badge"
            >
              {confidence.status === 'COMPLETE' ? 'DOCUMENTAÇÃO COMPLETA' : 'CONFIANÇA PARCIAL'}
            </Badge>
          </div>
        </div>

        {/* Period Selector Chips */}
        <div
          data-testid="foreign-performance-history-period-selector"
          style={{
            display: 'flex',
            gap: `${spacing.xs}px`,
            flexWrap: 'wrap',
            paddingBottom: `${spacing.sm}px`,
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          {(['INCEPTION', 'YTD', '1Y'] as ForeignPerformancePeriodType[]).map((periodKey) => {
            const isActive = selectedPeriod === periodKey;
            return (
              <button
                key={periodKey}
                type="button"
                data-testid={`foreign-performance-history-period-${periodKey}`}
                onClick={() => setSelectedPeriod(periodKey)}
                style={{
                  padding: `${spacing.xs}px ${spacing.md}px`,
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${isActive ? colors.accent : colors.border}`,
                  backgroundColor: isActive ? `${colors.accent}18` : 'transparent',
                  color: isActive ? colors.accent : colors.textPrimary,
                  fontWeight: isActive ? 600 : 400,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease-in-out',
                }}
              >
                {PERIOD_LABELS[periodKey]}
              </button>
            );
          })}
        </div>

        {/* Confidence Notice Banner if Partial */}
        {confidence.status === 'PARTIAL' && (
          <div
            data-testid="foreign-performance-history-documentary-warning"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: `${spacing.sm}px`,
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: `${borderRadius.md}px`,
              padding: `${spacing.md}px`,
              marginTop: `${spacing.md}px`,
            }}
          >
            <span style={{ fontSize: '1.25rem' }}>⚠️</span>
            <div style={{ fontSize: '0.8125rem', color: '#92400e', lineHeight: 1.4 }}>
              <strong>Atenção Metodológica:</strong> {confidence.warning}
              <div style={{ marginTop: `${spacing.xs}px`, color: '#78350f' }}>
                {methodology.twrReason}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Summary Stat Cards */}
      <div
        data-testid="foreign-performance-history-summary-cards"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: `${spacing.md}px`,
        }}
      >
        <StatCard
          label="Valor Inicial"
          value={formatCurrency(totals.startingMarketValue, 'USD')}
          subValue={`Em ${data.startDate}`}
        />
        <StatCard
          label="Valor Final"
          value={formatCurrency(totals.endingMarketValue, 'USD')}
          subValue={`Em ${data.endDate}`}
        />
        <StatCard
          label="Aportes no Período"
          value={formatCurrency(totals.netContributions, 'USD')}
          subValue="Compras de ativos (saída de caixa)"
        />
        <Card
          data-testid="foreign-performance-history-known-result"
          style={{
            borderLeft: `4px solid ${
              isKnownResultPositive
                ? colors.positive
                : isKnownResultNegative
                ? colors.negative
                : colors.border
            }`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {methodology.primaryMetricLabel}
          </div>
          <div
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              marginTop: `${spacing.xs}px`,
              color: isKnownResultPositive
                ? colors.positive
                : isKnownResultNegative
                ? colors.negative
                : colors.textPrimary,
            }}
          >
            {formatCurrency(totals.knownResult, 'USD')}
          </div>
          <div
            style={{
              fontSize: '0.8125rem',
              marginTop: `${spacing.xs}px`,
              color: isKnownResultPositive
                ? colors.positive
                : isKnownResultNegative
                ? colors.negative
                : colors.textSecondary,
            }}
          >
            {totals.knownResultPercent
              ? `${isKnownResultPositive ? '+' : ''}${formatPercentage(totals.knownResultPercent)} sobre base`
              : 'Variação patrimonial + Proventos'}
          </div>
        </Card>
      </div>

      {/* Secondary Metrics: Income & Corporate Actions Policy */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: `${spacing.md}px`,
        }}
      >
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: `${spacing.sm}px` }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
              💵 Proventos no Período
            </span>
            <Badge variant="neutral">Caixa Líquido</Badge>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px`, fontSize: '0.8125rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: colors.textSecondary }}>Proventos Brutos:</span>
              <span style={{ fontWeight: 600, color: colors.textPrimary }}>
                {formatCurrency(totals.grossIncome, 'USD')}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: colors.textSecondary }}>Retenção Exterior (30%):</span>
              <span style={{ color: colors.negative }}>
                {`-${formatCurrency(totals.foreignWithholding, 'USD')}`}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingTop: `${spacing.xs}px`,
                borderTop: `1px solid ${colors.border}`,
                fontWeight: 700,
              }}
            >
              <span style={{ color: colors.textPrimary }}>Proventos Líquidos:</span>
              <span style={{ color: colors.positive }}>
                {formatCurrency(totals.netIncome, 'USD')}
              </span>
            </div>
          </div>
        </Card>

        <Card data-testid="foreign-performance-history-corporate-actions">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: `${spacing.sm}px` }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
              🧩 Neutralidade de Eventos Corporativos
            </span>
            <Badge variant="info">Auditado</Badge>
          </div>
          <p style={{ fontSize: '0.8125rem', color: colors.textSecondary, margin: 0, lineHeight: 1.45 }}>
            {methodology.corporateActionPolicy}
          </p>
        </Card>
      </div>

      {/* Timeline of Events in Period */}
      <Card data-testid="foreign-performance-history-timeline">
        <div style={{ marginBottom: `${spacing.md}px` }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary, margin: 0 }}>
            {`Linha do Tempo de Eventos no Período (${events.length})`}
          </h3>
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Transações primárias, proventos e eventos corporativos auditados cronologicamente
          </span>
        </div>

        {events.length === 0 ? (
          <div style={{ textAlign: 'center', padding: `${spacing.lg}px`, color: colors.textSecondary, fontSize: '0.875rem' }}>
            Nenhum evento registrado no período selecionado.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${colors.border}`, textAlign: 'left', color: colors.textSecondary }}>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>Data</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>Tipo</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>Ativo</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>Quantidade / Detalhe</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right' }}>Valor Bruto</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right' }}>Retenção Ext.</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right' }}>Valor Líquido</th>
                  <th style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>Impacto no Período</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => {
                  const isBuy = ev.type === 'BUY';
                  const isDiv = ev.type === 'DIVIDEND';
                  const isSplit = ev.type === 'SPLIT';

                  return (
                    <tr
                      key={ev.id}
                      data-testid={`foreign-history-event-${ev.id}`}
                      style={{ borderBottom: `1px solid ${colors.border}` }}
                    >
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, whiteSpace: 'nowrap' }}>
                        {ev.date}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>
                        <Badge
                          variant={
                            isBuy ? 'neutral' : isDiv ? 'success' : isSplit ? 'info' : 'default'
                          }
                        >
                          {ev.type}
                        </Badge>
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, fontWeight: 600 }}>
                        {ev.ticker}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, color: colors.textSecondary }}>
                        {isSplit
                          ? `Split ${ev.splitRatio}`
                          : isBuy
                          ? `${ev.quantity ?? ''} @ $${ev.unitPrice ?? ''}`
                          : ev.notes}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right' }}>
                        {ev.grossAmount ? formatCurrency(ev.grossAmount, 'USD') : '—'}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right', color: colors.negative }}>
                        {ev.foreignWithholding ? `-${formatCurrency(ev.foreignWithholding, 'USD')}` : '—'}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px`, textAlign: 'right', fontWeight: 600 }}>
                        {ev.netAmount ? formatCurrency(ev.netAmount, 'USD') : '—'}
                      </td>
                      <td style={{ padding: `${spacing.xs}px ${spacing.sm}px` }}>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            color:
                              ev.impact === 'CONTRIBUTION'
                                ? colors.textSecondary
                                : ev.impact === 'INCOME'
                                ? colors.positive
                                : colors.textSecondary,
                          }}
                        >
                          {ev.impact === 'CONTRIBUTION'
                            ? 'Aporte (Saída)'
                            : ev.impact === 'INCOME'
                            ? 'Provento (Entrada)'
                            : 'Neutro (Ajuste)'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Tax Disclaimer Footer */}
      <div
        data-testid="foreign-performance-history-tax-disclaimer"
        style={{
          fontSize: '0.75rem',
          color: colors.textSecondary,
          textAlign: 'center',
          padding: `0 ${spacing.md}px`,
        }}
      >
        {confidence.taxDisclaimer} · {confidence.safeCopy}
      </div>
    </div>
  );
};
