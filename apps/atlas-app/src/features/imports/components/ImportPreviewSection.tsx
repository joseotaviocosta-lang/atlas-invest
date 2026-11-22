import React from 'react';
import {
  colors,
  borderRadius,
  spacing,
  formatCurrency,
  formatQuantity,
  formatCivilDateDisplay,
  institutionDisplayName,
} from '@atlas/ui';
import { Card, Badge, StatCard } from '../../../components/ui';
import { AvenueStatementReconciliationSection } from './AvenueStatementReconciliationSection';
import { getEffectiveRowState } from '../helpers';
import type { PreviewResponse, PreviewCandidate } from '../types';
import type { RowDecisionState } from '../helpers';

export interface ImportPreviewSectionProps {
  preview: PreviewResponse;
  decisions: Record<number, RowDecisionState>;
  onToggleSkip: (rowNumber: number) => void;
  onToggleForce: (rowNumber: number) => void;
}

function formatIssueMessage(issue: { code: string; message: string }): string {
  if (issue.code === 'INVALID_UNIT_PRICE' && (!issue.message || issue.message.includes('""'))) {
    return 'Preço unitário ausente ou inválido';
  }
  if (issue.code === 'INVALID_QUANTITY' && (!issue.message || issue.message.includes('""'))) {
    return 'Quantidade ausente ou inválida';
  }
  return issue.message;
}

function isIncomeEvent(operation: string): boolean {
  return (
    operation === 'DIVIDEND' ||
    operation === 'JCP' ||
    operation === 'INCOME' ||
    operation === 'RENDIMENTO'
  );
}

function isCashEvent(operation: string): boolean {
  return operation === 'DEPOSIT' || operation === 'WITHDRAWAL' || operation === 'FEE';
}

function renderPreviewQuantity(candidate: PreviewCandidate): React.ReactNode {
  if (isIncomeEvent(candidate.operation) || isCashEvent(candidate.operation) || candidate.operation === 'FX') {
    return (
      <span data-testid="preview-qty-na" style={{ color: colors.textSecondary }}>
        —
      </span>
    );
  }
  return formatQuantity(candidate.quantity);
}

function renderPreviewUnitPrice(candidate: PreviewCandidate): React.ReactNode {
  if (isIncomeEvent(candidate.operation) || isCashEvent(candidate.operation) || candidate.operation === 'FX') {
    return (
      <span data-testid="preview-unit-price-na" style={{ color: colors.textSecondary }}>
        —
      </span>
    );
  }
  return formatCurrency(candidate.unitPrice, candidate.currency || 'BRL');
}

function formatWithholdingDisplay(withholding: string | null | undefined, currency: string): string {
  if (withholding === null || withholding === undefined || withholding === '') {
    return '—';
  }
  return formatCurrency(withholding, currency);
}

export const ImportPreviewSection: React.FC<ImportPreviewSectionProps> = ({
  preview,
  decisions,
  onToggleSkip,
  onToggleForce,
}) => {
  const getCandidateBadgeVariant = (candidate: PreviewCandidate, effectiveState: string) => {
    if (effectiveState === 'skipped' || effectiveState === 'auto_skipped') return 'neutral';
    if (effectiveState === 'blocked') return 'negative';
    if (candidate.status === 'READY') return 'positive';
    if (candidate.status === 'DUPLICATE') return 'neutral';
    if (candidate.status === 'NEEDS_REVIEW') return 'warning';
    if (candidate.status === 'INVALID' || candidate.status === 'UNSUPPORTED') return 'negative';
    return 'neutral';
  };

  const getCandidateStatusText = (candidate: PreviewCandidate, effectiveState: string) => {
    if (effectiveState === 'skipped') return 'Ignorada';
    if (effectiveState === 'auto_skipped') return 'Auto-ignorada';
    if (effectiveState === 'blocked') return 'Bloqueada';
    switch (candidate.status) {
      case 'READY':
        return 'Pronta';
      case 'DUPLICATE':
        return 'Duplicada';
      case 'NEEDS_REVIEW':
        return 'Precisa de Revisão';
      case 'INVALID':
        return 'Inválida';
      case 'UNSUPPORTED':
        return 'Não Suportada';
      case 'AMBIGUOUS_ASSET':
        return 'Ativo Ambíguo';
      default:
        return candidate.status;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
      {/* Counters Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: `${spacing.md}px`,
        }}
      >
        <StatCard
          label="Total de Linhas"
          value={String(preview.summary.totalRows)}
          subValue={preview.detectedName ?? preview.fileName}
        />
        <StatCard
          label="Prontas para Importar"
          value={String(preview.summary.ready)}
          changeType="positive"
        />
        <StatCard
          label="Duplicadas"
          value={String(preview.summary.duplicates)}
          subValue="Ignoradas automaticamente"
        />
        <StatCard
          label="Precisam de Revisão"
          value={String(preview.summary.needsReview)}
          changeType={preview.summary.needsReview > 0 ? 'negative' : 'neutral'}
        />
        <StatCard
          label="Inválidas / Erros"
          value={String(preview.summary.invalid + preview.summary.unsupported)}
          changeType={preview.summary.invalid + preview.summary.unsupported > 0 ? 'negative' : 'neutral'}
        />
      </div>

      {/* APP-23B — source and custody are distinct facts */}
      <Card style={{ padding: `${spacing.md}px ${spacing.lg}px` }}>
        <div
          data-testid="import-preview-identity"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: `${spacing.lg}px`,
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Origem</div>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
              {preview.sourceId === 'B3_INVESTOR_EXPORT'
                ? 'B3 — Área do Investidor'
                : preview.sourceId === 'GENERIC_CSV'
                  ? 'CSV canônico do Atlas'
                  : (preview.detectedName ?? 'Arquivo')}
            </div>
          </div>
          <div style={{ width: '1px', alignSelf: 'stretch', backgroundColor: colors.border }} />
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Instituição</div>
            {(preview.custodySummary ?? []).length === 0 ? (
              <div
                data-testid="import-preview-custody-unknown"
                style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.warning }}
              >
                Instituição não identificada
              </div>
            ) : (
              (preview.custodySummary ?? []).map((custody) => (
                <div
                  key={`${custody.institutionCode ?? 'none'}-${custody.label ?? ''}-${custody.status}`}
                  data-testid={`import-preview-custody-${custody.status.toLowerCase()}`}
                  style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}
                >
                  {institutionDisplayName(custody.institutionCode, custody.label)}
                  <span style={{ fontWeight: 400, color: colors.textSecondary }}>
                    {' '}
                    · {custody.rowCount} {custody.rowCount === 1 ? 'linha' : 'linhas'}
                  </span>
                </div>
              ))
            )}
          </div>
          {(() => {
            const custodyAccount =
              preview.avenueStatement?.accountNumber ??
              preview.candidates.find((c) => c.accountLabel)?.accountLabel ??
              null;
            if (!custodyAccount) return null;
            return (
              <>
                <div style={{ width: '1px', alignSelf: 'stretch', backgroundColor: colors.border }} />
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Conta de Custódia</div>
                  <div
                    data-testid="import-preview-account-number"
                    style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}
                  >
                    {custodyAccount}
                  </div>
                </div>
              </>
            );
          })()}
          <div style={{ flex: 1 }} />
          {(preview.custodyWarnings ?? []).includes('UNKNOWN_INSTITUTION') && (
            <Badge variant="warning" data-testid="import-preview-custody-warning">
              Resolva a instituição antes de confirmar
            </Badge>
          )}
        </div>
      </Card>

      {/* APP-23C-R1C — Avenue Statement Snapshots (Positions and Cash) */}
      {preview.avenueStatement && (
        <Card
          data-testid="avenue-statement-snapshots"
          style={{
            padding: `${spacing.lg}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: `${spacing.md}px`,
          }}
        >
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
                Extrato Avenue — Posições e Caixa de Fechamento (Snapshot)
              </div>
              <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
                Período:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {typeof preview.avenueStatement.statementPeriod === 'object' && preview.avenueStatement.statementPeriod !== null
                    ? preview.avenueStatement.statementPeriod.formatted || preview.avenueStatement.statementPeriod.raw
                    : (preview.avenueStatement.statementPeriod ?? 'Não informado')}
                </strong>
                {' · '}Conta Avenue:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {preview.avenueStatement.accountNumber ?? 'Não informada'}
                </strong>
              </div>
            </div>
            <Badge variant="neutral">Snapshot para Conciliação</Badge>
          </div>

          <div
            style={{
              fontSize: '0.75rem',
              color: colors.textSecondary,
              backgroundColor: `${colors.border}15`,
              padding: `${spacing.sm}px ${spacing.md}px`,
              borderRadius: `${borderRadius.sm}px`,
            }}
          >
            ℹ️ As posições em custódia e saldos em caixa abaixo são fotografias estáticas do extrato para conferência e <strong>NÃO geram compras, vendas ou depósitos fictícios</strong> no livro-razão.
          </div>

          {/* Totals Summary (Closing Snapshot) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: `${spacing.sm}px`,
            }}
          >
            <div style={{ padding: `${spacing.sm}px`, backgroundColor: colors.surface, borderRadius: `${borderRadius.sm}px`, border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Patrimônio Total (Fechamento)</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                {preview.avenueStatement.summaryTotals.closingTotalEquity
                  ? `$ ${preview.avenueStatement.summaryTotals.closingTotalEquity}`
                  : preview.avenueStatement.summaryTotals.netAccountBalance
                  ? `$ ${preview.avenueStatement.summaryTotals.netAccountBalance}`
                  : '—'}
              </div>
            </div>
            <div style={{ padding: `${spacing.sm}px`, backgroundColor: colors.surface, borderRadius: `${borderRadius.sm}px`, border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Total em Caixa (Fechamento)</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                {preview.avenueStatement.summaryTotals.closingCash
                  ? `$ ${preview.avenueStatement.summaryTotals.closingCash}`
                  : preview.avenueStatement.summaryTotals.totalCash
                  ? `$ ${preview.avenueStatement.summaryTotals.totalCash}`
                  : '—'}
              </div>
            </div>
            <div style={{ padding: `${spacing.sm}px`, backgroundColor: colors.surface, borderRadius: `${borderRadius.sm}px`, border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Ações / Títulos (Fechamento)</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                {preview.avenueStatement.summaryTotals.closingSecuritiesValue
                  ? `$ ${preview.avenueStatement.summaryTotals.closingSecuritiesValue}`
                  : preview.avenueStatement.summaryTotals.securitiesValue
                  ? `$ ${preview.avenueStatement.summaryTotals.securitiesValue}`
                  : '—'}
              </div>
            </div>
            <div style={{ padding: `${spacing.sm}px`, backgroundColor: colors.surface, borderRadius: `${borderRadius.sm}px`, border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Dividendos no Período</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                {preview.avenueStatement.summaryTotals.taxableDividends ? `$ ${preview.avenueStatement.summaryTotals.taxableDividends}` : '—'}
              </div>
            </div>
            <div style={{ padding: `${spacing.sm}px`, backgroundColor: colors.surface, borderRadius: `${borderRadius.sm}px`, border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Imposto Retido no Período</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.negative }}>
                {preview.avenueStatement.summaryTotals.nonResidentTaxPaid ? `$ ${preview.avenueStatement.summaryTotals.nonResidentTaxPaid}` : '—'}
              </div>
            </div>
          </div>

          {(preview.avenueStatement.summaryTotals.openingTotalEquity ||
            preview.avenueStatement.summaryTotals.openingCash ||
            preview.avenueStatement.summaryTotals.openingSecuritiesValue) && (
            <div
              data-testid="avenue-opening-values"
              style={{
                fontSize: '0.75rem',
                color: colors.textSecondary,
                padding: `0 ${spacing.xs}px`,
              }}
            >
              Valores de abertura: Caixa: ${preview.avenueStatement.summaryTotals.openingCash ?? '—'} · Títulos: ${preview.avenueStatement.summaryTotals.openingSecuritiesValue ?? '—'} · Patrimônio Total: ${preview.avenueStatement.summaryTotals.openingTotalEquity ?? '—'}
            </div>
          )}

          {/* Positions Table */}
          {preview.avenueStatement.positions.length > 0 && (
            <div style={{ marginTop: `${spacing.sm}px` }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary, marginBottom: `${spacing.xs}px` }}>
                Posições em Custódia ({preview.avenueStatement.positions.length})
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table
                  data-testid="avenue-positions-table"
                  style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', textAlign: 'left' }}
                >
                  <thead>
                    <tr style={{ backgroundColor: `${colors.border}20`, borderBottom: `1px solid ${colors.border}` }}>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Ticker</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Descrição</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Qtd</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Preço ($)</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Valor de Mercado ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.avenueStatement.positions.map((pos) => (
                      <tr key={pos.ticker} style={{ borderBottom: `1px solid ${colors.border}40` }}>
                        <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>{pos.ticker}</td>
                        <td style={{ padding: '0.5rem 0.75rem', color: colors.textSecondary }}>{pos.description}</td>
                        <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>{pos.quantity}</td>
                        <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>{pos.price}</td>
                        <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{pos.marketValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Cash Table */}
          {preview.avenueStatement.cashSnapshots.length > 0 && (
            <div style={{ marginTop: `${spacing.sm}px` }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary, marginBottom: `${spacing.xs}px` }}>
                Saldos em Caixa ({preview.avenueStatement.cashSnapshots.length})
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table
                  data-testid="avenue-cash-table"
                  style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', textAlign: 'left' }}
                >
                  <thead>
                    <tr style={{ backgroundColor: `${colors.border}20`, borderBottom: `1px solid ${colors.border}` }}>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Descrição</th>
                      <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Valor ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.avenueStatement.cashSnapshots.map((cash, i) => (
                      <tr key={i} style={{ borderBottom: `1px solid ${colors.border}40` }}>
                        <td style={{ padding: '0.5rem 0.75rem' }}>{cash.description}</td>
                        <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{cash.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* APP-23C-R3B — Avenue Statement Reconciliation Diagnostics (Read-Only) */}
      {preview.avenueReconciliation && (
        <AvenueStatementReconciliationSection reconciliation={preview.avenueReconciliation} />
      )}

      {/* APP-23C-R2A: Trade Confirmation Metadata Card */}
      {(preview.detectedLayout === 'AVENUE_TRADE_CONFIRMATION' ||
        preview.candidates.some((c) => c.tradeNumber || c.cusip || c.settlementDate)) && (
        <Card
          data-testid="avenue-trade-confirmation-card"
          style={{
            padding: `${spacing.lg}px`,
            border: `1px solid ${colors.border}`,
            backgroundColor: `${colors.border}10`,
          }}
        >
          <div style={{ marginBottom: `${spacing.md}px` }}>
            <h4
              style={{
                fontSize: '1rem',
                fontWeight: 600,
                color: colors.textPrimary,
                margin: '0 0 4px 0',
              }}
            >
              Detalhes da Nota de Corretagem (Trade Confirmation)
            </h4>
            <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
              Apex Clearing Corporation / Avenue Securities LLC · Custódia Internacional em USD
            </div>
          </div>

          {preview.candidates.map((cand) => (
            <div
              key={cand.rowNumber}
              data-testid={`trade-confirmation-details-${cand.rowNumber}`}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: `${spacing.md}px`,
              }}
            >
              {/* Identificação */}
              <div
                style={{
                  padding: `${spacing.md}px`,
                  backgroundColor: colors.surface,
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.border}`,
                }}
              >
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.accent, marginBottom: `${spacing.sm}px` }}>
                  Identificação
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8125rem' }}>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Ticker:</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>{cand.ticker}</strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Descrição:</span>{' '}
                    <span style={{ color: colors.textPrimary }}>{cand.description || 'StoneCo Ltd. Class A'}</span>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>CUSIP:</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>{cand.cusip || '—'}</strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Trade#:</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>{cand.tradeNumber || cand.externalId || '—'}</strong>
                  </div>
                </div>
              </div>

              {/* Datas */}
              <div
                style={{
                  padding: `${spacing.md}px`,
                  backgroundColor: colors.surface,
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.border}`,
                }}
              >
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.accent, marginBottom: `${spacing.sm}px` }}>
                  Datas
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8125rem' }}>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Data do Negócio (Trade Date):</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>{formatCivilDateDisplay(cand.tradeDate)}</strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Data de Liquidação (Settlement Date):</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>
                      {cand.settlementDate ? formatCivilDateDisplay(cand.settlementDate) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Operação:</span>{' '}
                    <Badge variant={cand.operation === 'BUY' ? 'positive' : 'negative'}>
                      {cand.operation}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Financeiro */}
              <div
                style={{
                  padding: `${spacing.md}px`,
                  backgroundColor: colors.surface,
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.border}`,
                }}
              >
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.accent, marginBottom: `${spacing.sm}px` }}>
                  Financeiro
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8125rem' }}>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Quantidade:</span>{' '}
                    <strong style={{ color: colors.textPrimary }} title={`Exato: ${cand.quantity}`}>
                      {formatQuantity(cand.quantity)} ({cand.quantity})
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Preço Unitário:</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>
                      {formatCurrency(cand.unitPrice, cand.currency || 'USD')}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Principal:</span>{' '}
                    <span style={{ color: colors.textPrimary }}>
                      {cand.principal ? formatCurrency(cand.principal, cand.currency || 'USD') : '—'}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Comissão / Taxas:</span>{' '}
                    <span style={{ color: colors.textSecondary }}>
                      {formatCurrency(cand.fees || '0.00', cand.currency || 'USD')}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Valor Líquido (Net Amount):</span>{' '}
                    <strong style={{ color: colors.positive }}>
                      {cand.netAmount
                        ? formatCurrency(cand.netAmount, cand.currency || 'USD')
                        : cand.principal
                        ? formatCurrency(cand.principal, cand.currency || 'USD')
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: colors.textSecondary }}>Moeda:</span>{' '}
                    <strong style={{ color: colors.textPrimary }}>{cand.currency || 'USD'}</strong>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Candidates Table */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: `${spacing.md}px ${spacing.lg}px`,
            borderBottom: `1px solid ${colors.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: '1rem', color: colors.textPrimary }}>
            Operações Encontradas ({preview.candidates.length})
          </div>
          <Badge variant="info">
            {preview.sourceType === 'GENERIC_CSV'
              ? 'CSV'
              : preview.sourceType === 'AVENUE_PDF'
                ? 'Avenue PDF'
                : 'B3 Excel'}
          </Badge>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.8125rem',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr style={{ backgroundColor: `${colors.border}20`, borderBottom: `1px solid ${colors.border}` }}>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>#</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Data</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Ticker</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Operação</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>Qtd</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>Preço Unit.</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Status</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Alertas / Motivo</th>
                <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'center' }}>Decisão</th>
              </tr>
            </thead>
            <tbody>
              {preview.candidates.map((candidate) => {
                const decision = decisions[candidate.rowNumber];
                const effective = getEffectiveRowState(candidate, decision);
                const badgeVariant = getCandidateBadgeVariant(candidate, effective.state);
                const statusLabel = getCandidateStatusText(candidate, effective.state);

                return (
                  <tr
                    key={candidate.rowNumber}
                    style={{
                      borderBottom: `1px solid ${colors.border}40`,
                      backgroundColor:
                        effective.state === 'skipped' || effective.state === 'auto_skipped'
                          ? `${colors.border}10`
                          : effective.state === 'blocked'
                          ? `${colors.negative}0A`
                          : 'transparent',
                    }}
                  >
                    <td style={{ padding: '0.625rem 0.875rem', color: colors.textSecondary }}>
                      {candidate.rowNumber}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', whiteSpace: 'nowrap' }}>
                      {formatCivilDateDisplay(candidate.tradeDate)}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>
                      {candidate.ticker}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem' }}>
                      <Badge
                        variant={
                          candidate.operation === 'BUY'
                            ? 'positive'
                            : candidate.operation === 'SELL'
                            ? 'negative'
                            : 'neutral'
                        }
                      >
                        {candidate.operation}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', textAlign: 'right' }}>
                      {renderPreviewQuantity(candidate)}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', textAlign: 'right' }}>
                      {renderPreviewUnitPrice(candidate)}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem' }}>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        <Badge variant={badgeVariant}>{statusLabel}</Badge>
                        {/* APP-23E / APP-23C-R2A — foreign and resolution badges */}
                        {candidate.currency && candidate.currency !== 'BRL' && (
                          <>
                            <Badge variant="info" data-testid="preview-foreign-badge">
                              Exterior
                            </Badge>
                            {candidate.accountId && candidate.accountResolution === 'RESOLVED' ? (
                              <Badge variant="positive" data-testid="preview-account-resolved-badge">
                                Conta resolvida
                              </Badge>
                            ) : (
                              <Badge variant="warning" data-testid="preview-account-pending-badge">
                                Conta pendente
                              </Badge>
                            )}
                            {candidate.assetId && candidate.assetResolution === 'RESOLVED' ? (
                              <Badge variant="positive" data-testid="preview-asset-resolved-badge">
                                Ativo resolvido
                              </Badge>
                            ) : (
                              <Badge variant="warning" data-testid="preview-asset-pending-badge">
                                Ativo pendente
                              </Badge>
                            )}
                            {candidate.exchange && !candidate.issues.some((i) => i.code === 'UNKNOWN_EXCHANGE') ? (
                              <Badge variant="positive" data-testid="preview-exchange-proven-badge">
                                {`Exchange comprovada (${candidate.exchange})`}
                              </Badge>
                            ) : (
                              <Badge variant="warning" data-testid="preview-exchange-pending-badge">
                                Bolsa não comprovada
                              </Badge>
                            )}
                            <Badge variant="warning" data-testid="preview-foreign-tax-badge">
                              Fiscal não suportado
                            </Badge>
                          </>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', color: colors.textSecondary, maxWidth: '280px' }}>
                      {effective.reason ? (
                        <span>{effective.reason}</span>
                      ) : candidate.issues.length > 0 ? (
                        candidate.issues.map((issue) => formatIssueMessage(issue)).join('; ')
                      ) : (
                        '—'
                      )}
                      {/* APP-23G — cash is not an investment trade. */}
                      {(candidate.operation === 'DEPOSIT' ||
                        candidate.operation === 'WITHDRAWAL' ||
                        candidate.operation === 'FEE') && (
                        <div
                          data-testid="preview-cash-note"
                          style={{ marginTop: '4px', fontSize: '0.6875rem', lineHeight: 1.4 }}
                        >
                          Movimentação de caixa · sem apuração tributária nesta etapa
                        </div>
                      )}
                      {/* APP-23F / APP-23C-R1E — income breakdown, never labelled IRRF. */}
                      {isIncomeEvent(candidate.operation) && (
                        <div
                          data-testid="preview-income-withholding"
                          style={{
                            marginTop: '4px',
                            fontSize: '0.75rem',
                            lineHeight: 1.4,
                            padding: '4px 8px',
                            backgroundColor: `${colors.border}25`,
                            borderRadius: `${borderRadius.sm}px`,
                            display: 'inline-flex',
                            flexWrap: 'wrap',
                            gap: '6px',
                            alignItems: 'center',
                          }}
                        >
                          <span>
                            <strong style={{ fontWeight: 600, color: colors.textPrimary }}>Bruto</strong>{' '}
                            {formatCurrency(candidate.amount ?? candidate.unitPrice ?? '0', candidate.currency || 'USD')}
                          </span>
                          <span style={{ color: colors.textSecondary }}>·</span>
                          <span>
                            <strong style={{ fontWeight: 600, color: colors.textPrimary }}>Retenção no exterior</strong>{' '}
                            {formatWithholdingDisplay(candidate.withholding, candidate.currency || 'USD')}
                          </span>
                          <span style={{ color: colors.textSecondary }}>·</span>
                          <span>
                            <strong style={{ fontWeight: 600, color: colors.positive }}>Líquido</strong>{' '}
                            {candidate.netAmount !== null && candidate.netAmount !== undefined && candidate.netAmount !== ''
                              ? formatCurrency(candidate.netAmount, candidate.currency || 'USD')
                              : '—'}
                          </span>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        {candidate.duplicate === 'PROBABLE_DUPLICATE' && (
                          <button
                            type="button"
                            onClick={() => onToggleForce(candidate.rowNumber)}
                            style={{
                              padding: '2px 8px',
                              fontSize: '0.6875rem',
                              borderRadius: `${borderRadius.sm}px`,
                              border: `1px solid ${decision?.forceImport ? colors.accent : colors.border}`,
                              backgroundColor: decision?.forceImport ? `${colors.accent}20` : 'transparent',
                              color: decision?.forceImport ? colors.accent : colors.textSecondary,
                              cursor: 'pointer',
                            }}
                          >
                            {decision?.forceImport ? '✓ Forçado' : 'Forçar'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleSkip(candidate.rowNumber)}
                          style={{
                            padding: '2px 8px',
                            fontSize: '0.6875rem',
                            borderRadius: `${borderRadius.sm}px`,
                            border: `1px solid ${decision?.skipped ? colors.negative : colors.border}`,
                            backgroundColor: decision?.skipped ? `${colors.negative}20` : 'transparent',
                            color: decision?.skipped ? colors.negative : colors.textSecondary,
                            cursor: 'pointer',
                          }}
                        >
                          {decision?.skipped ? 'Desfazer' : 'Ignorar'}
                        </button>
                      </div>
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
