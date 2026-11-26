import React, { useEffect, useReducer } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import type {
  TransferCostConfirmRequest,
  TransferCostPreviewUiState,
  TransferCostPreviewVM,
} from '@atlas/ui';
import { Badge, Card } from '../../../components/ui';
import { beginPreviewAttempt, shortId, traceClientEvent } from '../../../lib/client-trace';
import { useMountTrace } from '../../../lib/route-trace';
import { PreviewDiagnosticsPanel } from './PreviewDiagnosticsPanel';
import {
  buildTransferCostModalSnapshot,
  deriveTransferCostConfirmationGate,
  initialTransferCostConfirmationFlowState,
  transferCostConfirmationFlowReducer,
} from '../transfer-cost-confirmation-gate';

export interface TransferCostPreviewViewProps {
  preview: TransferCostPreviewVM | null;
  state: TransferCostPreviewUiState;
  isLoading: boolean;
  isConfirming?: boolean;
  confirmError?: string | null;
  errorMessage?: string | null;
  onGenerate: (traceId?: string) => void;
  onConfirm?: (request: TransferCostConfirmRequest) => void | Promise<void>;
}

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 style={{ margin: '0 0 10px', fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
    {children}
  </h4>
);

const KeyValue: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
    <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>{label}</span>
    <span style={{ fontSize: '0.875rem', color: colors.textPrimary }}>{value}</span>
  </div>
);

const WarningList: React.FC<{ items: Array<{ label: string; severity: string }> }> = ({
  items,
}) => (
  <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
    {items.map((item, index) => (
      <li
        key={`${item.label}-${index}`}
        style={{
          fontSize: '0.8125rem',
          color: item.severity === 'warning' ? colors.warning : colors.textSecondary,
        }}
      >
        {item.label}
      </li>
    ))}
  </ul>
);

export const TransferCostPreviewView: React.FC<TransferCostPreviewViewProps> = ({
  preview,
  state,
  isLoading,
  isConfirming = false,
  confirmError = null,
  errorMessage,
  onGenerate,
  onConfirm,
}) => {
  // Single source of truth for the confirmation flow. Acknowledgement, modal,
  // snapshot and in-flight guard all live in one reducer so no two controls can
  // disagree about whether a write is allowed.
  const [flow, dispatchFlow] = useReducer(
    transferCostConfirmationFlowReducer,
    initialTransferCostConfirmationFlowState,
  );

  useMountTrace(
    'TRANSFER_COST_PREVIEW_VIEW_MOUNTED',
    'TRANSFER_COST_PREVIEW_VIEW_UNMOUNTED',
    () => ({ ticker: preview?.ticker ?? 'ITSA4', gap: shortId(preview?.gapId) }),
  );

  const gate = deriveTransferCostConfirmationGate({
    preview,
    state,
    acknowledged: flow.acknowledged,
    isSubmitting: isConfirming || flow.submitInFlight,
    isLoading,
  });

  // Every new preview object (fresh generation or server refresh) invalidates
  // the previous acknowledgement, the open modal and any pending error.
  useEffect(() => {
    dispatchFlow({ type: 'PREVIEW_RECEIVED' });
  }, [preview]);

  // HV02 — one trace line per mounted target so a future attempt is attributable.
  useEffect(() => {
    traceClientEvent('PREVIEW_UI_RENDERED', {
      fields: { ticker: preview?.ticker ?? 'ITSA4', stage: state },
    });
  }, [preview?.gapId, state]);

  const openSecondStep = (): void => {
    dispatchFlow({
      type: 'MODAL_OPENED',
      canConfirm: gate.canConfirm,
      snapshot: buildTransferCostModalSnapshot(preview),
    });
  };

  const cancelSecondStep = (): void => {
    dispatchFlow({ type: 'MODAL_CANCELLED' });
  };

  const submitConfirmation = (): void => {
    const snapshot = flow.modalSnapshot;
    if (!snapshot || !gate.canConfirm || !onConfirm) return;
    dispatchFlow({ type: 'SUBMIT_STARTED', canConfirm: gate.canConfirm });
    Promise.resolve(
      onConfirm({
        expectedLedgerFingerprint: snapshot.ledgerFingerprint,
        expectedEvidenceFingerprint: snapshot.evidenceFingerprint,
        acknowledgement: true,
        acknowledgementKey: snapshot.acknowledgementKey,
        policyVersion: snapshot.policyVersion,
      }),
    )
      .then(() => {
        dispatchFlow({ type: 'SUBMIT_SUCCEEDED' });
      })
      .catch(() => {
        // The parent owns the canonical, human-readable message (mapped from the
        // API error code). Here we only release the in-flight guard so a retry
        // after regenerating the preview is possible.
        dispatchFlow({ type: 'SUBMIT_FAILED' });
      });
  };

  return (
  <Card>
    <div data-testid="transfer-cost-preview">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: '1.0625rem', fontWeight: 700, color: colors.textPrimary }}>
            Prévia de reconstrução de custo
          </h3>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}>
            Simulação estritamente read-only com os valores declarados pelo titular. Nenhum dado será gravado.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Badge variant="warning" data-testid="transfer-cost-preview-owner-badge">
            Declaração do titular
          </Badge>
          <Badge variant={preview?.documentaryStatusLabel.endsWith('ausente') === false ? 'positive' : 'negative'}>
            {preview?.documentaryStatusLabel ?? 'Documento primário: ausente'}
          </Badge>
          <Badge variant={state === 'ERROR' ? 'negative' : state === 'STALE' ? 'warning' : 'neutral'}>
            {state === 'READY'
              ? 'Prévia pronta (efêmera)'
              : state === 'STALE'
                ? 'Prévia desatualizada'
                : state === 'ERROR'
                  ? 'Erro na prévia'
                  : 'Prévia não gerada'}
          </Badge>
          {preview?.policy ? (
            <Badge
              variant={preview.reconstruction ? 'positive' : 'warning'}
              data-testid="transfer-cost-policy-gate-badge"
            >
              {preview.reconstruction
                ? 'Custo aplicado por declaração do titular'
                : 'Confirmação humana obrigatória'}
            </Badge>
          ) : null}
        </div>
      </div>

      <div
        data-testid="transfer-cost-preview-owner-banner"
        style={{
          marginTop: '12px',
          padding: '10px 12px',
          borderRadius: `${borderRadius.md}px`,
          border: `1px solid ${colors.warning}55`,
          backgroundColor: `${colors.warning}12`,
          color: colors.textPrimary,
          fontSize: '0.8125rem',
          lineHeight: 1.5,
        }}
      >
        {preview?.ownerBanner ??
          'Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.'}
      </div>
      <div
        data-testid="transfer-cost-preview-no-write"
        style={{
          marginTop: '8px',
          padding: '8px 12px',
          borderRadius: `${borderRadius.md}px`,
          border: `1px solid ${colors.border}`,
          backgroundColor: colors.surfaceElevated,
          color: colors.textSecondary,
          fontSize: '0.8125rem',
        }}
      >
        <strong style={{ color: colors.textPrimary }}>Nenhuma gravação será realizada.</strong>{' '}
        Prévia efêmera; não será persistida.
      </div>

      <button
        type="button"
        data-testid="transfer-cost-preview-button"
        data-preview-button="true"
        data-preview-state={state}
        onClick={() => beginPreviewAttempt(onGenerate)}
        disabled={isLoading}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '44px',
          marginTop: '12px',
          padding: '0 16px',
          borderRadius: `${borderRadius.md}px`,
          border: `1px solid ${colors.accent}`,
          backgroundColor: colors.accent,
          color: colors.background,
          fontSize: '0.875rem',
          fontWeight: 600,
          cursor: isLoading ? 'not-allowed' : 'pointer',
          opacity: isLoading ? 0.7 : 1,
        }}
      >
        {isLoading ? 'Gerando prévia…' : 'Pré-visualizar reconstrução'}
      </button>

      <PreviewDiagnosticsPanel />

      {state === 'ERROR' && (
        <p style={{ margin: '12px 0 0', fontSize: '0.8125rem', color: colors.negative }}>
          {errorMessage ?? 'Não foi possível gerar a prévia. Nenhuma gravação foi realizada.'}
        </p>
      )}

      {state === 'NOT_GENERATED' && !isLoading && (
        <p style={{ margin: '12px 0 0', fontSize: '0.8125rem', color: colors.textMuted }}>
          Gere a prévia para conferir o antes/depois. Nenhum valor será aplicado ao ledger.
        </p>
      )}

      {state === 'STALE' && (
        <p style={{ margin: '12px 0 0', fontSize: '0.8125rem', color: colors.warning }}>
          Esta prévia está desatualizada em relação ao estado atual. Gere novamente antes de qualquer decisão.
        </p>
      )}

      {preview && (state === 'READY' || state === 'STALE') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
          {preview.reconstruction && (
            <section data-testid="transfer-cost-reconstruction-receipt">
              <SectionTitle>Recibo da reconstrução de custo</SectionTitle>
              <div
                style={{
                  padding: '12px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.positive}55`,
                  backgroundColor: `${colors.positive}12`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '10px',
                }}
              >
                <KeyValue label="Evento" value={preview.reconstruction.eventId} />
                <KeyValue label="Ativo" value={preview.ticker} />
                <KeyValue label="Custo aplicado" value={preview.reconstruction.appliedCost} />
                <KeyValue label="Custo unitário" value={preview.reconstruction.appliedUnitCost} />
                <KeyValue label="Data de aquisição" value={preview.reconstruction.acquisitionDate} />
                <KeyValue label="Força da evidência" value={preview.reconstruction.evidenceStrengthLabel} />
                <KeyValue label="Documento" value={preview.reconstruction.documentaryStatusLabel} />
                <KeyValue label="Política" value={preview.reconstruction.policyVersion} />
                <KeyValue label="Registrado em" value={preview.reconstruction.recordedAt} />
              </div>
              <p style={{ margin: '8px 0 0', fontSize: '0.8125rem', color: colors.warning }}>
                {preview.reconstruction.primaryDocumentWarning} A revisão fiscal permanece necessária e
                nenhum imposto foi recalculado nesta operação.
              </p>
            </section>
          )}

          <section>
            <SectionTitle>Estado atual e projetado</SectionTitle>
            <div style={{ overflowX: 'auto' }}>
              <table
                data-testid="transfer-cost-preview-before-after"
                style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}
              >
                <thead>
                  <tr style={{ textAlign: 'left', color: colors.textMuted }}>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Métrica</th>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Atual</th>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Projetado</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.beforeAfterRows.map((row) => (
                    <tr key={row.key}>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary, verticalAlign: 'top' }}>
                        {row.label}
                        {row.note && (
                          <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>{row.note}</div>
                        )}
                      </td>
                      <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{row.before}</td>
                      <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{row.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section data-testid="transfer-cost-preview-evidence">
            <SectionTitle>Evidência utilizada</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <KeyValue label="Força documental" value={preview.strengthLabel} />
              <KeyValue label="Status interno do registro" value={preview.internalStatusLabel} />
              <KeyValue label="Documento" value={preview.documentaryStatusLabel} />
              <KeyValue label="Cobertura" value={preview.evidence.coverageLabel} />
              <KeyValue label="Custo total declarado" value={preview.evidence.declaredTotalCost} />
              <KeyValue label="Custo unitário declarado" value={preview.evidence.declaredUnitCost} />
              <KeyValue label="Data de aquisição declarada" value={preview.evidence.acquisitionDates} />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
              {preview.evidence.sourceLabel}
            </p>
            {preview.evidence.lots.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {preview.evidence.lots.map((lot, index) => (
                  <li key={`${lot.acquisitionDate}-${index}`} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                    Lote {index + 1}: {lot.quantity} cotas · {lot.unitCost}/cota · total {lot.totalCost} · aquisição {lot.acquisitionDate} · status {lot.status}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <SectionTitle>Custo projetado e consumo</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <KeyValue label="Custo histórico declarado" value={preview.cost.declaredHistoricalCost} />
              <KeyValue label="Quantidade transferida" value={preview.cost.transferredQuantity} />
              <KeyValue label="Quantidade atual" value={preview.cost.currentQuantity} />
              <KeyValue label="Custo remanescente projetado" value={preview.cost.remainingCost} />
              <KeyValue label="Custo médio projetado" value={preview.cost.averageCost} />
              <KeyValue label="Custo consumido por vendas" value={preview.cost.consumedCost} />
              <KeyValue label="Custo carregado na transferência" value={preview.cost.costAtTransfer} />
              <KeyValue label="Variação do custo" value={preview.cost.differenceLabel} />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>{preview.cost.modelLabel}</p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>{preview.cost.attributionLabel}</p>
            <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.textSecondary }}>
              {preview.cost.quantityInvariantLabel} {preview.cost.marketValueInvariantLabel}
            </p>
          </section>

          {preview.realized.hasPriorSales && (
            <section>
              <SectionTitle>Vendas posteriores afetadas</SectionTitle>
              <p style={{ margin: '0 0 8px', fontSize: '0.8125rem', color: colors.warning }}>
                {preview.realized.warning}
              </p>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: colors.textMuted }}>
                      <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Venda</th>
                      <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Custo antes</th>
                      <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Custo projetado</th>
                      <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Ganho projetado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.realized.rows.map((sale) => (
                      <tr key={sale.transactionId}>
                        <td style={{ padding: '6px 8px', color: colors.textSecondary }}>
                          {sale.tradeDate} · {sale.quantity} cotas · {sale.unitPrice}
                        </td>
                        <td style={{ padding: '6px 8px', color: colors.textPrimary }}>
                          {sale.beforeStatus} · {sale.beforeCost}
                        </td>
                        <td style={{ padding: '6px 8px', color: colors.textPrimary }}>
                          {sale.afterStatus} · {sale.afterCost}
                        </td>
                        <td style={{ padding: '6px 8px', color: colors.textPrimary }}>
                          {sale.afterGain} · {sale.afterPercent}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section data-testid="transfer-cost-preview-confidence">
            <SectionTitle>Impacto na confiança</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <KeyValue label="TWR" value={`${preview.confidence.beforeTwr} → ${preview.confidence.projectedTwr}`} />
              <KeyValue label="Posição inicial" value={`${preview.confidence.beforeOpening} → ${preview.confidence.projectedOpening}`} />
              <KeyValue label="Série histórica" value={`${preview.confidence.beforeSeries} → ${preview.confidence.projectedSeries}`} />
              <KeyValue label="Custo do ativo" value={`${preview.confidence.beforeCostAsset} → ${preview.confidence.projectedCostAsset}`} />
              <KeyValue label="Custo da carteira" value={`${preview.confidence.beforeCostPortfolio} → ${preview.confidence.projectedCostPortfolio}`} />
              <KeyValue label="Gaps resolvidos na prévia" value={String(preview.confidence.resolvedCount)} />
              <KeyValue label="Outros gaps preservados" value={String(preview.confidence.remainingCount)} />
              <KeyValue label="Status da pendência" value={preview.confidence.gapStatusLabel} />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
              {preview.confidence.falseCompleteNote}
            </p>
            {preview.confidence.remainingGapLabels.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {preview.confidence.remainingGapLabels.map((gap) => (
                  <li key={gap.label} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                    {gap.label} · {gap.detail}
                  </li>
                ))}
              </ul>
            )}
            <div style={{ overflowX: 'auto', marginTop: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: colors.textMuted }}>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Período</th>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Gap da transferência removido</th>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Outros gaps</th>
                    <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Confiança geral</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.confidence.presetRows.map((preset) => (
                    <tr key={preset.preset}>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{preset.preset}</td>
                      <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{preset.transferGapRemoved}</td>
                      <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{preset.remainingCount}</td>
                      <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{preset.projectedOverall}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {preview.policy && (
            <section data-testid="transfer-cost-policy">
              <details>
                <summary
                  style={{
                    cursor: 'pointer',
                    minHeight: '44px',
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: '0.9375rem',
                    fontWeight: 600,
                    color: colors.textPrimary,
                  }}
                >
                  {preview.policy.title}
                </summary>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    marginTop: '10px',
                  }}
                >
                  <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.55 }}>
                    {preview.policy.policyText}
                  </p>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <Badge variant="neutral">{preview.policy.selectedPolicyLabel}</Badge>
                    <Badge variant={preview.policy.eligibilityLabel.startsWith('Elegível sob') ? 'positive' : 'warning'}>
                      {preview.policy.eligibilityLabel}
                    </Badge>
                    <Badge variant="warning">{preview.policy.futureDocumentaryLabel}</Badge>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
                    {preview.policy.eligibilityDetail}
                  </p>
                  {preview.policy.blockerLabels.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {preview.policy.blockerLabels.map((label, index) => (
                        <li key={`${label}-${index}`} style={{ fontSize: '0.8125rem', color: colors.warning }}>
                          {label}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div style={{ overflowX: 'auto' }}>
                    <table
                      data-testid="transfer-cost-policy-dimensions"
                      style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}
                    >
                      <thead>
                        <tr style={{ textAlign: 'left', color: colors.textMuted }}>
                          <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Dimensão</th>
                          <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>Agora</th>
                          <th style={{ padding: '6px 8px', borderBottom: `1px solid ${colors.border}` }}>
                            Se aplicado operacionalmente
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.policy.dimensions.map((dimension) => (
                          <tr key={dimension.label}>
                            <td style={{ padding: '6px 8px', color: colors.textSecondary, verticalAlign: 'top' }}>
                              {dimension.label}
                              <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>{dimension.note}</div>
                            </td>
                            <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{dimension.before}</td>
                            <td style={{ padding: '6px 8px', color: colors.textPrimary }}>{dimension.afterOperational}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <KeyValue label="Pendência hoje" value={preview.policy.gapCurrentLabel} />
                    <KeyValue
                      label="Após aplicação operacional futura"
                      value={`${preview.policy.gapOperationalLabel} + ${preview.policy.gapDocumentaryLabel}`}
                    />
                    <KeyValue label="Somente com documento primário" value={preview.policy.gapDocumentedLabel} />
                  </div>

                  <p style={{ margin: 0, fontSize: '0.75rem', color: colors.textMuted }}>
                    {preview.policy.documentaryPromotionNote} {preview.policy.primaryDocumentMissingDisclosure}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: colors.textMuted }}>
                    {preview.policy.priorInstitutionLabel}
                  </p>

                  <div>
                    <h5 style={{ margin: '0 0 6px', fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
                      Ciência obrigatória (quando a gravação for habilitada)
                    </h5>
                    <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {preview.policy.acknowledgements.map((text) => (
                        <li key={text} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                          {text}
                        </li>
                      ))}
                    </ul>
                    <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
                      {preview.policy.confirmationDesignLabel}
                    </p>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.warning }}>
                    {preview.policy.fiscalReviewLabel}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
                    <strong style={{ color: colors.textPrimary }}>{preview.policy.humanGateLabel}</strong>
                  </p>
                  <p style={{ margin: 0, fontSize: '0.6875rem', color: colors.textMuted }}>
                    Referência de auditoria: {preview.policy.auditReference}
                  </p>
                </div>
              </details>
            </section>
          )}

          {!preview.reconstruction && (
            <section
              data-testid="transfer-cost-confirmation"
              data-gate-preview-ready={gate.previewReady ? 'yes' : 'no'}
              data-gate-persistence-eligible={gate.persistenceEligible ? 'yes' : 'no'}
              data-gate-ledger-fingerprint={gate.ledgerFingerprintPresent ? 'present' : 'missing'}
              data-gate-evidence-fingerprint={gate.evidenceFingerprintPresent ? 'present' : 'missing'}
              data-gate-acknowledgement={gate.acknowledgementChecked ? 'checked' : 'unchecked'}
              data-gate-can-confirm={gate.canConfirm ? 'yes' : 'no'}
            >
              <SectionTitle>Confirmação do titular</SectionTitle>
              <label
                style={{
                  display: 'flex',
                  gap: '10px',
                  alignItems: 'flex-start',
                  padding: '10px 12px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.border}`,
                  backgroundColor: colors.surfaceElevated,
                  cursor: preview.confirmation.enabled ? 'pointer' : 'not-allowed',
                  opacity: preview.confirmation.enabled ? 1 : 0.7,
                }}
              >
                <input
                  type="checkbox"
                  data-testid="transfer-cost-acknowledgement"
                  checked={flow.acknowledged}
                  disabled={!preview.confirmation.enabled || isConfirming || flow.submitInFlight}
                  onChange={(event) =>
                    dispatchFlow({
                      type: 'ACKNOWLEDGEMENT_CHANGED',
                      checked: event.target.checked,
                    })
                  }
                  style={{ marginTop: '2px', width: '18px', height: '18px' }}
                />
                <span style={{ fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}>
                  {preview.confirmation.acknowledgementText}
                </span>
              </label>

              <button
                type="button"
                data-testid="transfer-cost-confirm"
                disabled={!gate.canConfirm}
                aria-describedby={!gate.canConfirm ? 'transfer-cost-confirm-gate-reason' : undefined}
                onClick={openSecondStep}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '44px',
                  marginTop: '12px',
                  padding: '0 18px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${gate.canConfirm ? colors.accent : colors.border}`,
                  backgroundColor: gate.canConfirm ? colors.accent : colors.surfaceElevated,
                  color: gate.canConfirm ? colors.background : colors.textMuted,
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: gate.canConfirm ? 'pointer' : 'not-allowed',
                  opacity: gate.canConfirm ? 1 : 0.7,
                }}
              >
                {isConfirming || flow.submitInFlight
                  ? 'Confirmando…'
                  : preview.confirmation.confirmButtonLabel}
              </button>

              {!gate.canConfirm && gate.unmetReasons.length > 0 && (
                <p
                  id="transfer-cost-confirm-gate-reason"
                  data-testid="transfer-cost-confirm-gate-reason"
                  style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.textMuted }}
                >
                  {gate.unmetReasons[0]}
                </p>
              )}

              <p style={{ margin: '8px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
                Esta confirmação registra custo declarado pelo titular. O documento primário continua
                ausente.
              </p>

              {confirmError && (
                <p
                  role="alert"
                  data-testid="transfer-cost-confirm-error"
                  style={{ margin: '8px 0 0', fontSize: '0.8125rem', color: colors.negative }}
                >
                  {confirmError}
                </p>
              )}

              <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: colors.warning }}>
                Um único evento append-only será criado para este ativo. JHSF3 e SAPR4 não são
                alterados por esta ação.
              </p>

              {flow.modalOpen && flow.modalSnapshot && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="transfer-cost-confirm-modal-title"
                  data-testid="transfer-cost-confirm-modal"
                  style={{
                    marginTop: '12px',
                    padding: '14px',
                    borderRadius: `${borderRadius.md}px`,
                    border: `1px solid ${colors.warning}55`,
                    backgroundColor: `${colors.warning}10`,
                  }}
                >
                  <h5
                    id="transfer-cost-confirm-modal-title"
                    style={{ margin: '0 0 6px', fontSize: '0.9375rem', color: colors.textPrimary }}
                  >
                    {preview.confirmation.secondStepTitle}
                  </h5>
                  <p style={{ margin: '0 0 10px', fontSize: '0.8125rem', color: colors.textSecondary }}>
                    {preview.confirmation.secondStepBody}
                  </p>
                  <ul style={{ margin: '0 0 10px', paddingLeft: '18px', fontSize: '0.8125rem', color: colors.textSecondary }}>
                    <li>Ativo: {flow.modalSnapshot.ticker}</li>
                    <li>Custo declarado: {flow.modalSnapshot.declaredCost}</li>
                    <li>Data de aquisição: {flow.modalSnapshot.acquisitionDate}</li>
                    <li>Força da evidência: {flow.modalSnapshot.evidenceStrengthLabel}</li>
                    <li>Documento primário: ausente</li>
                    <li>Política: {flow.modalSnapshot.policyVersion}</li>
                    <li>Revisão fiscal necessária; nenhum imposto é recalculado.</li>
                    <li>
                      Ação irreversível por edição: o registro é append-only; correções exigem um novo
                      evento compensatório.
                    </li>
                  </ul>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid="transfer-cost-confirm-final"
                      onClick={submitConfirmation}
                      disabled={!gate.canConfirm}
                      style={{
                        minHeight: '44px',
                        padding: '0 16px',
                        borderRadius: `${borderRadius.md}px`,
                        border: `1px solid ${colors.accent}`,
                        backgroundColor: colors.accent,
                        color: colors.background,
                        fontSize: '0.875rem',
                        fontWeight: 700,
                        cursor: gate.canConfirm ? 'pointer' : 'not-allowed',
                        opacity: gate.canConfirm ? 1 : 0.7,
                      }}
                    >
                      Confirmar custo declarado
                    </button>
                    <button
                      type="button"
                      data-testid="transfer-cost-confirm-cancel"
                      onClick={cancelSecondStep}
                      disabled={flow.submitInFlight}
                      style={{
                        minHeight: '44px',
                        padding: '0 16px',
                        borderRadius: `${borderRadius.md}px`,
                        border: `1px solid ${colors.border}`,
                        backgroundColor: colors.surfaceElevated,
                        color: colors.textSecondary,
                        fontSize: '0.875rem',
                        cursor: flow.submitInFlight ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <section data-testid="transfer-cost-preview-tax">
            <SectionTitle>Impacto potencial fiscal</SectionTitle>
            <Badge variant="warning">{preview.tax.badge}</Badge>
            <p style={{ margin: '8px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
              {preview.tax.detail}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
              {preview.tax.noReassessmentLabel}
            </p>
          </section>

          <section>
            <SectionTitle>Performance</SectionTitle>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
              {preview.performance.twrLine}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
              {preview.performance.rationale}
            </p>
          </section>

          <section>
            <SectionTitle>Avisos</SectionTitle>
            <WarningList items={preview.warnings} />
            <p style={{ margin: '8px 0 0', fontSize: '0.6875rem', color: colors.textMuted }}>
              Referência da prévia: {preview.fingerprintShort} · gerada em {preview.generatedAtDisplay} · não persistida
            </p>
          </section>
        </div>
      )}
    </div>
  </Card>
  );
};
