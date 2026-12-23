'use client';

import React from 'react';
import { colors, borderRadius, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Card, EmptyState, SectionHeader } from '@/components/ui';
import {
  formatCivilDateBr,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
  type CanonicalIncomeEventDto,
  type IncomeUpcomingResponseDto,
} from '@/api/income';

export interface IncomeUpcomingSectionProps {
  upcoming: IncomeUpcomingResponseDto;
  onSelectEvent: (event: CanonicalIncomeEventDto) => void;
}

export function IncomeUpcomingSection({
  upcoming,
  onSelectEvent,
}: IncomeUpcomingSectionProps) {
  const datedCount = upcoming.dated.length;
  const unknownCount = upcoming.paymentDateUnknown.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
      {/* 5. Próximos pagamentos (Dated PAYABLE) */}
      <section aria-labelledby="upcoming-dated-heading">
        <SectionHeader
          title="Próximos pagamentos"
          description={
            datedCount > 0
              ? `${datedCount} pagamentos confirmados com data definida, do mais próximo ao mais distante.`
              : 'Somente proventos oficialmente confirmados aparecem nesta agenda.'
          }
        />
        <Card>
          {datedCount === 0 ? (
            <EmptyState
              icon="📅"
              title="Nenhum pagamento com data definida"
              description="Não há proventos confirmados com data de pagamento agendada no momento."
            />
          ) : (
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <table
                data-testid="upcoming-dated-table"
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
                    <th style={{ padding: '0.625rem 0.75rem', textAlign: 'right' }}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.dated.map((evt) => (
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
                        {formatCivilDateBr(evt.paymentDate)}
                      </td>
                      <td style={{ padding: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
                        {evt.ticker}
                      </td>
                      <td style={{ padding: '0.75rem', color: colors.textSecondary }}>
                        {formatIncomeTypeLabel(evt.incomeType)}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <Badge variant="info">{formatIncomeStatusLabel(evt.status)}</Badge>
                      </td>
                      <td
                        style={{
                          padding: '0.75rem',
                          textAlign: 'right',
                          fontWeight: 600,
                          color: colors.textPrimary,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatCurrency(evt.netAmount, evt.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* 6. Pagamento ainda não definido (paymentDate = null) */}
      <section aria-labelledby="upcoming-unknown-heading">
        <SectionHeader
          title="Pagamento ainda não definido"
          description={
            unknownCount > 0
              ? `${unknownCount} proventos confirmados cuja data de pagamento ainda não foi informada pela empresa.`
              : 'Todos os proventos confirmados possuem data de pagamento definida.'
          }
        />
        <Card>
          {unknownCount === 0 ? (
            <EmptyState
              icon="🗓️"
              title="Nenhum provento sem data definida"
              description="Quando houver proventos confirmados sem data de pagamento, eles aparecerão aqui sem serem forçados em um mês artificial."
            />
          ) : (
            <div
              data-testid="upcoming-unknown-list"
              style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px` }}
            >
              {upcoming.paymentDateUnknown.map((evt) => (
                <button
                  key={evt.identityKey}
                  type="button"
                  onClick={() => onSelectEvent(evt)}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: `${spacing.sm}px`,
                    padding: `${spacing.sm}px ${spacing.md}px`,
                    borderRadius: `${borderRadius.md}px`,
                    border: `1px solid ${colors.border}`,
                    backgroundColor: colors.surfaceElevated,
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    minHeight: '44px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.md}px` }}>
                    <strong style={{ fontSize: '0.9375rem', color: colors.textPrimary }}>
                      {evt.ticker}
                    </strong>
                    <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                      {formatIncomeTypeLabel(evt.incomeType)}
                    </span>
                    <Badge variant="warning">{formatIncomeStatusLabel(evt.status)}</Badge>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: `${spacing.base}px`,
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
                      Data de pagamento ainda não informada
                    </span>
                    <strong style={{ fontSize: '0.9375rem', color: colors.textPrimary }}>
                      {formatCurrency(evt.netAmount, evt.currency)}
                    </strong>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
