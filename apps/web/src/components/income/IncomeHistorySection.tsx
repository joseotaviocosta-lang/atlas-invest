'use client';

import React from 'react';
import { colors, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Button, Card, EmptyState, SectionHeader, Select, Skeleton } from '@/components/ui';
import {
  formatCivilDateBr,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
  MONTH_SHORT_PT,
  type CanonicalIncomeEventDto,
  type IncomeDataQualityStatus,
  type IncomeEventType,
  type ProductIncomeStatus,
} from '@/api/income';

export interface IncomeHistoryFiltersState {
  readonly year?: number;
  readonly month?: number;
  readonly tickerFilter: string;
  readonly type?: IncomeEventType;
  readonly status: ProductIncomeStatus | 'ALL';
}

export interface IncomeHistorySectionProps {
  events: readonly CanonicalIncomeEventDto[];
  totalCount: number;
  hasMore: boolean;
  isLoading: boolean;
  isFetchingMore: boolean;
  overallDataQuality: IncomeDataQualityStatus;
  availableYears: readonly number[];
  filters: IncomeHistoryFiltersState;
  onChangeFilters: (next: IncomeHistoryFiltersState) => void;
  onResetFilters: () => void;
  onLoadMore: () => void;
  onSelectEvent: (event: CanonicalIncomeEventDto) => void;
}

export function IncomeHistorySection({
  events,
  totalCount,
  hasMore,
  isLoading,
  isFetchingMore,
  overallDataQuality,
  availableYears,
  filters,
  onChangeFilters,
  onResetFilters,
  onLoadMore,
  onSelectEvent,
}: IncomeHistorySectionProps) {
  const hasActiveFilter = Boolean(
    filters.year ||
      filters.month ||
      filters.tickerFilter.trim() !== '' ||
      filters.type ||
      filters.status !== 'ALL',
  );

  // Client-side ticker substring filter over already-fetched canonical rows (no financial math!)
  const visibleEvents = filters.tickerFilter.trim()
    ? events.filter((e) =>
        e.ticker.toLowerCase().includes(filters.tickerFilter.trim().toLowerCase()),
      )
    : events;

  return (
    <section aria-labelledby="income-history-heading">
      <SectionHeader
        title="Histórico de proventos"
        description={
          totalCount > 0
            ? `${totalCount} eventos canônicos em BRL (ordenados do mais recente ao mais antigo).`
            : 'Consulte dividendos, JCP e rendimentos de FIIs com transparência de valores bruto, IR e líquido.'
        }
      />
      <Card>
        {/* Filters */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: `${spacing.sm}px`,
            marginBottom: `${spacing.base}px`,
          }}
        >
          <Select
            label="Ano"
            value={filters.year ? String(filters.year) : ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                year: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            options={[
              { value: '', label: 'Todos os anos' },
              ...availableYears.map((yr) => ({ value: String(yr), label: String(yr) })),
            ]}
          />

          <Select
            label="Mês"
            value={filters.month ? String(filters.month) : ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                month: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            options={[
              { value: '', label: 'Todos os meses' },
              ...MONTH_SHORT_PT.map((label, idx) => ({
                value: String(idx + 1),
                label,
              })),
            ]}
          />

          <Select
            label="Tipo"
            value={filters.type ?? ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                type: (e.target.value || undefined) as IncomeEventType | undefined,
              })
            }
            options={[
              { value: '', label: 'Todos os tipos' },
              { value: 'DIVIDEND', label: 'Dividendos' },
              { value: 'JCP', label: 'JCP' },
              { value: 'FII_INCOME', label: 'Rendimentos de FII' },
            ]}
          />

          <Select
            label="Status"
            value={filters.status}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                status: e.target.value as ProductIncomeStatus | 'ALL',
              })
            }
            options={[
              { value: 'ALL', label: 'Todos os status' },
              { value: 'RECEIVED', label: 'Recebido' },
              { value: 'PROVISIONED', label: 'Provisionado' },
            ]}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label
              htmlFor="income-ticker-filter"
              style={{ fontSize: '0.75rem', fontWeight: 500, color: colors.textSecondary }}
            >
              Ativo
            </label>
            <input
              id="income-ticker-filter"
              type="text"
              placeholder="Ex.: SNAG11"
              value={filters.tickerFilter}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  tickerFilter: e.target.value,
                })
              }
              style={{
                height: '40px',
                padding: '0 0.75rem',
                borderRadius: '8px',
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.surface,
                color: colors.textPrimary,
                fontSize: '0.875rem',
              }}
            />
          </div>
        </div>

        {/* Loading */}
        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px` }}>
            <Skeleton height="40px" />
            <Skeleton height="40px" />
            <Skeleton height="40px" />
          </div>
        ) : visibleEvents.length === 0 ? (
          /* Distinct Empty States (A: sem cobertura, B: filtro sem resultados, C: sem eventos) */
          hasActiveFilter ? (
            <EmptyState
              icon="🔎"
              title="Nenhum resultado para os filtros aplicados"
              description="Tente ajustar ano, mês, ativo, tipo ou status para visualizar outros proventos."
              actionLabel="Limpar filtros"
              onAction={onResetFilters}
            />
          ) : overallDataQuality === 'INSUFFICIENT_DATA' ? (
            <EmptyState
              icon="📊"
              title="Sem cobertura de histórico para este período"
              description="Ainda não há arquivos oficiais de proventos importados para o período selecionado. Isso não significa que seus proventos foram zero."
            />
          ) : (
            <EmptyState
              icon="💰"
              title="Nenhum provento registrado"
              description="Os proventos recebidos e confirmados da sua carteira em BRL aparecerão aqui."
            />
          )
        ) : (
          <>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <table
                data-testid="income-history-table"
                style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}
              >
                <thead>
                  <tr
                    style={{
                      borderBottom: `1px solid ${colors.border}`,
                      textAlign: 'left',
                      color: colors.textSecondary,
                      fontSize: '0.75rem',
                    }}
                  >
                    <th style={{ padding: '0.625rem 0.75rem' }}>Data</th>
                    <th style={{ padding: '0.625rem 0.75rem' }}>Ativo</th>
                    <th style={{ padding: '0.625rem 0.75rem' }}>Tipo</th>
                    <th style={{ padding: '0.625rem 0.75rem' }}>Status</th>
                    <th style={{ padding: '0.625rem 0.75rem', textAlign: 'right' }}>Bruto</th>
                    <th style={{ padding: '0.625rem 0.75rem', textAlign: 'right' }}>IR</th>
                    <th style={{ padding: '0.625rem 0.75rem', textAlign: 'right' }}>Líquido</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEvents.map((evt) => {
                    const statusVariant =
                      evt.status === 'PAID'
                        ? 'positive'
                        : evt.status === 'PAYABLE'
                          ? 'info'
                          : 'warning';
                    return (
                      <tr
                        key={evt.identityKey}
                        tabIndex={0}
                        role="button"
                        onClick={() => onSelectEvent(evt)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectEvent(evt);
                          }
                        }}
                        style={{
                          borderBottom: `1px solid ${colors.border}`,
                          cursor: 'pointer',
                        }}
                      >
                        <td style={{ padding: '0.75rem', color: colors.textPrimary, whiteSpace: 'nowrap' }}>
                          {evt.paymentDate ? formatCivilDateBr(evt.paymentDate) : 'Sem data'}
                        </td>
                        <td style={{ padding: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
                          {evt.ticker}
                        </td>
                        <td style={{ padding: '0.75rem', color: colors.textSecondary }}>
                          {formatIncomeTypeLabel(evt.incomeType)}
                        </td>
                        <td style={{ padding: '0.75rem' }}>
                          <Badge variant={statusVariant}>{formatIncomeStatusLabel(evt.status)}</Badge>
                        </td>
                        <td
                          style={{
                            padding: '0.75rem',
                            textAlign: 'right',
                            color: colors.textSecondary,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {formatCurrency(evt.grossAmount, evt.currency)}
                        </td>
                        <td
                          style={{
                            padding: '0.75rem',
                            textAlign: 'right',
                            color: colors.textMuted,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {evt.withholdingTax !== null
                            ? formatCurrency(evt.withholdingTax, evt.currency)
                            : '—'}
                        </td>
                        <td
                          style={{
                            padding: '0.75rem',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: colors.textPrimary,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {formatCurrency(evt.netAmount, evt.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {hasMore && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  marginTop: `${spacing.base}px`,
                }}
              >
                <Button variant="secondary" onClick={onLoadMore} disabled={isFetchingMore}>
                  {isFetchingMore ? 'Carregando...' : 'Carregar mais proventos'}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
