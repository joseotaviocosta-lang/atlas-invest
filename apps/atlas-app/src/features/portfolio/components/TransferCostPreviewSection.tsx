import React, { useMemo } from 'react';
import { mapTransferCostPreview } from '@atlas/ui';
import type { TransferCostPreviewUiState } from '@atlas/ui';
import { useTransferCostPreview } from '../hooks';
import { TransferCostPreviewView } from './TransferCostPreviewView';

export interface TransferCostPreviewSectionProps {
  portfolioId: string;
  gapId: string;
}

export const TransferCostPreviewSection: React.FC<TransferCostPreviewSectionProps> = ({
  portfolioId,
  gapId,
}) => {
  const { mutate, data, isPending, isError } = useTransferCostPreview(
    portfolioId,
    gapId,
  );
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

  return (
    <TransferCostPreviewView
      preview={preview}
      state={state}
      isLoading={isPending}
      errorMessage={
        isError
          ? 'Não foi possível gerar a prévia. Nenhuma gravação foi realizada.'
          : null
      }
      onGenerate={() => mutate()}
    />
  );
};
