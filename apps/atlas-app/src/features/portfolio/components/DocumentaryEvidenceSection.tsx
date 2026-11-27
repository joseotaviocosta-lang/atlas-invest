import React, { useRef, useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { Badge, Card } from '../../../components/ui';
import {
  DocumentaryEvidenceArtifactDto,
  DocumentaryEvidenceReadModel,
} from '../api';
import {
  useDocumentaryEvidence,
  useReviewDocumentaryEvidence,
  useUploadDocumentaryEvidence,
} from '../hooks';
import { toTransferCostConfirmationErrorMessage } from '../transfer-cost-confirmation-error';

/**
 * APP-23D-R3B-R3A-R3 — documentary evidence upgrade surface.
 *
 * Purely documentary: it never writes cost, quantity or the reconstruction.
 * Upload creates a pending artifact; only an explicit human review can accept
 * it, and acceptance never rewrites the financial event.
 */

export interface DocumentaryEvidenceSectionProps {
  portfolioId: string;
  gapId: string;
}

const DOCUMENT_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'BROKER_STATEMENT', label: 'Nota de corretagem' },
  { value: 'TRADE_CONFIRMATION', label: 'Confirmação de negócio' },
  { value: 'CUSTODY_TRANSFER_CONFIRMATION', label: 'Confirmação de transferência de custódia' },
  { value: 'POSITION_STATEMENT', label: 'Extrato de posição' },
  { value: 'COST_BASIS_STATEMENT', label: 'Demonstrativo de custo de aquisição' },
  { value: 'OTHER_PRIMARY_DOCUMENT', label: 'Outro documento primário' },
  { value: 'OTHER_SUPPORTING_DOCUMENT', label: 'Outro documento de apoio' },
];

const STATE_LABELS: Record<string, string> = {
  NO_PRIMARY_DOCUMENT: 'Documento primário pendente',
  PRIMARY_DOCUMENT_UPLOADED: 'Documento em revisão',
  PRIMARY_DOCUMENT_UNDER_REVIEW: 'Documento em revisão',
  PRIMARY_DOCUMENT_ACCEPTED: 'Documento primário aceito',
  PRIMARY_DOCUMENT_REJECTED: 'Documento rejeitado',
  SUPPORTING_DOCUMENT_ONLY: 'Documento de apoio aceito',
  DOCUMENT_CONFLICT_REQUIRES_REVIEW: 'Conflito documental — revisão necessária',
};

const REVIEW_LABELS: Record<string, string> = {
  ACCEPTED_AS_PRIMARY: 'Aceito como primário',
  ACCEPTED_AS_SUPPORTING: 'Aceito como apoio',
  REJECTED: 'Rejeitado',
  SUPERSEDED: 'Substituído',
  CONFLICT_REQUIRES_REVIEW: 'Conflito',
};

const COVERAGE_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'quantity', label: 'Quantidade' },
  { key: 'acquisition_date', label: 'Data de aquisição' },
  { key: 'total_cost', label: 'Custo total' },
  { key: 'unit_cost', label: 'Custo unitário' },
  { key: 'institution', label: 'Instituição' },
  { key: 'custody_transfer', label: 'Transferência de custódia' },
];

function stateVariant(state: string): 'positive' | 'warning' | 'negative' | 'neutral' {
  if (state === 'PRIMARY_DOCUMENT_ACCEPTED') return 'positive';
  if (state === 'DOCUMENT_CONFLICT_REQUIRES_REVIEW') return 'negative';
  if (state === 'NO_PRIMARY_DOCUMENT' || state === 'PRIMARY_DOCUMENT_REJECTED') return 'warning';
  return 'neutral';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler o arquivo'));
    reader.readAsDataURL(file);
  });
}

const ArtifactRow: React.FC<{
  artifact: DocumentaryEvidenceArtifactDto;
  onReview: (artifact: DocumentaryEvidenceArtifactDto) => void;
  canReview: boolean;
}> = ({ artifact, onReview, canReview }) => (
  <li
    data-testid="documentary-artifact"
    style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '10px', marginTop: '10px' }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
          {artifact.originalFilename}
        </div>
        <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          {artifact.documentType} · {artifact.mimeType} · {artifact.fileSize} B · hash {artifact.contentHashShort}…
        </div>
        <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          {artifact.documentDate ? `Data do documento: ${artifact.documentDate} · ` : ''}
          {artifact.institution ? `${artifact.institution} · ` : ''}
          enviado em {artifact.uploadedAt.slice(0, 10)}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {!artifact.fileAvailable && <Badge variant="negative">Arquivo indisponível</Badge>}
        {canReview && artifact.reviews.length === 0 && (
          <button
            type="button"
            onClick={() => onReview(artifact)}
            style={{
              minHeight: '36px',
              padding: '0 12px',
              borderRadius: `${borderRadius.md}px`,
              border: `1px solid ${colors.accent}`,
              color: colors.accent,
              backgroundColor: colors.accentSubtle,
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Revisar documento
          </button>
        )}
      </div>
    </div>
    {artifact.reviews.length > 0 && (
      <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {artifact.reviews.map((review) => (
          <li key={review.eventId} style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
            {REVIEW_LABELS[review.newStatus] ?? review.newStatus} · {review.reason}
          </li>
        ))}
      </ul>
    )}
  </li>
);

export const DocumentaryEvidenceSection: React.FC<DocumentaryEvidenceSectionProps> = ({
  portfolioId,
  gapId,
}) => {
  const { data, isLoading, isError, refetch } = useDocumentaryEvidence(portfolioId, gapId);
  const upload = useUploadDocumentaryEvidence(portfolioId, gapId);
  const review = useReviewDocumentaryEvidence(portfolioId, gapId);

  const [documentType, setDocumentType] = useState('BROKER_STATEMENT');
  const [documentDate, setDocumentDate] = useState('');
  const [institution, setInstitution] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingArtifact, setPendingArtifact] = useState<DocumentaryEvidenceArtifactDto | null>(null);
  const [action, setAction] = useState<'ACCEPT_AS_PRIMARY' | 'ACCEPT_AS_SUPPORTING' | 'REJECT'>('ACCEPT_AS_PRIMARY');
  const [reason, setReason] = useState('');
  const [coverage, setCoverage] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const model: DocumentaryEvidenceReadModel | null = data?.data ?? null;
  const state = model?.state ?? 'NO_PRIMARY_DOCUMENT';
  const canUpload = Boolean(model?.reconstructionEventId);

  const handleUpload = async (): Promise<void> => {
    setError(null);
    const file = fileInput.current?.files?.[0];
    if (!file || !model?.reconstructionEventId) {
      setError('Selecione um arquivo para anexar.');
      return;
    }
    try {
      const contentBase64 = await readFileAsBase64(file);
      await upload.mutateAsync({
        reconstructionEventId: model.reconstructionEventId,
        documentType,
        originalFilename: file.name,
        mimeType: file.type || 'application/pdf',
        contentBase64,
        documentDate: documentDate || null,
        institution: institution || null,
      });
      if (fileInput.current) fileInput.current.value = '';
      setDocumentDate('');
      setInstitution('');
    } catch (uploadError) {
      setError(toTransferCostConfirmationErrorMessage(uploadError));
    }
  };

  const openReview = (artifact: DocumentaryEvidenceArtifactDto): void => {
    setPendingArtifact(artifact);
    setAction('ACCEPT_AS_PRIMARY');
    setReason('');
    setCoverage({});
    setConfirmed(false);
    setError(null);
  };

  const submitReview = async (): Promise<void> => {
    if (!pendingArtifact) return;
    setError(null);
    try {
      await review.mutateAsync({
        artifactId: pendingArtifact.id,
        body: { action, reason, fieldCoverage: coverage },
      });
      setPendingArtifact(null);
    } catch (reviewError) {
      setError(toTransferCostConfirmationErrorMessage(reviewError));
    }
  };

  return (
    <Card>
      <div
        data-testid="documentary-evidence-section"
        data-documentary-state={state}
        style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
              Evidência documental
            </h4>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: colors.textSecondary }}>
              Anexar um documento não altera custo, quantidade ou resultado. A aceitação exige revisão humana.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <Badge variant="warning" data-testid="documentary-origin-badge">
              Custo aplicado originalmente por declaração do titular
            </Badge>
            <Badge variant={stateVariant(state)} data-testid="documentary-state-badge">
              {STATE_LABELS[state] ?? state}
            </Badge>
          </div>
        </div>

        {isLoading ? (
          <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textMuted }}>Carregando evidências…</p>
        ) : isError ? (
          <button
            type="button"
            onClick={() => void refetch()}
            style={{ alignSelf: 'flex-start', minHeight: '36px', cursor: 'pointer' }}
          >
            Não foi possível carregar. Tentar novamente.
          </button>
        ) : (
          <>
            {!canUpload && (
              <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textMuted }}>
                Disponível após a confirmação do custo declarado desta transferência.
              </p>
            )}

            {canUpload && (
              <div data-testid="documentary-upload" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  value={documentType}
                  onChange={(event) => setDocumentType(event.target.value)}
                  aria-label="Tipo de documento"
                  style={{ minHeight: '36px' }}
                >
                  {DOCUMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  aria-label="Arquivo do documento"
                />
                <input
                  type="date"
                  value={documentDate}
                  onChange={(event) => setDocumentDate(event.target.value)}
                  aria-label="Data do documento"
                  style={{ minHeight: '36px' }}
                />
                <input
                  type="text"
                  value={institution}
                  onChange={(event) => setInstitution(event.target.value)}
                  placeholder="Instituição"
                  aria-label="Instituição"
                  style={{ minHeight: '36px' }}
                />
                <button
                  type="button"
                  data-testid="documentary-upload-submit"
                  onClick={() => void handleUpload()}
                  disabled={upload.isPending}
                  style={{
                    minHeight: '40px',
                    padding: '0 14px',
                    borderRadius: `${borderRadius.md}px`,
                    border: `1px solid ${colors.accent}`,
                    backgroundColor: colors.accentSubtle,
                    color: colors.accent,
                    fontWeight: 600,
                    cursor: upload.isPending ? 'not-allowed' : 'pointer',
                  }}
                >
                  {upload.isPending ? 'Enviando…' : 'Anexar documento'}
                </button>
              </div>
            )}

            {model && model.artifacts.length > 0 ? (
              <ul data-testid="documentary-artifacts" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                {model.artifacts.map((artifact) => (
                  <ArtifactRow
                    key={artifact.id}
                    artifact={artifact}
                    onReview={openReview}
                    canReview={!model.hasConflict}
                  />
                ))}
              </ul>
            ) : (
              <p data-testid="documentary-empty" style={{ margin: 0, fontSize: '0.8125rem', color: colors.textMuted }}>
                Nenhum documento anexado.
              </p>
            )}

            {model && (
              <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>
                Cobertura atual:{' '}
                {COVERAGE_FIELDS.filter((field) => model.coverage[field.key] === 'MATCH')
                  .map((field) => field.label)
                  .join(', ') || '—'}
              </div>
            )}

            {pendingArtifact && (
              <div
                role="dialog"
                aria-modal="true"
                data-testid="documentary-review-dialog"
                style={{
                  marginTop: '8px',
                  padding: '12px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.warning}55`,
                  backgroundColor: `${colors.warning}10`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <strong style={{ fontSize: '0.8125rem', color: colors.textPrimary }}>
                  Revisão de {pendingArtifact.originalFilename}
                </strong>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {(['ACCEPT_AS_PRIMARY', 'ACCEPT_AS_SUPPORTING', 'REJECT'] as const).map((value) => (
                    <label key={value} style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                      <input
                        type="radio"
                        name="documentary-review-action"
                        checked={action === value}
                        onChange={() => {
                          setAction(value);
                          setConfirmed(false);
                        }}
                      />{' '}
                      {value === 'ACCEPT_AS_PRIMARY'
                        ? 'Aceitar como primário'
                        : value === 'ACCEPT_AS_SUPPORTING'
                          ? 'Aceitar como apoio'
                          : 'Rejeitar'}
                    </label>
                  ))}
                </div>

                {action !== 'REJECT' && (
                  <div data-testid="documentary-coverage">
                    {COVERAGE_FIELDS.map((field) => (
                      <label key={field.key} style={{ display: 'block', fontSize: '0.75rem', color: colors.textSecondary }}>
                        {field.label}:{' '}
                        <select
                          value={coverage[field.key] ?? 'NOT_REVIEWED'}
                          onChange={(event) =>
                            setCoverage((current) => ({ ...current, [field.key]: event.target.value }))
                          }
                          aria-label={`Cobertura ${field.label}`}
                        >
                          <option value="NOT_REVIEWED">Não revisado</option>
                          <option value="MATCH">Confere</option>
                          <option value="MISMATCH">Diverge</option>
                          <option value="NOT_PRESENT">Não consta</option>
                        </select>
                      </label>
                    ))}
                  </div>
                )}

                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Motivo da revisão (mínimo 10 caracteres)"
                  aria-label="Motivo da revisão"
                  rows={2}
                  style={{ fontSize: '0.75rem' }}
                />

                <label style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />{' '}
                  Confirmo que revisei o documento e que esta decisão é minha.
                </label>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    data-testid="documentary-review-submit"
                    onClick={() => void submitReview()}
                    disabled={!confirmed || reason.trim().length < 10 || review.isPending}
                    style={{
                      minHeight: '40px',
                      padding: '0 14px',
                      borderRadius: `${borderRadius.md}px`,
                      border: `1px solid ${colors.accent}`,
                      backgroundColor: colors.accentSubtle,
                      color: colors.accent,
                      fontWeight: 600,
                      cursor: confirmed ? 'pointer' : 'not-allowed',
                    }}
                  >
                    Registrar revisão
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingArtifact(null)}
                    style={{ minHeight: '40px', padding: '0 14px', cursor: 'pointer' }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <p role="alert" style={{ margin: 0, fontSize: '0.8125rem', color: colors.negative }}>
            {error}
          </p>
        )}
      </div>
    </Card>
  );
};
