import React, { useEffect, useMemo, useState } from 'react';
import { mapTransferCostPreview } from '@atlas/ui';
import type { TransferCostPreviewUiState } from '@atlas/ui';
import { useTransferCostPreview, useConfirmTransferCost } from '../hooks';
import { toTransferCostConfirmationErrorMessage } from '../transfer-cost-confirmation-error';
import { TransferCostPreviewView } from './TransferCostPreviewView';

export interface TransferCostPreviewSectionProps {
  portfolioId: string;
  gapId: string;
}

export const TransferCostPreviewSection: React.FC<TransferCostPreviewSectionProps> = ({
  portfolioId,
  gapId,
}) => {
  const { mutateAsync, data, isPending, isError, error, reset } = useTransferCostPreview(
    portfolioId,
    gapId,
  );
  const confirm = useConfirmTransferCost(portfolioId, gapId);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const preview = useMemo(
    () => mapTransferCostPreview(data?.data ?? null),
    [data],
  );
  const state: TransferCostPreviewUiState = isError
    ? 'ERROR'
    : preview
      ? preview.previewState === 'STALE'
        ? 'STALE'
        : 'READY'
      : 'NOT_GENERATED';

  // A different asset/gap must never inherit the previous preview, its
  // fingerprints or its error: the mutation result survives prop changes.
  useEffect(() => {
    reset();
    setConfirmError(null);
  }, [portfolioId, gapId, reset]);

  const handleConfirm = async (request: {
    expectedLedgerFingerprint: string;
    expectedEvidenceFingerprint: string;
    acknowledgement: true;
    acknowledgementKey: string;
    policyVersion: string;
  }): Promise<void> => {
    setConfirmError(null);
    try {
      await confirm.mutateAsync(request);
      // Refresh the preview so the applied state/receipt come from the server.
      await mutateAsync();
    } catch (error: unknown) {
      setConfirmError(toTransferCostConfirmationErrorMessage(error));
      // Re-throw so the confirmation flow can release its in-flight guard and
      // the user can retry after regenerating the preview.
      throw error;
    }
  };

  return (
    <TransferCostPreviewView
      preview={preview}
      state={state}
      isLoading={isPending}
      isConfirming={confirm.isPending}
      confirmError={confirmError}
      errorMessage={
        isError && error instanceof Error
          ? error.message
          : isError
            ? 'Não foi possível gerar a prévia. Nenhuma gravação foi realizada.'
            : null
      }
      onGenerate={() => {
        setConfirmError(null);
        void mutateAsync();
      }}
      onConfirm={handleConfirm}
    />
  );
};
