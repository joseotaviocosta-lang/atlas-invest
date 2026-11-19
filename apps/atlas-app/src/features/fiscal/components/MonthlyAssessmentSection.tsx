import { colors, spacing, formatQuantity } from '@atlas/ui';
import { Card, Badge, Skeleton, ErrorState, Button } from '../../../components/ui';
import type {
  MonthlyTaxLiabilityViewModel,
  FiscalMonthlyViewModel,
  CostBasisBlockerVM,
} from '../types';

export interface MonthlyAssessmentSectionProps {
  liability?: MonthlyTaxLiabilityViewModel | null;
  monthlyLiability?: MonthlyTaxLiabilityViewModel | null;
  fiscalMonthly?: FiscalMonthlyViewModel | null;
  isLoading?: boolean;
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  isBlocked?: boolean;
  /** Ticker lookup by canonical assetId (identity stays assetId; ticker is display-only). */
  assetTickerById?: Record<string, string>;
  /** Deep-link to Base de Custo & Evidências, optionally focused on one asset or sale. */
  onGoToEvidence?: (assetId?: string, saleId?: string) => void;
  /** Explicit revalidation: refetches the on-read assessment (real operation, not a fake recompute). */
  onReload?: () => void;
  isReloading?: boolean;
}

function formatCivilDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

function blockerReasonLabel(status: string): string {
  if (status === 'NOT_EVALUATED') return 'evidência ainda não avaliada nesta apuração';
  if (status === 'PARTIAL') return 'cobertura parcial — ainda falta comprovar parte do custo';
  return 'custo de aquisição não comprovado';
}

export const MonthlyAssessmentSection: React.FC<MonthlyAssessmentSectionProps> = ({
  liability,
  monthlyLiability,
  fiscalMonthly,
  isLoading = false,
  isError = false,
  error,
  onRetry,
  assetTickerById,
  onGoToEvidence,
  onReload,
  isReloading = false,
}) => {
  const effectiveLiability = liability ?? monthlyLiability ?? null;

  if (isLoading) {
    return (
      <Card style={{ padding: `${spacing.lg}px` }}>
        <Skeleton height={200} />
      </Card>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Erro ao carregar apuração mensal"
        message={error?.message || 'Falha na comunicação com a API.'}
        onRetry={onRetry}
      />
    );
  }

  const effectiveBlocked = Boolean(
    effectiveLiability?.isBlocked ||
    effectiveLiability?.status === 'BLOCKED' ||
    effectiveLiability?.categories?.some((c) => c.status === 'BLOCKED'),
  );

  const categories = effectiveLiability?.categories ?? [];
  const costBasisBlockers: CostBasisBlockerVM[] = effectiveLiability?.costBasisBlockers ?? [];
  const blockedCategoryReasons = (effectiveLiability?.categories ?? [])
    .filter((c) => c.status === 'BLOCKED')
    .map((c) => ({
      categoryLabel: c.categoryLabel,
      reasons: (c.qualityLabels ?? []).filter(Boolean),
    }));
  const tickerOf = (assetId: string): string =>
    assetTickerById?.[assetId] ?? `${assetId.slice(0, 8)}…`;
  const isExempt =
    !effectiveBlocked &&
    ((fiscalMonthly as unknown as { isExempt?: boolean })?.isExempt ||
      (fiscalMonthly as unknown as { isEquityExempt?: boolean })?.isEquityExempt ||
      categories.some((c) => (c as unknown as { isExempt?: boolean }).isExempt));

  const salesTotalFormatted =
    (fiscalMonthly as unknown as { salesTotal?: string })?.salesTotal ??
    (fiscalMonthly as unknown as { totalSalesFormatted?: string })?.totalSalesFormatted ??
    '—';

  return (
    <Card data-testid="monthly-assessment-section" style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{
          padding: `${spacing.md}px ${spacing.lg}px`,
          borderBottom: `1px solid ${colors.border}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: `${spacing.sm}px`,
        }}
      >
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, color: colors.textPrimary, margin: 0 }}>
            Demonstrativo de Apuração por Regime
          </h3>
          <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: '2px' }}>
            Segregação de regimes, compensação de perdas e retenções na fonte.
          </div>
        </div>

        {effectiveBlocked ? (
          <Badge variant="negative">Apuração Bloqueada (Fail-Closed)</Badge>
        ) : isExempt ? (
          <Badge variant="positive">
            Isenção de R$ 20.000 Aplicada (Vendas: {salesTotalFormatted})
          </Badge>
        ) : null}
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
            <tr
              style={{
                backgroundColor: `${colors.border}20`,
                borderBottom: `1px solid ${colors.border}`,
              }}
            >
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600 }}>Regime / Categoria</th>
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>
                Alíquota
              </th>
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>
                Ganho Líquido
              </th>
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>
                Prejuízo Usado
              </th>
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>
                IRRF Retido
              </th>
              <th style={{ padding: '0.625rem 0.875rem', fontWeight: 600, textAlign: 'right' }}>
                Imposto Devido
              </th>
            </tr>
          </thead>
          <tbody>
            {categories.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{
                    padding: `${spacing.lg}px`,
                    textAlign: 'center',
                    color: colors.textSecondary,
                  }}
                >
                  {costBasisBlockers.length > 0
                    ? 'Apuração bloqueada por ausência de custo de aquisição comprovado (Fail-Closed).'
                    : effectiveBlocked
                      ? 'Apuração bloqueada por cobertura de regra fiscal de produção — o custo de aquisição está completo.'
                      : 'Nenhuma alienação com apuração tributária nesta competência.'}
                </td>
              </tr>
            ) : (
              categories.map((c) => {
                const cat = c as unknown as {
                  category?: string;
                  categoryLabel?: string;
                  status?: string;
                  taxRateLabel?: string;
                  rateFormatted?: string;
                  grossGain?: string;
                  realizedResultFormatted?: string;
                  taxableBaseBeforeLossesFormatted?: string;
                  compensatedLoss?: string;
                  lossAppliedFormatted?: string;
                  withheldTax?: string;
                  withholdingAppliedFormatted?: string;
                  netTaxDue?: string;
                  taxDueFormatted?: string;
                  grossSalesFormatted?: string;
                  exemptionApplied?: boolean;
                  ruleId?: string | null;
                  ruleVersion?: string | null;
                  regime?: 'COMMON' | 'DAY_TRADE';
                  hasActivity?: boolean;
                };

                const catBlocked = effectiveBlocked || cat.status === 'BLOCKED';
                // APP-22H: a category materialized only by an opening-loss balance has no
                // taxable event in the competence. Its numeric cells are NOT fabricated
                // zeros: they stay as dashes and the row states why it is present.
                const catInactive = !catBlocked && cat.hasActivity === false;
                const catLabel = cat.categoryLabel || cat.category || 'Geral';
                const rate = catInactive ? '—' : cat.taxRateLabel || cat.rateFormatted || '—';
                const gain = catBlocked
                  ? '— (Bloqueado)'
                  : catInactive
                    ? '—'
                    : cat.realizedResultFormatted ||
                      cat.grossGain ||
                      cat.taxableBaseBeforeLossesFormatted ||
                      'R$ 0,00';
                const lossComp = catBlocked || catInactive
                  ? '—'
                  : cat.compensatedLoss || cat.lossAppliedFormatted || 'R$ 0,00';
                const irrf =
                  catBlocked || catInactive
                    ? '—'
                    : cat.withheldTax || cat.withholdingAppliedFormatted || 'R$ 0,00';
                const tax = catBlocked
                  ? '— (Não determinado)'
                  : cat.netTaxDue || cat.taxDueFormatted || 'R$ 0,00';

                return (
                  <tr key={catLabel} style={{ borderBottom: `1px solid ${colors.border}40` }}>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        fontWeight: 600,
                        color: colors.textPrimary,
                      }}
                    >
                      {catLabel}
                      {!catBlocked && cat.exemptionApplied && (
                          <span
                            data-testid="equity-exempt-badge"
                            style={{
                              marginLeft: '6px',
                              fontSize: '0.6875rem',
                              fontWeight: 600,
                              color: colors.positive,
                            }}
                          >
                            Isenta
                          </span>
                        )}
                      {catBlocked && (
                        <span
                          style={{
                            marginLeft: '6px',
                            fontSize: '0.6875rem',
                            color: colors.negative,
                          }}
                        >
                          (Bloqueado)
                        </span>
                      )}
                      {catInactive && (
                        <div
                          data-testid="inactive-category-note"
                          style={{
                            marginTop: '2px',
                            fontSize: '0.6875rem',
                            fontWeight: 400,
                            color: colors.textSecondary,
                          }}
                        >
                          Sem operações tributáveis no mês
                        </div>
                      )}
                      {/* APP-22G-R3: realized gain is shown above; the taxable base and the
                          gross sales are distinct facts and stay available as detail. */}
                      {!catBlocked && !catInactive && cat.regime && (cat.grossSalesFormatted || cat.ruleId) && (
                        <div
                          data-testid="equity-realized-detail"
                          style={{
                            marginTop: '2px',
                            fontSize: '0.6875rem',
                            fontWeight: 400,
                            color: colors.textSecondary,
                          }}
                        >
                          Alienações no mês: {cat.grossSalesFormatted}
                          {' · '}Base tributável: {cat.taxableBaseBeforeLossesFormatted}
                          {cat.ruleId ? ` · Regra: ${cat.ruleId} v${cat.ruleVersion}` : ''}
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        textAlign: 'right',
                        color: colors.textSecondary,
                      }}
                    >
                      {rate}
                    </td>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        textAlign: 'right',
                        color: catBlocked ? colors.textSecondary : colors.positive,
                      }}
                    >
                      {gain}
                    </td>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        textAlign: 'right',
                        color: colors.textSecondary,
                      }}
                    >
                      {lossComp}
                    </td>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        textAlign: 'right',
                        color: colors.negative,
                      }}
                    >
                      {irrf}
                    </td>
                    <td
                      style={{
                        padding: '0.625rem 0.875rem',
                        textAlign: 'right',
                        fontWeight: 700,
                        color: catBlocked ? colors.negative : colors.textPrimary,
                      }}
                    >
                      {tax}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* APP-22F-R3 (PILOT-008): when cost is complete, the block has another cause.
          State it explicitly instead of sending the investor back to a regularized screen. */}
      {effectiveBlocked && costBasisBlockers.length === 0 && (
        <div
          data-testid="monthly-blocked-rule-reason"
          style={{
            padding: `${spacing.sm}px ${spacing.lg}px ${spacing.md}px ${spacing.lg}px`,
            borderTop: `1px solid ${colors.border}`,
            backgroundColor: `${colors.negative}08`,
          }}
        >
          <div
            style={{
              fontSize: '0.8125rem',
              fontWeight: 700,
              color: colors.textPrimary,
              marginBottom: '6px',
            }}
          >
            Bloqueio por cobertura de regra fiscal (não por custo)
          </div>
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}>
            O custo de aquisição desta competência está completo e não há pendência documental. O
            cálculo permanece bloqueado porque a categoria abaixo não possui regra de produção
            verificada no Atlas.
          </div>
          {blockedCategoryReasons.length > 0 && (
            <ul
              style={{
                margin: '6px 0 0 0',
                paddingLeft: '18px',
                fontSize: '0.8125rem',
                color: colors.textSecondary,
                lineHeight: 1.6,
              }}
            >
              {blockedCategoryReasons.map((entry) => (
                <li key={entry.categoryLabel}>
                  <strong style={{ color: colors.textPrimary }}>{entry.categoryLabel}</strong>
                  {entry.reasons.length > 0 ? ` — ${entry.reasons.join('; ')}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

    
      {/* APP-22F: per-asset cost-basis blockers + recovery path (never a silent dead-end) */}
      {effectiveBlocked && costBasisBlockers.length > 0 && (
        <div
          data-testid="cost-basis-blockers"
          style={{
            padding: `${spacing.sm}px ${spacing.lg}px ${spacing.md}px ${spacing.lg}px`,
            borderTop: `1px solid ${colors.border}`,
            backgroundColor: `${colors.warning}08`,
          }}
        >
          <div
            style={{
              fontSize: '0.8125rem',
              fontWeight: 700,
              color: colors.textPrimary,
              marginBottom: '6px',
            }}
          >
            Ainda faltam{' '}
            {costBasisBlockers.length === 1
              ? '1 comprovação'
              : `${costBasisBlockers.length} comprovações`}{' '}
            de custo de aquisição
          </div>
          <ul
            style={{
              margin: '0 0 10px 0',
              paddingLeft: '18px',
              fontSize: '0.8125rem',
              color: colors.textSecondary,
              lineHeight: 1.6,
            }}
          >
            {costBasisBlockers.map((b) => {
              const missing =
                b.missingQuantity && b.missingQuantity !== '0' ? b.missingQuantity : null;
              return (
                <li key={`${b.assetId}-${b.tradeDate}`}>
                  <strong style={{ color: colors.textPrimary }}>{tickerOf(b.assetId)}</strong>
                  {missing ? (
                    <span>
                      {' '}
                      — faltam{' '}
                      <strong style={{ color: colors.textPrimary }}>
                        {formatQuantity(missing)} ações
                      </strong>{' '}
                      sem custo comprovado
                    </span>
                  ) : (
                    <span> — falta comprovação do custo de aquisição</span>
                  )}
                  {b.tradeDate ? ` (venda em ${formatCivilDate(b.tradeDate)})` : ''}:{' '}
                  {blockerReasonLabel(b.resolutionStatus)}
                  {onGoToEvidence && (
                    <button
                      type="button"
                      onClick={() => onGoToEvidence(b.assetId, b.transactionId ?? undefined)}
                      data-testid={`goto-evidence-${b.assetId.slice(0, 8)}`}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: colors.accent,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '0 0 0 8px',
                        textDecoration: 'underline',
                        minHeight: '32px',
                      }}
                    >
                      Ver pendência
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onGoToEvidence && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onGoToEvidence()}
                data-testid="goto-evidence-all"
                style={{ minHeight: '44px' }}
              >
                Ver pendências
              </Button>
            )}
            {onReload && (
              <Button
                variant="outline"
                size="sm"
                onClick={onReload}
                disabled={isReloading || isLoading}
                isLoading={isReloading}
                data-testid="reload-monthly-assessment-btn"
                title="Recarrega a apuração mensal a partir do livro-razão e das evidências atuais. Use após registrar comprovações."
                style={{ minHeight: '44px' }}
              >
                {isReloading ? 'Recarregando...' : 'Recarregar apuração'}
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
