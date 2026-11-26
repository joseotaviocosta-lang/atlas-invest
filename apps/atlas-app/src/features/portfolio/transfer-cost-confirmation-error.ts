/**
 * APP-23D-R3B-R3-HOTFIX-01 — canonical error surfacing for the owner-declared
 * transfer cost confirmation.
 *
 * The confirmation endpoint fails closed with explicit codes. The UI must never
 * degrade those into a generic "request failed" message, and must never present
 * a session problem as a cost-validation problem.
 */

interface TransferCostConfirmationErrorShape {
  statusCode?: unknown;
  code?: unknown;
  message?: unknown;
  isOffline?: unknown;
}

export const TRANSFER_COST_CONFIRMATION_FALLBACK_ERROR =
  'Não foi possível confirmar o custo declarado. Nenhuma alteração foi aplicada.';

export function toTransferCostConfirmationErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return TRANSFER_COST_CONFIRMATION_FALLBACK_ERROR;

  const shape = error as TransferCostConfirmationErrorShape;
  const statusCode = typeof shape.statusCode === 'number' ? shape.statusCode : null;
  const code = typeof shape.code === 'string' ? shape.code : null;

  if (shape.isOffline === true || statusCode === 0) {
    return 'Sem conexão com o aplicativo. Nenhuma alteração foi aplicada.';
  }

  switch (code) {
    case 'TRANSFER_RECONSTRUCTION.ACKNOWLEDGEMENT_REQUIRED':
      return 'É necessário confirmar a declaração antes de continuar.';
    case 'TRANSFER_RECONSTRUCTION.STALE_PREVIEW':
      return 'A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.';
    case 'TRANSFER_RECONSTRUCTION.EVIDENCE_CHANGED':
      return 'Os valores da evidência mudaram desde a prévia. Gere uma nova prévia antes de confirmar.';
    case 'TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION':
      return 'Já existe uma reconstrução diferente para esta transferência. Nenhuma alteração foi aplicada.';
    case 'TRANSFER_RECONSTRUCTION.POLICY_VERSION_MISMATCH':
      return 'A política de custo declarado foi atualizada. Atualize o aplicativo antes de confirmar.';
    case 'TRANSFER_RECONSTRUCTION.SCOPE_MISMATCH':
    case 'TRANSFER_RECONSTRUCTION.GAP_NOT_FOUND':
      return 'A pendência desta transferência não está mais disponível. Atualize a página.';
    case 'TRANSFER_RECONSTRUCTION.QUANTITY_EXCEEDS_TRANSFER':
    case 'TRANSFER_RECONSTRUCTION.COVERAGE_INCOMPLETE':
    case 'TRANSFER_RECONSTRUCTION.CUSTODY_QUANTITY_INCONSISTENT':
      return 'A quantidade declarada não confere com a custódia atual. Nenhuma alteração foi aplicada.';
    case 'TRANSFER_RECONSTRUCTION.NOT_ELIGIBLE':
      return 'A política de custo declarado não permite esta confirmação neste momento.';
    default:
      break;
  }

  if (statusCode === 401) {
    // Handled by the canonical session flow; never described as a cost error.
    return 'Sessão expirada. Entre novamente para confirmar.';
  }
  if (statusCode === 404) {
    return 'A pendência desta transferência não está mais disponível. Atualize a página.';
  }
  if (statusCode === 400) {
    return 'É necessário confirmar a declaração antes de continuar.';
  }
  if (statusCode === 409) {
    return 'A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.';
  }
  if (statusCode !== null && statusCode >= 500) {
    return 'Falha no servidor ao confirmar o custo declarado. Nenhuma alteração foi aplicada.';
  }
  if (statusCode === 429) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }

  return TRANSFER_COST_CONFIRMATION_FALLBACK_ERROR;
}
