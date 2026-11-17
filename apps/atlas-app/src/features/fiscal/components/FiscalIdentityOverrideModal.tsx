import React, { useState, useEffect } from 'react';
import { Modal, Input, Button, Badge } from '../../../components/ui';
import { colors, spacing, borderRadius, isValidCnpj, formatCnpj } from '@atlas/ui';
import {
  useAssetFiscalIdentities,
  useSaveAssetFiscalOverride,
  useRevokeAssetFiscalOverride,
} from '../hooks';

export type SupportedFiscalOverrideRole = 'ISSUER' | 'FUND' | 'FUND_ADMINISTRATOR' | 'PAYING_SOURCE';

export interface FiscalIdentityOverrideModalProps {
  isOpen: boolean;
  onClose: () => void;
  assetId: string;
  ticker: string;
  defaultRole?: SupportedFiscalOverrideRole;
  initialTaxId?: string | null;
  initialLegalName?: string | null;
  onSuccess?: () => void;
}

export const FiscalIdentityOverrideModal: React.FC<FiscalIdentityOverrideModalProps> = ({
  isOpen,
  onClose,
  assetId,
  ticker,
  defaultRole = 'ISSUER',
  initialTaxId,
  initialLegalName,
  onSuccess,
}) => {
  const [role, setRole] = useState<SupportedFiscalOverrideRole>(defaultRole);
  const [taxId, setTaxId] = useState<string>('');
  const [legalName, setLegalName] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: identities, isLoading: isLoadingIdentities } = useAssetFiscalIdentities(
    isOpen ? assetId : null
  );
  const saveMutation = useSaveAssetFiscalOverride();
  const revokeMutation = useRevokeAssetFiscalOverride();

  // Find identity for currently selected role
  const currentIdentityForRole = identities?.find((id) => id.role === role);
  const isOverrideActive = currentIdentityForRole?.isUserOverride ?? false;

  useEffect(() => {
    if (isOpen) {
      setRole(defaultRole);
      setTaxId(initialTaxId || '');
      setLegalName(initialLegalName || '');
      setNotes('');
      setValidationError(null);
      setActionError(null);
    }
  }, [isOpen, defaultRole, initialTaxId, initialLegalName]);

  // When identities load or role changes, sync form if an identity exists
  useEffect(() => {
    if (currentIdentityForRole) {
      setTaxId(currentIdentityForRole.taxId);
      setLegalName(currentIdentityForRole.legalName);
      setNotes(currentIdentityForRole.notes || '');
    } else if (isOpen) {
      setTaxId(initialTaxId || '');
      setLegalName(initialLegalName || '');
    }
  }, [currentIdentityForRole, role, isOpen, initialTaxId, initialLegalName]);

  const handleTaxIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTaxId(val);
    setValidationError(null);
    setActionError(null);
  };

  const handleLegalNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLegalName(e.target.value);
    setValidationError(null);
    setActionError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setActionError(null);

    const cleanTaxId = taxId.replace(/\D/g, '');
    if (!cleanTaxId || cleanTaxId.length !== 14 || !isValidCnpj(cleanTaxId)) {
      setValidationError('CNPJ inválido. Digite um CNPJ válido com 14 dígitos e dígitos verificadores corretos.');
      return;
    }

    if (!legalName.trim() || legalName.trim().length < 2) {
      setValidationError('Razão Social deve ter pelo menos 2 caracteres.');
      return;
    }

    try {
      await saveMutation.mutateAsync({
        assetId,
        role,
        payload: {
          taxId: cleanTaxId,
          legalName: legalName.trim(),
          notes: notes.trim() || undefined,
        },
      });
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar identificação fiscal.';
      setActionError(msg);
    }
  };

  const handleRevoke = async () => {
    setActionError(null);
    try {
      await revokeMutation.mutateAsync({
        assetId,
        role,
      });
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao restaurar cadastro oficial.';
      setActionError(msg);
    }
  };

  const isSaving = saveMutation.isPending;
  const isRevoking = revokeMutation.isPending;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Revisar Dados Fiscais — ${ticker}`}
    >
      <form onSubmit={handleSave} data-testid="fiscal-identity-override-modal">
        <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
          {/* Informational Guidance */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: `${borderRadius.sm}px`,
              backgroundColor: `${colors.accent}12`,
              border: `1px solid ${colors.accent}30`,
              fontSize: '0.8125rem',
              color: colors.textSecondary,
              lineHeight: 1.45,
            }}
          >
            <strong style={{ color: colors.textPrimary }}>Completude Fiscal: </strong>
            Os dados fiscais confirmados pelo usuário têm prioridade imediata sobre os relatórios anuais
            e nunca alteram cadastros oficiais canônicos.
          </div>

          {/* Role Selector */}
          <div>
            <label
              htmlFor="fiscal-role-select"
              style={{
                display: 'block',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: colors.textPrimary,
                marginBottom: '4px',
              }}
            >
              Papel Fiscal do Cadastro:
            </label>
            <select
              id="fiscal-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as any)}
              data-testid="fiscal-override-role-select"
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: `${borderRadius.sm}px`,
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.surface,
                color: colors.textPrimary,
                fontSize: '0.875rem',
              }}
            >
              <option value="ISSUER">Emissor / Empresa (ISSUER)</option>
              <option value="FUND">Fundo Imobiliário / Fundo (FUND)</option>
              <option value="FUND_ADMINISTRATOR">Administradora Fiduciária (FUND_ADMINISTRATOR)</option>
              <option value="PAYING_SOURCE">Fonte Pagadora (PAYING_SOURCE)</option>
            </select>
          </div>

          {/* Status of Current Profile */}
          {isLoadingIdentities ? (
            <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
              Carregando perfil fiscal...
            </div>
          ) : currentIdentityForRole ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: `${borderRadius.sm}px`,
                backgroundColor: colors.surfaceElevated,
                fontSize: '0.8125rem',
              }}
            >
              <div>
                <span style={{ color: colors.textSecondary }}>Origem Atual: </span>
                <strong style={{ color: colors.textPrimary }}>
                  {isOverrideActive ? 'Informado pelo Usuário' : 'Canônico Oficial'}
                </strong>
                <div style={{ color: colors.textSecondary, fontSize: '0.75rem', marginTop: '2px' }}>
                  {formatCnpj(currentIdentityForRole.taxId)} — {currentIdentityForRole.legalName}
                </div>
              </div>
              <Badge variant={isOverrideActive ? 'warning' : 'positive'}>
                {isOverrideActive ? 'Personalizado' : 'Oficial'}
              </Badge>
            </div>
          ) : (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: `${borderRadius.sm}px`,
                backgroundColor: `${colors.negative}10`,
                border: `1px solid ${colors.negative}30`,
                fontSize: '0.8125rem',
                color: colors.negative,
              }}
            >
              ⚠️ Nenhum cadastro fiscal encontrado para este papel. Informe os dados abaixo para resolver pendências.
            </div>
          )}

          {/* CNPJ Field */}
          <div>
            <Input
              label="CNPJ (14 dígitos):"
              value={taxId}
              onChange={handleTaxIdChange}
              placeholder="00.000.000/0000-00"
              maxLength={18}
              data-testid="fiscal-override-tax-id-input"
              autoFocus
            />
            {taxId.replace(/\D/g, '').length === 14 && (
              <div
                style={{
                  fontSize: '0.75rem',
                  marginTop: '4px',
                  color: isValidCnpj(taxId) ? colors.positive : colors.negative,
                }}
              >
                {isValidCnpj(taxId) ? '✓ CNPJ válido (módulo 11)' : '✗ CNPJ inválido'}
              </div>
            )}
          </div>

          {/* Legal Name Field */}
          <div>
            <Input
              label="Razão Social:"
              value={legalName}
              onChange={handleLegalNameChange}
              placeholder="Razão Social ou Denominação do Fundo"
              data-testid="fiscal-override-legal-name-input"
            />
          </div>

          {/* Notes (Optional) */}
          <div>
            <Input
              label="Observações / Justificativa (Opcional):"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Fonte pagadora verificada no informe do escriturador"
              data-testid="fiscal-override-notes-input"
            />
          </div>

          {/* Error Feedback */}
          {validationError && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: `${borderRadius.sm}px`,
                backgroundColor: `${colors.negative}15`,
                color: colors.negative,
                fontSize: '0.8125rem',
              }}
              data-testid="fiscal-override-validation-error"
            >
              {validationError}
            </div>
          )}

          {actionError && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: `${borderRadius.sm}px`,
                backgroundColor: `${colors.negative}15`,
                color: colors.negative,
                fontSize: '0.8125rem',
              }}
              data-testid="fiscal-override-action-error"
            >
              {actionError}
            </div>
          )}

          {/* Action Buttons */}
          <div
            style={{
              display: 'flex',
              justifyContent: isOverrideActive ? 'space-between' : 'flex-end',
              alignItems: 'center',
              marginTop: `${spacing.sm}px`,
              gap: `${spacing.sm}px`,
            }}
          >
            {isOverrideActive && (
              <Button
                type="button"
                variant="outline"
                onClick={handleRevoke}
                disabled={isRevoking || isSaving}
                data-testid="fiscal-override-revoke-button"
              >
                {isRevoking ? 'Restaurando...' : 'Restaurar Oficial'}
              </Button>
            )}

            <div style={{ display: 'flex', gap: `${spacing.sm}px` }}>
              <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                disabled={isSaving || isRevoking}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSaving || isRevoking}
                data-testid="fiscal-override-submit-button"
              >
                {isSaving ? 'Salvando...' : 'Salvar Dados Fiscais'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
};
