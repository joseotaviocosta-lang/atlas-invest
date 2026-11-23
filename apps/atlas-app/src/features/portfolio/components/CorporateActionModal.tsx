import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/api';
import { ApiError } from '@atlas/api-client';
import { Modal, Input, Select, Button, Badge } from '../../../components/ui';
import {
  colors,
  spacing,
  borderRadius,
  OPERATION_CURRENCY_OPTIONS,
  CORPORATE_ACTION_TYPE_OPTIONS,
  CORPORATE_ACTION_TYPE_LABELS,
  CORPORATE_ACTION_TAX_MESSAGE,
  validateCorporateActionDraft,
  describeCorporateActionLeg,
  type ManualCorporateActionType,
  type CorporateActionAccount,
  type CorporateActionAsset,
  type PreviewCorporateActionData,
} from '@atlas/ui';
import { usePortfolioAccounts } from '../../fiscal/hooks';
import { useOptionalPortfolio } from '../../../providers/PortfolioProvider';
import type { PositionValuationDto } from '../types';

export interface CorporateActionModalProps {
  portfolioId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  initialPosition?: PositionValuationDto | null;
  accounts?: CorporateActionAccount[];
  assets?: CorporateActionAsset[];
}

export const CorporateActionModal: React.FC<CorporateActionModalProps> = ({
  portfolioId,
  isOpen,
  onClose,
  initialPosition,
  accounts,
}) => {
  const queryClient = useQueryClient();
  const portfolioCtx = useOptionalPortfolio();
  const effectivePortfolioId = portfolioId || portfolioCtx?.selectedPortfolioId || '';

  const { data: fetchedAccounts = [] } = usePortfolioAccounts(effectivePortfolioId);
  const accountsList: CorporateActionAccount[] = accounts || fetchedAccounts;

  // Derive initial values from position context
  const assetId = initialPosition?.assetId || '';
  const ticker = initialPosition?.ticker || '';
  const isGoogl = ticker === 'GOOGL';
  const positionCurrency = initialPosition?.currency || (isGoogl ? 'USD' : 'BRL');

  const [accountId, setAccountId] = useState('');
  const [currency, setCurrency] = useState(positionCurrency);
  const [draftType, setDraftType] = useState<ManualCorporateActionType>('SPLIT');
  const [draftDate, setDraftDate] = useState(isGoogl ? '2022-07-18' : '');
  const [draftFactor, setDraftFactor] = useState(isGoogl ? '20' : '');
  const [draftNotes, setDraftNotes] = useState(
    isGoogl ? 'Google (Alphabet Inc.) — desdobramento de ações 20:1 com efeitos em 18/07/2022.' : '',
  );
  const [draftError, setDraftError] = useState<string | null>(null);
  const [flowError, setFlowError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<PreviewCorporateActionData | null>(null);

  // Sync state when initialPosition changes or modal opens
  useEffect(() => {
    if (!isOpen) {
      setPreviewData(null);
      setFlowError(null);
      setDraftError(null);
      return;
    }

    if (isGoogl) {
      setDraftType('SPLIT');
      setDraftDate('2022-07-18');
      setDraftFactor('20');
      setDraftNotes('Google (Alphabet Inc.) — desdobramento de ações 20:1 com efeitos em 18/07/2022.');
      setCurrency('USD');
    } else if (initialPosition) {
      setCurrency(initialPosition.currency || 'BRL');
    }
  }, [isOpen, isGoogl, initialPosition]);

  // Pre-select the matching account (e.g. Avenue for USD / foreign assets)
  useEffect(() => {
    if (accountsList.length === 0) return;

    if (accountId === '') {
      // Look for an account matching target currency
      const matchingAccount = accountsList.find(
        (a) => a.currency === currency || (currency === 'USD' && a.name.toLowerCase().includes('avenue')),
      );
      if (matchingAccount) {
        setAccountId(matchingAccount.id);
      } else if (accountsList[0]) {
        setAccountId(accountsList[0].id);
      }
    }
  }, [accountsList, accountId, currency]);

  const previewMutation = useMutation({
    mutationFn: async () => {
      const draft = {
        assetId,
        type: draftType,
        tradeDate: draftDate,
        factor: draftFactor.trim().replace(',', '.'),
        notes: draftNotes,
      };
      const validationErr = validateCorporateActionDraft(draft);
      if (validationErr) {
        setDraftError(validationErr);
        throw new Error(validationErr);
      }
      setDraftError(null);

      const res = await apiClient.post<{ data: PreviewCorporateActionData }>(
        `/api/v1/portfolios/${effectivePortfolioId}/corporate-actions/preview`,
        {
          accountId,
          currency,
          legs: [
            {
              assetId: draft.assetId,
              type: draft.type,
              tradeDate: draft.tradeDate,
              factor: draft.factor,
              notes: draft.notes,
            },
          ],
        },
      );
      return res.data;
    },
    onSuccess: (data) => {
      setPreviewData(data);
      setFlowError(null);
    },
    onError: (err: ApiError | Error) => {
      setFlowError(err.message || 'Falha ao projetar eventos. Verifique os dados.');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!previewData) throw new Error('Gere a pré-visualização antes de confirmar.');
      const res = await apiClient.post<{ data: unknown }>(
        `/api/v1/portfolios/${effectivePortfolioId}/corporate-actions/confirm`,
        {
          accountId,
          currency,
          expectedLedgerFingerprint: previewData.ledgerFingerprint,
          legs: [
            {
              assetId,
              type: draftType,
              tradeDate: draftDate,
              factor: draftFactor.trim().replace(',', '.'),
              notes: draftNotes,
            },
          ],
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio-state', effectivePortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['portfolio-positions', effectivePortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['portfolio-transactions', effectivePortfolioId] });
      setPreviewData(null);
      onClose();
    },
    onError: (err: ApiError | Error) => {
      setFlowError(err.message || 'Falha ao confirmar evento corporativo.');
    },
  });

  const handlePreview = () => {
    setFlowError(null);
    previewMutation.mutate();
  };

  const handleClose = () => {
    setPreviewData(null);
    setFlowError(null);
    setDraftError(null);
    onClose();
  };

  const isFormValid =
    assetId !== '' &&
    accountId !== '' &&
    draftDate.trim() !== '' &&
    draftFactor.trim() !== '' &&
    draftNotes.trim() !== '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Registrar Evento Corporativo (Ação Societária)"
    >
      <div
        data-testid="corporate-action-modal"
        style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}
      >
        {/* Informational Banner */}
        <div
          style={{
            padding: '10px 14px',
            backgroundColor: `${colors.info}12`,
            border: `1px solid ${colors.info}30`,
            borderRadius: `${borderRadius.md}px`,
            fontSize: '0.8125rem',
            color: colors.textSecondary,
            lineHeight: 1.5,
          }}
        >
          <strong style={{ color: colors.textPrimary }}>Ajuste Canônico de Custódia:</strong> Desdobramentos (split)
          e grupamentos ajustam a quantidade e o preço médio sem gerar alienação, ganho realizado ou tributação.
        </div>

        {flowError && (
          <div
            role="alert"
            data-testid="corporate-action-flow-error"
            style={{
              backgroundColor: colors.negativeSubtle,
              border: `1px solid ${colors.negative}`,
              color: colors.negative,
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              fontSize: '0.875rem',
            }}
          >
            {flowError}
          </div>
        )}

        {/* Account and Currency Selectors */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: `${spacing.sm}px` }}>
          <Select
            label="Conta de Custódia"
            options={accountsList.map((account) => ({
              value: account.id,
              label: `${account.name} (${account.currency || 'BRL'})`,
            }))}
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setPreviewData(null);
            }}
            disabled={previewMutation.isPending || confirmMutation.isPending}
            data-testid="corporate-action-account-select"
          />

          <Select
            label="Moeda"
            options={OPERATION_CURRENCY_OPTIONS}
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              setPreviewData(null);
            }}
            disabled={previewMutation.isPending || confirmMutation.isPending}
            data-testid="corporate-action-currency-select"
          />
        </div>

        {/* Event Details Card */}
        <div
          style={{
            border: `1px solid ${colors.border}`,
            borderRadius: `${borderRadius.md}px`,
            padding: `${spacing.base}px`,
            backgroundColor: colors.surfaceElevated,
            display: 'flex',
            flexDirection: 'column',
            gap: `${spacing.sm}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: colors.textPrimary }}>
              Parâmetros do Evento
            </span>
            {ticker && (
              <Badge variant="neutral">
                {ticker} • {positionCurrency}
              </Badge>
            )}
          </div>

          {draftError && (
            <div
              role="alert"
              data-testid="corporate-action-draft-error"
              style={{ color: colors.negative, fontSize: '0.8125rem' }}
            >
              {draftError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${spacing.sm}px` }}>
            <Select
              label="Tipo de Evento"
              options={CORPORATE_ACTION_TYPE_OPTIONS}
              value={draftType}
              onChange={(e) => {
                setDraftType(e.target.value as ManualCorporateActionType);
                setPreviewData(null);
              }}
              data-testid="corporate-action-type-select"
            />

            <Input
              label="Fator (ex: 20 para desdobramento 20:1)"
              placeholder="Ex: 20"
              value={draftFactor}
              onChange={(e) => {
                setDraftFactor(e.target.value);
                setPreviewData(null);
              }}
              data-testid="corporate-action-factor-input"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: `${spacing.sm}px` }}>
            <Input
              label="Data Efetiva (AAAA-MM-DD)"
              placeholder="Ex: 2022-07-18"
              value={draftDate}
              onChange={(e) => {
                setDraftDate(e.target.value);
                setPreviewData(null);
              }}
              data-testid="corporate-action-date-input"
            />

            <Input
              label="Evidência / Observação Documental (Obrigatória)"
              placeholder="Ex: Desdobramento de ações 20:1 comunicado ao mercado..."
              value={draftNotes}
              onChange={(e) => {
                setDraftNotes(e.target.value);
                setPreviewData(null);
              }}
              data-testid="corporate-action-notes-input"
            />
          </div>

          {/* Preview Action Button */}
          <div style={{ marginTop: `${spacing.xs}px` }}>
            <Button
              type="button"
              variant="secondary"
              onClick={handlePreview}
              isLoading={previewMutation.isPending}
              disabled={!isFormValid || previewMutation.isPending}
              style={{ width: '100%', minHeight: '44px', fontWeight: 600 }}
              data-testid="preview-corporate-action-button"
            >
              Pré-visualizar Projeção (Zero Write)
            </Button>
          </div>
        </div>

        {/* Preview Results Section */}
        {previewData && (
          <div
            data-testid="corporate-action-preview-result"
            style={{
              border: `1px solid ${colors.border}`,
              borderRadius: `${borderRadius.md}px`,
              padding: `${spacing.base}px`,
              backgroundColor: colors.surfaceElevated,
              display: 'flex',
              flexDirection: 'column',
              gap: `${spacing.sm}px`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: colors.textPrimary }}>
                Projeção Calculada ({previewData.readyCount}/{previewData.legs.length} prontos)
              </span>
              <Badge variant="positive">PRÉVIA DETERMINÍSTICA</Badge>
            </div>

            {previewData.legs.map((leg) => (
              <div
                key={leg.index}
                style={{
                  fontSize: '0.875rem',
                  padding: '10px 12px',
                  backgroundColor: colors.surface,
                  borderRadius: `${borderRadius.sm}px`,
                  border: `1px solid ${colors.border}40`,
                }}
              >
                <div style={{ fontWeight: 600, color: colors.textPrimary }}>
                  {leg.index + 1}. {CORPORATE_ACTION_TYPE_LABELS[leg.type] ?? leg.type} •{' '}
                  {leg.assetTicker ?? leg.assetId} • {leg.tradeDate} • fator {leg.factor}
                </div>
                <div
                  data-testid="corporate-action-leg-description"
                  style={{ marginTop: '6px', color: colors.accent, fontWeight: 600 }}
                >
                  {leg.status === 'READY'
                    ? describeCorporateActionLeg(
                        leg.type,
                        leg.factor,
                        leg.beforeQuantity,
                        leg.afterQuantity,
                      )
                    : (leg.message ?? leg.status)}
                </div>
                {leg.fractionWarning && (
                  <div style={{ color: colors.negative, marginTop: '4px' }}>{leg.fractionWarning}</div>
                )}
              </div>
            ))}

            {/* Invariant Projection Metrics */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '8px',
                fontSize: '0.8125rem',
                padding: '8px',
                backgroundColor: colors.surface,
                borderRadius: `${borderRadius.sm}px`,
              }}
            >
              <div>
                Quantidade Anterior:{' '}
                <strong data-testid="preview-qty-before">{previewData.legs[0]?.beforeQuantity ?? '—'}</strong>
              </div>
              <div>
                Quantidade Projetada:{' '}
                <strong data-testid="preview-qty-after">{previewData.legs[0]?.afterQuantity ?? '—'}</strong>
              </div>
              <div>
                Ganho Realizado: <strong>0,00</strong>
              </div>
              <div>
                Efeito Caixa: <strong>0,00</strong>
              </div>
              <div>
                Efeito Cambial (FX): <strong>0,00</strong>
              </div>
              <div>
                Base de Custo:{' '}
                <strong>
                  {previewData.costBasisStatus === 'INCOMPLETE'
                    ? 'Incompleta (preservada)'
                    : 'Preservada integralmente'}
                </strong>
              </div>
            </div>

            <div style={{ fontSize: '0.75rem', color: colors.textSecondary, lineHeight: 1.4 }}>
              {previewData.taxMessage || CORPORATE_ACTION_TAX_MESSAGE}
            </div>

            <div
              data-testid="preview-fingerprint"
              style={{ fontSize: '0.6875rem', color: colors.textSecondary }}
            >
              Fingerprint: <code>{previewData.ledgerFingerprint}</code>
            </div>

            {/* Zero-Write Safety Callout */}
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: `${colors.info}15`,
                border: `1px solid ${colors.info}40`,
                borderRadius: `${borderRadius.sm}px`,
                fontSize: '0.75rem',
                color: colors.info,
              }}
            >
              🔒 Modo estrito de pré-visualização. Nenhuma gravação financeira foi realizada.
            </div>

            {/* Confirmation Section (Guarded / Separate) */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                marginTop: `${spacing.xs}px`,
                paddingTop: `${spacing.sm}px`,
                borderTop: `1px solid ${colors.border}40`,
              }}
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => confirmMutation.mutate()}
                isLoading={confirmMutation.isPending}
                disabled={true}
                title="A confirmação está desabilitada nesta fase de homologação de preview (APP-23C-R4A-R10A-UI01)"
                data-testid="confirm-corporate-action-button"
              >
                Confirmar Evento (Desabilitado na Prévia)
              </Button>
            </div>
          </div>
        )}

        {/* Modal Close Action */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: `${spacing.sm}px` }}>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            data-testid="close-corporate-action-modal-button"
          >
            Fechar
          </Button>
        </div>
      </div>
    </Modal>
  );
};
