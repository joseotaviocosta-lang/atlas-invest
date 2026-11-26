import React, { useMemo, useState } from 'react';
import {
  colors,
  borderRadius,
  mapEvidenceGaps,
  filterEvidenceGaps,
  groupEvidenceGaps,
  EvidenceFilter,
  EvidenceGroupBy,
  EvidenceGapVM,
  EVIDENCE_GAP_SEVERITY_VARIANTS,
  EVIDENCE_GAP_STATUS_VARIANTS,
} from '@atlas/ui';
import { usePerformanceEvidenceGaps } from '../hooks';
import { traceClientEvent } from '../../../lib/client-trace';
import {
  Badge,
  Card,
  Disclosure,
  EmptyState,
  ErrorState,
  SegmentedControl,
  Skeleton,
  StatCard,
} from '../../../components/ui';

/**
 * APP-23D-R3A — Domestic Historical Evidence Workbench.
 *
 * Read-only: it displays the derived R3 evidence gaps and what documents would
 * be needed. It never creates, corrects or infers financial events.
 */
export interface HistoricalEvidenceWorkbenchProps {
  portfolioId: string | null;
  /** Evidence-gap trace id from the R3 "Ver pendências históricas" deep link. */
  focusedGapId?: string | null;
}

const FILTER_OPTIONS = [
  { id: 'ALL', label: 'Todos', testId: 'evidence-filter-all' },
  { id: 'CASH', label: 'Aportes/Caixa', testId: 'evidence-filter-cash' },
  { id: 'TRANSFER', label: 'Transferências', testId: 'evidence-filter-transfer' },
  { id: 'CORPORATE', label: 'Eventos societários', testId: 'evidence-filter-corporate' },
  { id: 'QUOTES', label: 'Cotações', testId: 'evidence-filter-quotes' },
];

const GROUP_OPTIONS = [
  { id: 'CATEGORY', label: 'Categoria', testId: 'evidence-group-category' },
  { id: 'ASSET', label: 'Ativo', testId: 'evidence-group-asset' },
  { id: 'SEVERITY', label: 'Severidade', testId: 'evidence-group-severity' },
];

const Chip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      borderRadius: `${borderRadius.full}px`,
      border: `1px solid ${colors.border}`,
      backgroundColor: colors.surfaceElevated,
      color: colors.textSecondary,
      fontSize: '0.75rem',
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </span>
);

const EvidenceList: React.FC<{
  title: string;
  items: Array<{ type: string; label: string }>;
  emptyLabel: string;
  testId: string;
}> = ({ title, items, emptyLabel, testId }) => (
  <div style={{ marginTop: '10px' }}>
    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '4px' }}>
      {title}
    </div>
    {items.length === 0 ? (
      <p data-testid={testId} style={{ margin: 0, fontSize: '0.8125rem', color: colors.textMuted }}>
        {emptyLabel}
      </p>
    ) : (
      <ul data-testid={testId} style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {items.map((item, index) => (
          <li key={`${item.type}-${index}`} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            {item.label}
          </li>
        ))}
      </ul>
    )}
  </div>
);

const GapCard: React.FC<{ gap: EvidenceGapVM; focused: boolean }> = ({ gap, focused }) => (
  <div data-testid="evidence-gap-card" data-gap-id={gap.id}>
    <Card style={focused ? { borderColor: colors.warning } : undefined}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '12px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <h4 style={{ margin: '0 0 4px 0', fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
          {gap.title}
        </h4>
        <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
          {gap.scopeLabel} · {gap.intervalLabel}
        </p>
      </div>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <Badge variant={EVIDENCE_GAP_STATUS_VARIANTS[gap.status]} data-testid="evidence-gap-status">
          {gap.statusLabel}
        </Badge>
        {gap.ownerDeclarationApplied && (
          <>
            <Badge variant="positive" data-testid="evidence-gap-owner-declaration">
              {gap.ownerDeclarationLabel}
            </Badge>
            <Badge variant="warning" data-testid="evidence-gap-documentary-pending">
              {gap.documentaryPendingLabel}
            </Badge>
          </>
        )}
        <Badge
          variant={EVIDENCE_GAP_SEVERITY_VARIANTS[gap.severity]}
          data-testid="evidence-gap-severity"
        >
          {gap.severityLabel}
        </Badge>
      </div>
    </div>

    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
      {gap.affectedTickers.length > 0 ? (
        gap.affectedTickers.map((ticker) => <Chip key={ticker}>{ticker}</Chip>)
      ) : (
        <Chip>Carteira</Chip>
      )}
      {gap.affectedPresetLabels.map((preset) => (
        <Chip key={`preset-${preset}`}>{preset}</Chip>
      ))}
    </div>

    <p style={{ margin: '10px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
      <strong style={{ color: colors.textPrimary }}>Impacta:</strong>{' '}
      {gap.impactedMetricLabels.join(', ') || '—'}
    </p>

    {gap.code === 'TRANSFER_IN_COST_INCOMPLETE' && (
      <a
        href={`#/portfolio/transfer-evidence/${gap.id}`}
        data-testid="transfer-evidence-link"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '44px',
          marginTop: '10px',
          padding: '0 14px',
          borderRadius: `${borderRadius.md}px`,
          border: `1px solid ${colors.accent}`,
          color: colors.accent,
          backgroundColor: colors.accentSubtle,
          fontSize: '0.8125rem',
          fontWeight: 600,
          textDecoration: 'none',
        }}
      >
        Ver detalhes da transferência
      </a>
    )}

    <div style={{ marginTop: '8px' }}>
      <Disclosure
        title="Evidência e próxima ação"
        testId={`evidence-gap-details-${gap.id}`}
        defaultOpen={focused}
      >
        <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: colors.textSecondary, lineHeight: 1.5 }}>
          {gap.description}
        </p>
        <EvidenceList
          title="Evidência existente"
          items={gap.evidencePresent}
          emptyLabel="Nenhuma evidência registrada."
          testId="evidence-present"
        />
        <EvidenceList
          title="Evidência faltante"
          items={gap.evidenceMissing}
          emptyLabel="Nenhuma pendência documental identificada."
          testId="evidence-missing"
        />
        <p style={{ margin: '12px 0 0', fontSize: '0.875rem', color: colors.textPrimary, lineHeight: 1.5 }}>
          <strong>Próxima ação recomendada:</strong> {gap.recommendedAction}
        </p>
        <p style={{ margin: '10px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
          Pendência informativa e somente leitura. Nenhum evento financeiro é alterado automaticamente.
        </p>
      </Disclosure>
    </div>
    </Card>
  </div>
);

export const HistoricalEvidenceWorkbench: React.FC<HistoricalEvidenceWorkbenchProps> = ({
  portfolioId,
  focusedGapId,
}) => {
  const { data, isLoading, isError, refetch } = usePerformanceEvidenceGaps(portfolioId);
  const [filter, setFilter] = useState<EvidenceFilter>('ALL');
  const [groupBy, setGroupBy] = useState<EvidenceGroupBy>('CATEGORY');

  const vm = useMemo(() => mapEvidenceGaps(data?.data ?? null), [data]);
  const filteredGaps = useMemo(
    () => (vm ? filterEvidenceGaps(vm.gaps, filter) : []),
    [vm, filter],
  );
  const groups = useMemo(() => groupEvidenceGaps(filteredGaps, groupBy), [filteredGaps, groupBy]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          {[0, 1, 2, 3].map((index) => (
            <Card key={index}>
              <Skeleton height={80} />
            </Card>
          ))}
        </div>
        <Card>
          <Skeleton height={120} />
        </Card>
        <Card>
          <Skeleton height={120} />
        </Card>
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Não foi possível carregar as pendências históricas"
        message="Ocorreu uma falha ao derivar as evidências do período. Tente novamente."
        onRetry={() => void refetch()}
      />
    );
  }

  if (!vm || vm.gaps.length === 0) {
    return (
      <EmptyState
        title="Nenhuma pendência histórica material identificada."
        description="A rentabilidade doméstica não possui lacunas de evidência conhecidas no momento."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <StatCard
          label="Gaps abertos"
          value={String(vm.summary.open)}
          subValue={`${vm.summary.evidencePending} com evidência pendente`}
        />
        <StatCard
          label="Bloqueantes"
          value={String(vm.summary.blocking)}
          subValue="Impedem apresentação responsável"
        />
        <StatCard
          label="Ativos afetados"
          value={String(vm.summary.affectedAssets)}
          subValue="Com pendência de evidência"
        />
        <StatCard
          label="Períodos parciais"
          value={String(vm.summary.affectedPeriods)}
          subValue="Presets com confiança parcial"
        />
      </div>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>Filtrar:</span>
            <SegmentedControl
              options={FILTER_OPTIONS}
              activeId={filter}
              onChange={(id) => {
                setFilter(id as EvidenceFilter);
                if (id === 'TRANSFER') {
                  traceClientEvent('EVIDENCE_WORKBENCH_FILTER_SELECTED', {
                    fields: { category: 'TRANSFERS' },
                  });
                }
              }}
              testId="evidence-filters"
              ariaLabel="Filtrar pendências históricas"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>Agrupar por:</span>
            <SegmentedControl
              options={GROUP_OPTIONS}
              activeId={groupBy}
              onChange={(id) => setGroupBy(id as EvidenceGroupBy)}
              testId="evidence-grouping"
              ariaLabel="Agrupar pendências históricas"
            />
          </div>
        </div>
      </Card>

      {filteredGaps.length === 0 ? (
        <EmptyState
          title="Nenhuma pendência neste filtro."
          description="Selecione outro filtro para visualizar as demais pendências históricas."
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} data-testid="evidence-group" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
              {group.label} <span style={{ color: colors.textMuted }}>({group.gaps.length})</span>
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {group.gaps.map((gap) => (
                <GapCard
                  key={gap.id}
                  gap={gap}
                  focused={
                    gap.id === focusedGapId ||
                    (focusedGapId ? gap.traceIds.includes(focusedGapId) : false)
                  }
                />
              ))}
            </div>
          </section>
        ))
      )}

      <p style={{ margin: 0, fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.5 }}>
        Estas pendências são derivadas do livro-razão e do histórico de cotações. Elas não alteram
        transações, posições, custo ou cotações; indicam apenas qual evidência documental permitiria
        elevar a confiança da rentabilidade. Nenhum evento financeiro é alterado automaticamente.
      </p>
    </div>
  );
};
