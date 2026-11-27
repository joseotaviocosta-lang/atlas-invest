import React, { useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { colors, mapTransferEvidence } from '@atlas/ui';
import { Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { useTransferEvidence } from '../features/portfolio/hooks';
import { TransferEvidenceDetail } from '../features/portfolio/components/TransferEvidenceDetail';
import { TransferCostPreviewSection } from '../features/portfolio/components/TransferCostPreviewSection';
import { DocumentaryEvidenceSection } from '../features/portfolio/components/DocumentaryEvidenceSection';
import { useMountTrace } from '../lib/route-trace';
import { shortId, traceClientEvent } from '../lib/client-trace';

export const TransferEvidenceRoute: React.FC = () => {
  const { gapId } = useParams<{ gapId: string }>();
  const { selectedPortfolio, selectedPortfolioId } = usePortfolio();
  const portfolioId = selectedPortfolio?.id ?? selectedPortfolioId ?? null;
  const { data, isLoading, isError, refetch } = useTransferEvidence(portfolioId);

  const vm = useMemo(() => mapTransferEvidence(data?.data ?? null), [data]);
  const record =
    vm?.records.find(
      (candidate) =>
        candidate.gapId === gapId ||
        (gapId ? candidate.traceIds.includes(gapId) : false),
    ) ?? null;

  const branch = isLoading ? 'LOADING' : isError ? 'ERROR' : !record ? 'NOT_FOUND' : 'READY';

  useMountTrace('TRANSFER_EVIDENCE_ROUTE_MOUNTED', 'TRANSFER_EVIDENCE_ROUTE_UNMOUNTED', () => ({
    gap: shortId(gapId),
    ticker: record?.ticker,
    portfolio: shortId(portfolioId),
  }));

  const lastBranch = useRef<string | null>(null);
  useEffect(() => {
    if (lastBranch.current === branch) return;
    lastBranch.current = branch;
    traceClientEvent('TRANSFER_EVIDENCE_RENDER_BRANCH', {
      fields: { branch, gap: shortId(gapId), ticker: record?.ticker },
    });
  }, [branch, gapId, record?.ticker]);

  const loadedGap = useRef<string | null>(null);
  useEffect(() => {
    if (branch !== 'READY' || !record) return;
    if (loadedGap.current === record.gapId) return;
    loadedGap.current = record.gapId;
    traceClientEvent('TRANSFER_EVIDENCE_DETAIL_LOADED', {
      fields: {
        gap: shortId(record.gapId),
        ticker: record.ticker,
        portfolio: shortId(portfolioId),
        status: '200',
      },
    });
  }, [branch, record, portfolioId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Link
          to="/portfolio/evidence-gaps"
          data-testid="back-to-evidence-gaps"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: '44px',
            color: colors.accent,
            fontSize: '0.875rem',
            fontWeight: 600,
            textDecoration: 'none',
            width: 'fit-content',
          }}
        >
          ← Pendências históricas
        </Link>
        <h2 style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}>
          Detalhe da Transferência
        </h2>
        <p style={{ margin: 0, fontSize: '0.875rem', color: colors.textSecondary }}>
          O que já está comprovado, o que falta e a prontidão para uma prévia de reconstrução.
        </p>
      </div>

      {isLoading ? (
        <Card>
          <Skeleton height={180} />
        </Card>
      ) : isError ? (
        <ErrorState
          title="Não foi possível carregar a evidência da transferência"
          message="Ocorreu uma falha ao ler a evidência. Tente novamente."
          onRetry={() => void refetch()}
        />
      ) : !record ? (
        <EmptyState
          title="Transferência não encontrada"
          description="A pendência de transferência selecionada não está disponível nas evidências atuais."
        />
      ) : (
        <>
          <TransferEvidenceDetail record={record} />
          {portfolioId ? (
            <DocumentaryEvidenceSection portfolioId={portfolioId} gapId={record.gapId} />
          ) : null}
          {portfolioId ? (
            <TransferCostPreviewSection
              key={`${portfolioId}:${record.gapId}`}
              portfolioId={portfolioId}
              gapId={record.gapId}
            />
          ) : null}
        </>
      )}
    </div>
  );
};
