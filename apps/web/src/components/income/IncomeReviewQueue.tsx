'use client';

/**
 * APP-26D-R2 — Assisted income review queue integrated into /proventos.
 * Shows provider coverage honestly (partial ≠ zero), temporal/financial
 * breakdown from the server, blocked reasons, and explicit per-candidate
 * approve → apply (no bulk, no auto-approval). On Owner runtime the API
 * reports writeEnabled=false and actions stay disabled with a clear notice.
 * Zero client financial math: only @atlas/ui formatters over server strings.
 */
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { borderRadius, colors, formatCurrency, spacing } from '@atlas/ui';
import {
  applyCandidate,
  approveCandidate,
  fetchAssistedCandidates,
  rejectCandidate,
  type AssistedCandidateDto,
} from '@/api/income-candidates';

const TEMPORAL_LABELS: Record<string, string> = {
  FUTURE_RECORD_DATE: 'Data COM futura (anunciado)',
  ENTITLED_PAYMENT_DATE_UNKNOWN: 'Direito adquirido · pagamento sem data',
  ENTITLED_FUTURE_PAYMENT: 'Direito adquirido · pagamento futuro',
  PAST_DUE_UNCONFIRMED_PAYMENT: 'Pagamento previsto vencido sem comprovação',
  HISTORICAL_PAYMENT_CONFIRMED: 'Pagamento histórico comprovado',
  INSUFFICIENT_TEMPORAL_EVIDENCE: 'Evidência temporal insuficiente',
};

function money(v: string | null, currency = 'BRL'): string {
  if (v === null) return '—';
  return formatCurrency(v, currency);
}

export function IncomeReviewQueue({ portfolioId }: { portfolioId: string }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['income-candidates', portfolioId],
    queryFn: () => fetchAssistedCandidates(portfolioId),
    enabled: Boolean(portfolioId),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['income-candidates', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['income'] });
  };

  const approveMut = useMutation({
    mutationFn: (c: AssistedCandidateDto) =>
      approveCandidate(portfolioId, c.candidateId, c.previewFingerprint, `ui-approve-${c.candidateId}`),
    onSuccess: (_d, c) => {
      setActionError(null);
      void applyCandidate(portfolioId, c.candidateId, _d.decisionId, `ui-apply-${c.candidateId}`)
        .then(() => invalidate())
        .catch((e) => setActionError(e instanceof Error ? e.message : 'Falha ao aplicar candidato.'));
    },
    onError: (e) => setActionError(e instanceof Error ? e.message : 'Falha ao aprovar candidato.'),
    onSettled: () => setBusyId(null),
  });

  const rejectMut = useMutation({
    mutationFn: (c: AssistedCandidateDto) =>
      rejectCandidate(portfolioId, c.candidateId, `ui-reject-${c.candidateId}`),
    onSuccess: () => invalidate(),
    onError: (e) => setActionError(e instanceof Error ? e.message : 'Falha ao rejeitar candidato.'),
    onSettled: () => setBusyId(null),
  });

  if (query.isLoading) {
    return <div data-testid="income-review-loading">Carregando revisão de proventos…</div>;
  }
  if (query.isError || !query.data) {
    return (
      <section aria-label="Revisão de proventos" data-testid="income-review-error">
        <h2>Revisão de proventos</h2>
        <p>Não foi possível carregar a fila de revisão.</p>
        <button type="button" onClick={() => query.refetch()}>
          Tentar novamente
        </button>
      </section>
    );
  }

  const data = query.data;
  const failedCount = data.coverage.failedTickers.length;

  return (
    <section aria-label="Revisão de proventos" data-testid="income-review-queue" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <h2>Revisão de proventos</h2>

      <div
        role="status"
        data-testid="provider-coverage-banner"
        style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md }}
      >
        <strong>Cobertura parcial do provedor</strong>
        <p>
          {data.coverage.succeededTickers.length} de {data.coverage.requestedCount} ativos consultados com sucesso.
          {failedCount > 0
            ? ` ${failedCount} ativos sem atualização confirmada nesta consulta (cobertura indisponível — não é ausência de proventos).`
            : ''}
        </p>
      </div>

      {!data.writeEnabled && (
        <div role="note" data-testid="owner-write-disabled-note" style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md }}>
          Modo de revisão. Incorporação de proventos ainda não habilitada.
        </div>
      )}

      <div data-testid="financial-impact-breakdown" style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
        <p>A receber (direito adquirido): <strong>{money(data.breakdown.entitledReceivableNet, data.breakdown.currency)}</strong></p>
        <p>Anunciados com Data COM futura (estimativa, sem direito adquirido): <strong>{money(data.breakdown.futureRecordAnnouncedNet, data.breakdown.currency)}</strong></p>
        <p>Históricos com pagamento não comprovado: <strong>{money(data.breakdown.pastDueUnconfirmedNet, data.breakdown.currency)}</strong></p>
        <p>Recebimentos comprovados: <strong>{money(data.breakdown.confirmedReceivedNet, data.breakdown.currency)}</strong></p>
        <p>
          Candidatos aprovaveis: {data.breakdown.counts.approvableNew} novos · {data.breakdown.counts.approvableRevision} revisões ·
          bloqueados: {data.breakdown.counts.blocked} · Data COM futura: {data.breakdown.counts.futureRecordDate} ·
          pagamento vencido sem comprovação: {data.breakdown.counts.pastDueUnconfirmed}
        </p>
      </div>

      {actionError && (
        <div role="alert" data-testid="income-review-action-error">
          {actionError}
        </div>
      )}

      {data.candidates.length === 0 ? (
        <p data-testid="income-review-empty">Nenhum candidato identificado pelo provedor.</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
          {data.candidates.map((c) => (
            <li key={c.candidateId} data-testid={`candidate-${c.ticker}-${c.temporalClassification}`} style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md }}>
              <button type="button" onClick={() => setSelectedId(selectedId === c.candidateId ? null : c.candidateId)} aria-expanded={selectedId === c.candidateId}>
                {c.ticker} · {c.candidateType} · {TEMPORAL_LABELS[c.temporalClassification] ?? c.temporalClassification} · {money(c.netAmount, c.currency)}
              </button>
              <p>
                {c.approvable ? 'Aprovável após confirmação explícita' : `Bloqueado: ${c.blockingReasons.join(' ')}`}
                {c.applicationStatus ? ' · já aplicado' : ''}
              </p>
              {selectedId === c.candidateId && (
                <div data-testid="candidate-detail">
                  <p>Tipo: {c.incomeType} · Fonte: {c.sourceProvider} (autoridade {c.sourceAuthorityTier})</p>
                  <p>Declaração: {c.declaredDate ?? '—'} · Data COM: {c.recordDate ?? '—'} · Pagamento: {c.paymentDate ?? '—'}</p>
                  <p>Quantidade elegível (histórica): {c.eligibleQuantity ?? '—'} · Valor por unidade: {c.rawRate ?? '—'}</p>
                  <p>Bruto: {money(c.grossAmount, c.currency)} · Líquido proposto: {money(c.netAmount, c.currency)}</p>
                  <p>Estado proposto: {c.proposedCanonicalStatus ?? '—'} · Identidade: {c.economicIdentityKey ?? '—'}</p>
                  <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid="candidate-approve"
                      disabled={!data.writeEnabled || !c.approvable || busyId === c.candidateId}
                      onClick={() => {
                        if (!window.confirm(`Aprovar e incorporar ${c.ticker} (${money(c.netAmount, c.currency)})? Esta ação é individual e auditável.`)) return;
                        setBusyId(c.candidateId);
                        approveMut.mutate(c);
                      }}
                    >
                      Aprovar e incorporar
                    </button>
                    <button
                      type="button"
                      data-testid="candidate-reject"
                      disabled={!data.writeEnabled || busyId === c.candidateId}
                      onClick={() => {
                        setBusyId(c.candidateId);
                        rejectMut.mutate(c);
                      }}
                    >
                      Rejeitar
                    </button>
                  </div>
                  {!data.writeEnabled && <p>Modo de revisão. Incorporação de proventos ainda não habilitada.</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
