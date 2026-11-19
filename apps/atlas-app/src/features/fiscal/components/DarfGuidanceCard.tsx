import { colors, borderRadius, spacing } from '@atlas/ui';
import { Card, Badge } from '../../../components/ui';
import type { MonthlyTaxLiabilityViewModel, TaxInputReadinessViewModel } from '../types';

export interface DarfGuidanceCardProps {
  competence?: string;
  liability?: MonthlyTaxLiabilityViewModel | null;
  monthlyLiability?: MonthlyTaxLiabilityViewModel | null;
  inputReadiness?: TaxInputReadinessViewModel | null;
  isBlocked?: boolean;
  /** Canonical tickers with unresolved cost basis for the competence (derived, never hardcoded). */
  affectedTickers?: string[];
  /** Deep-link to Base de Custo & Evidências. */
  onGoToEvidence?: () => void;
}

export const DarfGuidanceCard: React.FC<DarfGuidanceCardProps> = ({
  liability,
  monthlyLiability,
  inputReadiness,
  isBlocked = false,
  affectedTickers,
  onGoToEvidence,
}) => {
  const effectiveLiability = liability ?? monthlyLiability ?? null;
  const isCostIncomplete = Boolean(
    effectiveLiability?.isBlocked ||
    effectiveLiability?.status === 'BLOCKED' ||
    effectiveLiability?.categories?.some((c) => c.status === 'BLOCKED') ||
    inputReadiness?.liabilityStatus === 'BLOCKED' ||
    (inputReadiness as unknown as { isComplete?: boolean })?.isComplete === false,
  );

  const effectiveBlocked =
    isBlocked ||
    effectiveLiability?.isBlocked ||
    effectiveLiability?.status === 'BLOCKED' ||
    isCostIncomplete;

  const isAccumulated =
    !effectiveBlocked &&
    Boolean((effectiveLiability as unknown as { isAccumulated?: boolean })?.isAccumulated);

  const isPayable =
    !effectiveBlocked &&
    !isAccumulated &&
    (effectiveLiability?.hasTaxDue ||
      Boolean((effectiveLiability as unknown as { isTaxPayable?: boolean })?.isTaxPayable));

  const taxDueFormatted = effectiveBlocked
    ? '—'
    : ((effectiveLiability as unknown as { totalNetTaxPayable?: string })?.totalNetTaxPayable ??
      effectiveLiability?.taxDueFormatted ??
      '—');

  const dueDateFormatted =
    (effectiveLiability as unknown as { formattedDueDate?: string })?.formattedDueDate ??
    (effectiveLiability as unknown as { dueDate?: string })?.dueDate ??
    'Último dia útil do mês subsequente';

  const darfCode = (effectiveLiability as unknown as { darfCode?: string })?.darfCode ?? '6015';

  // APP-22F: affected assets come from the server-computed blockers, resolved
  // to tickers by the parent. Never a hardcoded ticker list.
  const blockerTickers = (affectedTickers ?? []).filter(Boolean);
  const hasBlockerTickers = blockerTickers.length > 0;

  // APP-22F-R3 (PILOT-008): the block reason must come from the real data,
  // never assumed to be cost basis. Cost blockers and rule coverage are
  // distinct universes; a rule gap must not send the investor back to an
  // already-regularized Base de Custo.
  const costBlockers = effectiveLiability?.costBasisBlockers ?? [];
  const isCostBlocked = costBlockers.length > 0;
  const blockedCategoryReasons = (effectiveLiability?.categories ?? [])
    .filter((c) => c.status === 'BLOCKED')
    .map((c) => ({
      categoryLabel: c.categoryLabel,
      reasons: (c.qualityLabels ?? []).filter(Boolean),
    }));
  const hasBlockedCategories = blockedCategoryReasons.length > 0;

  return (
    <Card
      data-testid="darf-guidance-card"
      style={{
        padding: `${spacing.lg}px`,
        border: `1px solid ${isPayable ? `${colors.accent}60` : colors.border}`,
        backgroundColor: colors.surface,
      }}
    >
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
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary, margin: 0 }}>
              {effectiveBlocked
                ? 'Cálculo de DARF Bloqueado'
                : isAccumulated
                  ? 'DARF Acumulado (< R$ 10,00)'
                  : isPayable
                    ? `DARF ${darfCode} Gerado`
                    : 'Sem imposto a recolher'}
            </h3>
            <Badge variant="info">{`Código ${darfCode}`}</Badge>
          </div>
          <p style={{ fontSize: '0.8125rem', color: colors.textSecondary, margin: '4px 0 0 0' }}>
            Operações em bolsa de valores, mercadorias e futuros (Pessoa Física).
          </p>
        </div>

        <div>
          {effectiveBlocked ? (
            <Badge variant="negative">Bloqueado (Fail-Closed)</Badge>
          ) : isPayable ? (
            <Badge variant="negative">A Recolher</Badge>
          ) : isAccumulated ? (
            <Badge variant="warning">Acumulado (&lt; R$ 10)</Badge>
          ) : (
            <Badge variant="positive">Sem DARF Devido</Badge>
          )}
        </div>
      </div>

      {effectiveBlocked ? (
        <div
          style={{
            padding: `${spacing.md}px`,
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: `1px solid ${colors.negative}40`,
            borderRadius: `${borderRadius.sm}px`,
            fontSize: '0.8125rem',
            color: colors.textPrimary,
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 700, color: colors.negative, marginBottom: '6px' }}>
            🔒 Apuração bloqueada (Princípio Fail-Closed)
          </div>
          {isCostBlocked ? (
            <>
              <div>
                <strong>Motivo:</strong> Custo de aquisição documentalmente incompleto. Custo de
                aquisição não comprovado.
              </div>
              <div style={{ marginTop: '4px' }}>
                <strong>Ativos afetados:</strong>{' '}
                {hasBlockerTickers
                  ? blockerTickers.join(', ')
                  : 'ativos com custo de aquisição não comprovado (ver detalhamento na apuração)'}
              </div>
              <div style={{ marginTop: '4px' }}>
                <strong>Cálculo do mês:</strong> Não concluído — DARF não determinado.
              </div>
              <div style={{ marginTop: '6px' }}>
                <strong>Ação necessária:</strong> Registrar comprovação do custo de aquisição na aba{' '}
                {onGoToEvidence ? (
                  <button
                    type="button"
                    onClick={onGoToEvidence}
                    data-testid="darf-goto-evidence-btn"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: colors.accent,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                      minHeight: '32px',
                    }}
                  >
                    Base de Custo &amp; Evidências
                  </button>
                ) : (
                  <em>Base de Custo &amp; Evidências</em>
                )}
                .
              </div>
            </>
          ) : (
            <>
              <div data-testid="darf-blocked-rule-reason">
                <strong>Motivo:</strong> o custo de aquisição está completo; o bloqueio vem de
                cobertura de regra fiscal de produção, não de pendência documental.
              </div>
              {hasBlockedCategories && (
                <div style={{ marginTop: '4px' }}>
                  <strong>Categorias sem regra verificada:</strong>{' '}
                  {blockedCategoryReasons
                    .map((entry) =>
                      entry.reasons.length > 0
                        ? `${entry.categoryLabel} (${entry.reasons.join('; ')})`
                        : entry.categoryLabel,
                    )
                    .join(', ')}
                </div>
              )}
              <div style={{ marginTop: '4px' }}>
                <strong>Cálculo do mês:</strong> Não concluído — DARF não determinado. O Atlas não
                estima imposto sem regra de produção verificada.
              </div>
              <div style={{ marginTop: '6px' }}>
                <strong>Ação necessária:</strong> nenhuma pendência na Base de Custo &amp;
                Evidências; a cobertura desta categoria depende de registro oficial de regra
                fiscal.
              </div>
            </>
          )}
        </div>
      ) : isAccumulated ? (
        <div
          style={{
            padding: `${spacing.md}px`,
            backgroundColor: 'rgba(234, 179, 8, 0.08)',
            border: `1px solid ${colors.warning}40`,
            borderRadius: `${borderRadius.sm}px`,
            fontSize: '0.8125rem',
            color: colors.textPrimary,
            lineHeight: 1.5,
          }}
        >
          <strong style={{ color: colors.warning }}>Regra de Valor Mínimo:</strong> O valor apurado
          ({taxDueFormatted}) é inferior a R$ 10,00 e foi acumulado para a próxima competência em
          que o total somado atinja o valor mínimo de emissão exigido pela Receita Federal.
        </div>
      ) : isPayable ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: `${spacing.md}px`,
            padding: `${spacing.md}px`,
            backgroundColor: colors.surfaceElevated,
            borderRadius: `${borderRadius.sm}px`,
            marginBottom: `${spacing.md}px`,
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Valor a Pagar</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.negative }}>
              {taxDueFormatted}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Vencimento</div>
            <div style={{ fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
              {dueDateFormatted}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              Código de Receita
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
              {darfCode}
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: `${spacing.md}px`,
            backgroundColor: colors.surfaceElevated,
            borderRadius: `${borderRadius.sm}px`,
            fontSize: '0.8125rem',
            color: colors.textSecondary,
          }}
        >
          Não foram apurados lucros tributáveis no mês, os ganhos foram isentos pela regra mensal
          ou foram integralmente compensados por prejuízos anteriores acumulados.
        </div>
      )}

      {/* Sicalc guidance is shown only when a payment is actually due. */}
      {(isPayable || isAccumulated) && (
        <div
          style={{
            marginTop: `${spacing.md}px`,
            padding: `${spacing.sm}px ${spacing.md}px`,
            backgroundColor: 'rgba(59, 130, 246, 0.05)',
            borderRadius: `${borderRadius.sm}px`,
            fontSize: '0.75rem',
            color: colors.textSecondary,
            lineHeight: 1.5,
          }}
        >
          <strong>Orientações de Pagamento (Sicalc / Receita Federal):</strong> O recolhimento de
          impostos sobre renda variável deve ser efetuado até o último dia útil do mês subsequente via{' '}
          <strong>Sicalc Web</strong> com o código de receita <strong>6015</strong>.
        </div>
      )}
    </Card>
  );
};
