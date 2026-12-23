'use client';

import React, { useState } from 'react';
import { colors, borderRadius, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Modal } from '@/components/ui';
import {
  formatCivilDateBr,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
  formatSourceLabel,
  type CanonicalIncomeEventDto,
} from '@/api/income';

export interface IncomeEventDetailModalProps {
  event: CanonicalIncomeEventDto | null;
  onClose: () => void;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.5rem 0',
        borderBottom: `1px solid ${colors.border}`,
        gap: `${spacing.base}px`,
      }}
    >
      <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>{label}</span>
      <span
        style={{
          fontSize: '0.875rem',
          fontWeight: 500,
          color: colors.textPrimary,
          textAlign: 'right',
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function IncomeEventDetailModal({ event, onClose }: IncomeEventDetailModalProps) {
  const [showTechnicalSource, setShowTechnicalSource] = useState(false);

  if (!event) return null;

  const statusVariant =
    event.status === 'PAID'
      ? 'positive'
      : event.status === 'PAYABLE'
        ? 'info'
        : event.status === 'ENTITLED'
          ? 'warning'
          : 'neutral';

  const meta = event.provenance.metadata ?? {};
  const fileName =
    typeof meta.fileName === 'string'
      ? meta.fileName
      : typeof meta.documentName === 'string'
        ? meta.documentName
        : null;

  return (
    <Modal
      isOpen={Boolean(event)}
      onClose={onClose}
      title={`${event.ticker} · ${formatIncomeTypeLabel(event.incomeType)}`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px` }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: `${spacing.xs}px`,
          }}
        >
          <Badge variant={statusVariant}>{formatIncomeStatusLabel(event.status)}</Badge>
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            {formatSourceLabel(event.provenance.sourceType)}
          </span>
        </div>

        <DetailRow label="Ativo" value={event.ticker} />
        <DetailRow label="Tipo de provento" value={formatIncomeTypeLabel(event.incomeType)} />
        <DetailRow
          label="Data de pagamento"
          value={
            event.paymentDate
              ? formatCivilDateBr(event.paymentDate)
              : 'Data de pagamento ainda não informada'
          }
        />
        {event.declaredDate && (
          <DetailRow label="Data de declaração" value={formatCivilDateBr(event.declaredDate)} />
        )}
        {event.recordDate && (
          <DetailRow label="Data COM" value={formatCivilDateBr(event.recordDate)} />
        )}
        {event.exDate && <DetailRow label="Data EX" value={formatCivilDateBr(event.exDate)} />}
        <DetailRow label="Quantidade elegível" value={event.eligibleQuantity ?? '—'} />
        <DetailRow
          label="Valor por unidade"
          value={
            event.amountPerUnit
              ? formatCurrency(event.amountPerUnit, {
                  currencyCode: event.currency,
                  decimalPlaces: 4,
                })
              : '—'
          }
        />
        <DetailRow
          label="Valor bruto"
          value={formatCurrency(event.grossAmount, event.currency)}
        />
        <DetailRow
          label="IR retido"
          value={
            event.withholdingTax !== null
              ? formatCurrency(event.withholdingTax, event.currency)
              : '—'
          }
        />
        <DetailRow
          label="Valor líquido"
          value={
            <strong style={{ color: colors.textPrimary }}>
              {formatCurrency(event.netAmount, event.currency)}
            </strong>
          }
        />

        <div
          style={{
            marginTop: `${spacing.sm}px`,
            padding: `${spacing.sm}px ${spacing.md}px`,
            borderRadius: `${borderRadius.md}px`,
            backgroundColor: colors.surfaceElevated,
            border: `1px solid ${colors.border}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
              {formatSourceLabel(event.provenance.sourceType)}
            </span>
            <button
              type="button"
              onClick={() => setShowTechnicalSource((prev) => !prev)}
              style={{
                background: 'transparent',
                border: 'none',
                color: colors.accent,
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '0.25rem 0.5rem',
              }}
            >
              {showTechnicalSource ? 'Ocultar detalhes da origem' : 'Ver detalhes da origem'}
            </button>
          </div>
          {showTechnicalSource && (
            <div
              style={{
                marginTop: `${spacing.xs}px`,
                fontSize: '0.75rem',
                color: colors.textSecondary,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div>Origem: {event.provenance.sourceName}</div>
              {fileName && <div>Arquivo: {fileName}</div>}
              <div>Observado em: {formatCivilDateBr(event.provenance.observedAt.slice(0, 10))}</div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
