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
          <div style={{ flex: 1 }} />
          {(preview.custodyWarnings ?? []).includes('UNKNOWN_INSTITUTION') && (
            <Badge variant="warning" data-testid="import-preview-custody-warning">
              Resolva a instituição antes de confirmar
            </Badge>
          )}
        </div>
      </Card>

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
            {preview.sourceType === 'GENERIC_CSV' ? 'CSV' : 'B3 Excel'}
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
                        {candidate.rawOperation || candidate.operation}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', textAlign: 'right' }}>
                      {formatQuantity(candidate.quantity)}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', textAlign: 'right' }}>
                      {formatCurrency(candidate.unitPrice, candidate.currency || 'BRL')}
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem' }}>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        <Badge variant={badgeVariant}>{statusLabel}</Badge>
                        {/* APP-23E — import and tax are different questions. */}
                        {candidate.currency && candidate.currency !== 'BRL' && (
                          <>
                            <Badge variant="info" data-testid="preview-foreign-badge">
                              Exterior
                            </Badge>
                            <Badge variant="warning" data-testid="preview-foreign-tax-badge">
                              Fiscal não suportado
                            </Badge>
                          </>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '0.625rem 0.875rem', color: colors.textSecondary, maxWidth: '240px' }}>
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
                      {/* APP-23F — income breakdown, never labelled IRRF. */}
                      {candidate.operation === 'DIVIDEND' &&
                        (candidate.withholding !== undefined || candidate.netAmount !== undefined) && (
                          <div
                            data-testid="preview-income-withholding"
                            style={{ marginTop: '4px', fontSize: '0.6875rem', lineHeight: 1.4 }}
                          >
                            Bruto {formatCurrency(candidate.amount ?? '0', candidate.currency || 'BRL')}
                            {' · '}Retenção no exterior{' '}
                            {candidate.withholding !== null && candidate.withholding !== undefined
                              ? formatCurrency(candidate.withholding, candidate.currency || 'BRL')
                              : '—'}
                            {' · '}Líquido{' '}
                            {candidate.netAmount !== null && candidate.netAmount !== undefined
                              ? formatCurrency(candidate.netAmount, candidate.currency || 'BRL')
                              : '—'}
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
