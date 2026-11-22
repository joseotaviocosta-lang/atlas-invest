import React from 'react';
import {
  colors,
  borderRadius,
  spacing,
  formatQuantity,
  formatCurrency,
  formatCivilDateDisplay,
} from '@atlas/ui';
import { Card, Badge, StatCard } from '../../../components/ui';
import type {
  AvenueStatementReconciliationResult,
  AvenuePositionReconciliationStatus,
  AvenueReconciliationReason,
} from '../types';

export interface AvenueStatementReconciliationSectionProps {
  reconciliation?: AvenueStatementReconciliationResult;
}

function getPositionStatusBadge(status: AvenuePositionReconciliationStatus) {
  switch (status) {
    case 'MATCHED':
      return { variant: 'positive' as const, label: 'Conciliada' };
    case 'QUANTITY_MISMATCH':
      return { variant: 'warning' as const, label: 'Qtd Divergente' };
    case 'STATEMENT_POSITION_ONLY':
      return { variant: 'neutral' as const, label: 'Apenas no Extrato' };
    case 'LEDGER_POSITION_ONLY':
      return { variant: 'neutral' as const, label: 'Apenas no Atlas' };
    case 'ASSET_UNRESOLVED':
      return { variant: 'negative' as const, label: 'Não Catalogado' };
    case 'CURRENCY_MISMATCH':
      return { variant: 'negative' as const, label: 'Moeda Divergente' };
    default:
      return { variant: 'neutral' as const, label: status };
  }
}

function getReasonExplanation(reason: AvenueReconciliationReason, status: AvenuePositionReconciliationStatus): string {
  switch (reason) {
    case 'HISTORICAL_ACTIVITY_MISSING':
      return 'Histórico incompleto (faltam compras/operações anteriores no livro-razão).';
    case 'PARTIAL_LEDGER_HISTORY':
      return 'Histórico parcial importado.';
    case 'NO_LEDGER_HISTORY':
      return 'Nenhuma operação de custódia registrada no livro-razão.';
    case 'ASSET_NOT_MAPPED':
      return 'Ativo não cadastrado no catálogo do Atlas.';
    case 'ACCOUNT_NOT_MAPPED':
      return 'Conta Avenue não vinculada.';
    case 'MATCHED':
      return 'Posição 100% conciliada com o extrato.';
    case 'UNKNOWN':
    default:
      return status === 'ASSET_UNRESOLVED'
        ? 'Ativo não localizado no catálogo.'
        : 'Verificação documental necessária.';
  }
}

export const AvenueStatementReconciliationSection: React.FC<
  AvenueStatementReconciliationSectionProps
> = ({ reconciliation }) => {
  if (!reconciliation) {
    return null;
  }

  const { items, cash, summary, asOfDate, currency, account } = reconciliation;

  return (
    <Card
      data-testid="avenue-reconciliation-section"
      style={{
        padding: `${spacing.lg}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.md}px`,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: `${spacing.sm}px`,
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: '1rem', color: colors.textPrimary }}>
            Conciliação de Custódia e Caixa (Avenue vs. Atlas)
          </div>
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
            Data-base de conciliação:{' '}
            <strong style={{ color: colors.textPrimary }}>
              {formatCivilDateDisplay(asOfDate)} (Fechamento do Extrato)
            </strong>
            {' · '}Conta:{' '}
            <strong style={{ color: colors.textPrimary }}>{account.label}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: `${spacing.xs}px`, alignItems: 'center' }}>
          <Badge variant="neutral">Diagnóstico Somente Leitura</Badge>
          <Badge variant={account.status === 'RESOLVED' ? 'positive' : 'warning'}>
            {account.status === 'RESOLVED' ? 'Conta Vinculada' : 'Conta Não Mapeada'}
          </Badge>
        </div>
      </div>

      {/* Explanatory Banner */}
      <div
        data-testid="avenue-reconciliation-banner"
        style={{
          fontSize: '0.8125rem',
          color: colors.textPrimary,
          backgroundColor: `${colors.accent}12`,
          border: `1px solid ${colors.accent}40`,
          padding: `${spacing.sm}px ${spacing.md}px`,
          borderRadius: `${borderRadius.sm}px`,
          lineHeight: '1.4',
        }}
      >
        Este extrato mostra o estado de custódia em <strong>{formatCivilDateDisplay(asOfDate)}</strong>. O Atlas
        compara esse snapshot com o histórico que já foi importado. Diferenças não geram operações
        automaticamente.
      </div>

      {/* 5 Summary Cards */}
      <div
        data-testid="avenue-reconciliation-summary-cards"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: `${spacing.sm}px`,
        }}
      >
        <StatCard
          label="Total no Extrato"
          value={String(summary.totalStatementPositions)}
          changeType="neutral"
        />
        <StatCard
          label="Conciliadas"
          value={String(summary.matched)}
          changeType={summary.matched > 0 ? 'positive' : 'neutral'}
        />
        <StatCard
          label="Qtd Divergente"
          value={String(summary.quantityMismatch)}
          changeType={summary.quantityMismatch > 0 ? 'neutral' : 'neutral'}
        />
        <StatCard
          label="Apenas Extrato / Não Cat."
          value={String(summary.statementOnly + summary.unresolvedAssets)}
          changeType="neutral"
        />
        <StatCard
          label="Caixa Conciliado"
          value={cash.status === 'CASH_MATCHED' ? 'Conciliado' : 'Incompleto'}
          changeType={cash.status === 'CASH_MATCHED' ? 'positive' : 'neutral'}
        />
      </div>

      {/* Positions Diagnostic Table */}
      <div style={{ marginTop: `${spacing.xs}px` }}>
        <div
          style={{
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: colors.textPrimary,
            marginBottom: `${spacing.xs}px`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>Diagnóstico Detalhado por Posição ({items.length})</span>
          <span style={{ fontSize: '0.75rem', fontWeight: 400, color: colors.textSecondary }}>
            Zero alterações automáticas no livro-razão
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table
            data-testid="avenue-reconciliation-positions-table"
            style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', textAlign: 'left' }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: `${colors.border}20`,
                  borderBottom: `1px solid ${colors.border}`,
                }}
              >
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Ativo</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Descrição</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>
                  Qtd Extrato
                </th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>
                  Qtd Atlas
                </th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>
                  Delta
                </th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'center' }}>
                  Status
                </th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Diagnóstico / Motivo</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const badge = getPositionStatusBadge(item.status);
                const explanation = getReasonExplanation(item.reason, item.status);
                const isMismatch = item.status === 'QUANTITY_MISMATCH';
                const isResolvedInAtlas = item.ledgerQuantity !== null;

                return (
                  <tr
                    key={item.ticker}
                    data-testid={`reconciliation-row-${item.ticker}`}
                    style={{
                      borderBottom: `1px solid ${colors.border}40`,
                      backgroundColor: isMismatch ? `${colors.warning}08` : undefined,
                    }}
                  >
                    <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>
                      <span style={{ color: colors.textPrimary }}>{item.ticker}</span>
                      {item.exchange && (
                        <span
                          style={{
                            fontSize: '0.6875rem',
                            color: colors.textSecondary,
                            marginLeft: '4px',
                          }}
                        >
                          ({item.exchange})
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        padding: '0.5rem 0.75rem',
                        color: colors.textSecondary,
                        maxWidth: '200px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={item.description}
                    >
                      {item.description || '—'}
                    </td>
                    <td
                      style={{
                        padding: '0.5rem 0.75rem',
                        textAlign: 'right',
                        fontWeight: 600,
                        color: colors.textPrimary,
                      }}
                    >
                      {formatQuantity(item.statementQuantity)}
                    </td>
                    <td
                      style={{
                        padding: '0.5rem 0.75rem',
                        textAlign: 'right',
                        color: isResolvedInAtlas ? colors.textPrimary : colors.textSecondary,
                        fontWeight: isResolvedInAtlas ? 600 : 400,
                      }}
                    >
                      {item.ledgerQuantity !== null ? formatQuantity(item.ledgerQuantity) : '—'}
                    </td>
                    <td
                      style={{
                        padding: '0.5rem 0.75rem',
                        textAlign: 'right',
                        fontWeight: 600,
                        color:
                          item.deltaQuantity && item.deltaQuantity !== '0'
                            ? colors.warning
                            : colors.positive,
                      }}
                    >
                      {item.deltaQuantity
                        ? `${Number(item.deltaQuantity) > 0 ? '+' : ''}${formatQuantity(item.deltaQuantity)}`
                        : '—'}
                    </td>
                    <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td
                      style={{
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.75rem',
                        color: colors.textSecondary,
                      }}
                    >
                      {explanation}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cash Diagnostic Card */}
      <div
        data-testid="avenue-reconciliation-cash-card"
        style={{
          marginTop: `${spacing.xs}px`,
          padding: `${spacing.md}px`,
          backgroundColor: `${colors.border}15`,
          borderRadius: `${borderRadius.sm}px`,
          border: `1px solid ${colors.border}`,
          display: 'flex',
          flexDirection: 'column',
          gap: `${spacing.sm}px`,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.xs}px`,
          }}
        >
          <div style={{ fontWeight: 600, fontSize: '0.875rem', color: colors.textPrimary }}>
            Diagnóstico de Conciliação de Caixa ({currency})
          </div>
          <Badge variant={cash.status === 'CASH_MATCHED' ? 'positive' : 'neutral'}>
            {cash.status === 'CASH_MATCHED' ? 'Caixa Conciliado' : 'Histórico Incompleto'}
          </Badge>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: `${spacing.md}px`,
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
              Saldo em Caixa no Extrato (Total)
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.textPrimary }}>
              {formatCurrency(cash.statementTotalCash, currency)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
              Saldo em Caixa Reconstruído no Atlas
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.textSecondary }}>
              {cash.ledgerCash !== null ? formatCurrency(cash.ledgerCash, currency) : '—'}
            </div>
          </div>
        </div>

        {/* Breakdown components */}
        {cash.components.length > 0 && (
          <div style={{ marginTop: `${spacing.xs}px` }}>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: colors.textSecondary,
                marginBottom: '4px',
              }}
            >
              Composição Documentada no Extrato:
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: `${spacing.sm}px`,
              }}
            >
              {cash.components.map((c, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.75rem',
                    padding: '2px 8px',
                    backgroundColor: colors.surface,
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}60`,
                    color: colors.textPrimary,
                  }}
                >
                  <span style={{ color: colors.textSecondary }}>{c.description}: </span>
                  <strong>{formatCurrency(c.amount, currency)}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            fontSize: '0.6875rem',
            color: colors.textSecondary,
            lineHeight: '1.4',
            marginTop: '2px',
          }}
        >
          ℹ️ {cash.notes}
        </div>
      </div>
    </Card>
  );
};
