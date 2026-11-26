import React from 'react';
import { colors, borderRadius } from '@atlas/ui';
import type { TransferEvidenceRecordVM } from '@atlas/ui';
import { Badge, Card } from '../../../components/ui';

/**
 * APP-23D-R3B — read-only TRANSFER_IN evidence detail.
 * Shows what is proven, what is missing and the reconstruction readiness.
 * It has no mutation action and never infers a cost or acquisition date.
 */

export interface TransferEvidenceDetailProps {
  record: TransferEvidenceRecordVM;
}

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

const Field: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
    <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>{label}</span>
    <span style={{ fontSize: '0.875rem', color: colors.textPrimary }}>{value}</span>
  </div>
);

const List: React.FC<{
  title: string;
  items: Array<{ label: string; detail?: string }>;
  empty: string;
  testId: string;
}> = ({ title, items, empty, testId }) => (
  <div style={{ marginTop: '10px' }}>
    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '4px' }}>
      {title}
    </div>
    {items.length === 0 ? (
      <p data-testid={testId} style={{ margin: 0, fontSize: '0.8125rem', color: colors.textMuted }}>
        {empty}
      </p>
    ) : (
      <ul data-testid={testId} style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} style={{ fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}>
            <span>{item.label}</span>
            {item.detail && <span style={{ color: colors.textMuted }}> · {item.detail}</span>}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const TransferEvidenceDetail: React.FC<TransferEvidenceDetailProps> = ({ record }) => (
  <div data-testid="transfer-evidence-detail" data-gap-id={record.gapId} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
            {record.ticker} · {record.assetName}
          </h3>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
            Transferência de entrada · {record.tradeDateDisplay} · {record.accountName}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Badge variant={record.readinessVariant} data-testid="transfer-readiness">
            {record.readinessLabel}
          </Badge>
          <Badge variant={record.strengthVariant} data-testid="transfer-strength">
            {record.strengthLabel}
          </Badge>
          {record.reconstruction && (
            <>
              <Badge variant="positive" data-testid="transfer-cost-applied">
                {record.reconstruction.appliedLabel}
              </Badge>
              <Badge variant="warning" data-testid="transfer-documentary-pending">
                {record.reconstruction.documentaryPendingLabel}
              </Badge>
            </>
          )}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '16px' }}>
        <Field label="Quantidade transferida" value={record.quantityFormatted} />
        <Field label="Data da transferência" value={record.tradeDateDisplay} />
        <Field label="Conta" value={record.accountName} />
        <Field label="Instituição" value={record.institutionName} />
        <Field label="Origem do registro" value={`${record.source}${record.provider ? ` / ${record.provider}` : ''}`} />
        <Field label="Moeda" value={record.currency} />
      </div>
      {record.notes && (
        <p style={{ margin: '12px 0 0', fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.5 }}>
          <strong>Proveniência:</strong> {record.notes}
        </p>
      )}
    </Card>

    <Card>
      <h4 style={{ margin: '0 0 12px 0', fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
        Posição atual e custo no ledger
      </h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <Field label="Quantidade na conta" value={record.currentPosition.accountQuantityFormatted} />
        <Field label="Quantidade na carteira" value={record.currentPosition.portfolioQuantityFormatted} />
        <Field label="Status do custo" value={record.currentPosition.costBasisStatusLabel} />
        <Field label="Custo total" value={record.currentPosition.totalCostFormatted} />
        <Field label="Custo médio" value={record.currentPosition.averageCostFormatted} />
        <Field label="Pareamento da transferência" value={record.appliedTransferStatusLabel} />
      </div>
      <p style={{ margin: '12px 0 0', fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.5 }}>
        A posição atual é 100% originada desta transferência quando não há outra aquisição do ativo.
        O custo incompleto no ledger não é preenchido por cotação, patrimônio ou média atual.
      </p>
    </Card>

    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
          Evidência de custo
        </h4>
        <Badge variant={record.strengthVariant}>{record.evidence.strengthLabel}</Badge>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '12px' }}>
        <Field label="Cotas cobertas" value={record.evidence.coveredQuantityFormatted} />
        <Field label="Cobertura" value={record.evidence.coveragePercentFormatted} />
        <Field label="Custo histórico" value={record.evidence.totalHistoricalCostFormatted} />
        <Field label="Registros verificados" value={String(record.evidence.verifiedCount)} />
        <Field
          label="Custos unitários"
          value={record.evidence.unitCostsFormatted.length > 0 ? record.evidence.unitCostsFormatted.join(', ') : '—'}
        />
        <Field
          label="Datas de aquisição"
          value={record.evidence.acquisitionDatesDisplay.length > 0 ? record.evidence.acquisitionDatesDisplay.join(', ') : '—'}
        />
      </div>

      <div style={{ marginTop: '14px' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textSecondary, marginBottom: '6px' }}>
          Checklist de evidência
        </div>
        <ul data-testid="transfer-checklist" style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {record.checklist.map((item) => (
            <li key={item.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
              <Badge variant={item.statusVariant}>{item.statusLabel}</Badge>
              <span style={{ fontSize: '0.8125rem', color: colors.textPrimary }}>{item.label}</span>
              {item.detail && <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>· {item.detail}</span>}
            </li>
          ))}
        </ul>
      </div>

      <List title="Evidência existente" items={record.evidencePresent} empty="Nenhuma evidência registrada." testId="transfer-evidence-present" />
      <List title="Evidência faltante" items={record.evidenceMissing} empty="Nenhuma pendência documental identificada." testId="transfer-evidence-missing" />
    </Card>

    <Card>
      <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
        Impacto e prévia de reconstrução
      </h4>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {record.impactedMetricLabels.map((label) => <Chip key={label}>{label}</Chip>)}
        {record.affectedPresetLabels.map((label) => <Chip key={label}>{label}</Chip>)}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
        {record.taxImpactLabel}
      </p>
      <div style={{ marginTop: '12px', padding: '12px', border: `1px dashed ${colors.border}`, borderRadius: `${borderRadius.md}px` }}>
        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
          Prévia de reconstrução (design)
        </div>
        <div style={{ fontSize: '0.75rem', color: colors.textMuted, marginTop: '4px' }}>
          Gravação permitida nesta fase: <strong>não</strong>. A prévia canônica exigirá confirmação humana explícita.
        </div>
        {record.previewBlockers.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {record.previewBlockers.map((blocker) => (
              <li key={blocker} style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{blocker}</li>
            ))}
          </ul>
        )}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.5 }}>
        Nenhum custo, data ou transação é criado ou alterado nesta fase. Nenhuma inferência a partir de
        cotação, patrimônio ou média atual é permitida.
      </p>
    </Card>
  </div>
);
