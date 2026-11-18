import React from 'react';
import { Card, Badge, Button } from '../../../components/ui';
import { colors, spacing, borderRadius, formatQuantity } from '@atlas/ui';
import { COST_EVIDENCE_ASSESSMENT_LABELS } from '../cost-evidence-entry';
import type {
  CostAssessmentDto,
  CostEvidencePreviewDto,
  CostDisposalAssessmentDto,
} from '../types';

export interface CostAssessmentCardProps {
  assessment: CostAssessmentDto | null;
  activeTicker: string;
  accountName?: string;
  positionQuantity?: string | null;
  onOpenRegularize?: () => void;
  onRegularizeSale?: (disposal: CostDisposalAssessmentDto) => void;
  preview?: CostEvidencePreviewDto | null;
}

function formatCivilDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

function disposalStatusLabel(status: string): {
  label: string;
  variant: 'success' | 'warning' | 'negative' | 'neutral';
} {
  if (status === 'COMPLETE_WITH_VERIFIED_EVIDENCE')
    return { label: 'Regularizado', variant: 'success' };
  if (status === 'PARTIAL') return { label: 'Pendência em venda', variant: 'warning' };
  if (status === 'BLOCKED') return { label: 'Pendência em venda', variant: 'negative' };
  return { label: 'Não aplicável', variant: 'neutral' };
}

export const CostAssessmentCard: React.FC<CostAssessmentCardProps> = ({
  assessment,
  activeTicker,
  accountName = 'Custódia Principal',
  positionQuantity,
  onOpenRegularize,
  onRegularizeSale,
  preview,
}) => {
  const custody = assessment?.custody ?? null;
  const disposals = assessment?.disposals ?? [];
  const pendingDisposals = disposals.filter(
    (d) => d.status !== 'COMPLETE_WITH_VERIFIED_EVIDENCE' && d.status !== 'COMPLETE_LEDGER_ONLY',
  );

  const coveragePercent = preview ? preview.coveragePercent : custody?.coveragePercent || '0.00';
  const isCustodyCovered = custody !== null && custody.status === 'COMPLETE';
  const uncoveredQty = preview
    ? preview.uncoveredQuantity
    : custody?.uncoveredQuantity || positionQuantity || '0';
  const evidenceQty = preview
    ? preview.evidenceCoveredQuantity
    : custody?.evidenceCoveredQuantity || '0';
  const ledgerQty = preview ? preview.ledgerKnownQuantity : custody?.ledgerKnownQuantity || '0';

  return (
    <Card
      data-testid="cost-assessment-card"
      style={{
        padding: `${spacing.lg}px`,
        backgroundColor: colors.surfaceElevated,
        borderRadius: `${borderRadius.lg}px`,
        border: `1px solid ${colors.border}`,
      }}
    >
      {/* Card Top: Ticker & Custody Status */}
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
        <div>
          <h3
            style={{ fontSize: '1.25rem', fontWeight: 800, color: colors.textPrimary, margin: 0 }}
          >
            Diagnóstico de Base de Custo — {activeTicker}
          </h3>
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Conta: {accountName}
          </span>
        </div>

        <Badge variant={isCustodyCovered ? 'positive' : 'warning'}>
          {custody === null
            ? 'Sem posição em custódia'
            : `${COST_EVIDENCE_ASSESSMENT_LABELS[custody.status] || 'Pendente de Comprovação'} (custódia)`}
        </Badge>
      </div>

      {/* Section A: Current custody coverage */}
      {custody !== null ? (
        <>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: colors.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              marginBottom: '8px',
            }}
          >
            Custódia atual
          </div>

          {/* Coverage Bar */}
          <div style={{ marginBottom: `${spacing.lg}px` }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.8125rem',
                marginBottom: '6px',
              }}
            >
              <span style={{ color: colors.textSecondary }}>Progresso de Cobertura Documental</span>
              <strong style={{ color: colors.textPrimary }}>{coveragePercent}% coberto</strong>
            </div>
            <div
              style={{
                width: '100%',
                height: '8px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                borderRadius: '4px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `min(100%, ${coveragePercent}%)`,
                  backgroundColor: isCustodyCovered ? colors.positive : colors.warning,
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
          </div>

          {/* Metrics Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: `${spacing.md}px`,
              marginBottom: `${spacing.lg}px`,
            }}
          >
            <div
              style={{
                padding: `${spacing.sm}px`,
                backgroundColor: colors.surface,
                borderRadius: `${borderRadius.md}px`,
              }}
            >
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Custódia Total</div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
                {formatQuantity(custody.positionQuantity)}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px`,
                backgroundColor: colors.surface,
                borderRadius: `${borderRadius.md}px`,
              }}
            >
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                Coberto no Livro B3
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
                {formatQuantity(ledgerQty)}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px`,
                backgroundColor: colors.surface,
                borderRadius: `${borderRadius.md}px`,
              }}
            >
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                Coberto por Evidências
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.positive }}>
                {formatQuantity(evidenceQty)}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px`,
                backgroundColor: colors.surface,
                borderRadius: `${borderRadius.md}px`,
              }}
            >
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                Pendente a Comprovar
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.warning }}>
                {formatQuantity(uncoveredQty)}
              </div>
            </div>
          </div>

          {/* Context Guidance Box (APP-22F §12: precise, never a global fiscal clearance) */}
          <div
            style={{
              backgroundColor: isCustodyCovered ? `${colors.positive}10` : `${colors.warning}10`,
              border: `1px solid ${isCustodyCovered ? colors.positive + '33' : colors.warning + '33'}`,
              borderRadius: `${borderRadius.md}px`,
              padding: `${spacing.md}px`,
              marginBottom: `${spacing.lg}px`,
              fontSize: '0.8125rem',
              lineHeight: 1.5,
              color: colors.textSecondary,
            }}
          >
            {isCustodyCovered ? (
              <span style={{ color: colors.positive, fontWeight: 600 }}>
                ✓ O custo da posição atualmente em carteira está completo.
                {pendingDisposals.length > 0 && (
                  <span style={{ color: colors.warning }}>
                    {' '}
                    Ainda existem{' '}
                    {pendingDisposals.length === 1
                      ? '1 venda anterior que precisa'
                      : `${pendingDisposals.length} vendas anteriores que precisam`}{' '}
                    de comprovação de custo para apuração fiscal — ver Histórico fiscal abaixo.
                  </span>
                )}
              </span>
            ) : (
              <span>
                💡 <strong>Ação de Regularização:</strong> Para as operações anteriores ao início do
                histórico importado da B3, registre evidência compatível: nota de corretagem,
                extrato da corretora, declaração anterior, documento de transferência ou outro
                documento idôneo que comprove o custo de aquisição.
              </span>
            )}
          </div>
        </>
      ) : (
        <div
          style={{
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
            borderRadius: `${borderRadius.md}px`,
            padding: `${spacing.md}px`,
            marginBottom: `${spacing.lg}px`,
            fontSize: '0.8125rem',
            color: colors.textSecondary,
          }}
        >
          Sem posição em custódia para este ativo e conta. A análise abaixo cobre exclusivamente o
          histórico de alienações.
        </div>
      )}

      {/* Section B: Fiscal history / disposed lots (APP-22F: distinct universe) */}
      <div
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          color: colors.textSecondary,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          marginBottom: '8px',
        }}
      >
        Histórico fiscal — vendas já realizadas
      </div>
      {disposals.length === 0 ? (
        <div
          style={{
            fontSize: '0.8125rem',
            color: colors.textSecondary,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
            borderRadius: `${borderRadius.md}px`,
            padding: `${spacing.md}px`,
            marginBottom: `${spacing.lg}px`,
          }}
          data-testid="no-disposal-pendencies"
        >
          Não aplicável — nenhuma alienação registrada para este ativo e conta.
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            marginBottom: `${spacing.lg}px`,
          }}
          data-testid="disposal-list"
        >
          {disposals.map((d) => {
            const info = disposalStatusLabel(d.status);
            const missing =
              d.missingQuantity && d.missingQuantity !== '0' ? d.missingQuantity : null;
            return (
              <div
                key={d.transactionId}
                data-testid={`disposal-${d.transactionId.slice(0, 8)}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}`,
                  borderRadius: `${borderRadius.md}px`,
                  padding: '8px 12px',
                  fontSize: '0.8125rem',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: colors.textPrimary }}>
                    Venda em {formatCivilDate(d.tradeDate)} — {formatQuantity(d.soldQuantity)} ações
                  </div>
                  <div style={{ color: colors.textSecondary, marginTop: '2px' }}>
                    {missing ? (
                      <span>
                        Faltam{' '}
                        <strong style={{ color: colors.textPrimary }}>
                          {formatQuantity(missing)} ações
                        </strong>{' '}
                        sem custo comprovado
                        <span style={{ color: colors.textSecondary }}>
                          {' '}
                          (posição pré-venda: {formatQuantity(d.requiredQuantity)})
                        </span>
                      </span>
                    ) : (
                      <span>Custo comprovado para esta venda</span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Badge variant={info.variant}>{info.label}</Badge>
                  {missing && onRegularizeSale && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRegularizeSale(d)}
                      data-testid={`regularize-sale-${d.transactionId.slice(0, 8)}`}
                      style={{ minHeight: '36px' }}
                    >
                      Regularizar venda
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Trigger */}
      {onOpenRegularize && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: `${spacing.md}px` }}>
          <Button
            variant="primary"
            data-testid="open-add-evidence-modal"
            onClick={onOpenRegularize}
          >
            + Regularizar Custo / Adicionar Evidência
          </Button>
        </div>
      )}
    </Card>
  );
};
