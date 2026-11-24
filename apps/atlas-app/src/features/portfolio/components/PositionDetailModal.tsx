import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PositionValuationDto } from '../types';
import { Modal, Badge, Button, CopyTickerButton } from '../../../components/ui';
import { colors, spacing, borderRadius, formatCurrency, formatQuantity, formatPercentage, formatDate, DOCUMENTARY_STATUS_LABELS, DOCUMENTARY_STATUS_BADGE_VARIANTS, DOCUMENT_EXHAUSTION_TOOLTIP, formatReconciliationGap } from '@atlas/ui';
import { registerAndroidBackHandler } from '../../../hooks/useAndroidBackButton';
import { marketApi } from '../../market/api';
import { CorporateActionModal } from './CorporateActionModal';
import { useForeignReconciliation } from '../../imports/hooks';

function formatRatio(val: string | null | undefined): string {
  if (val === null || val === undefined || val === '' || val === '—') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(2).replace('.', ',') : '—';
}

function formatPercentVal(val: string | null | undefined): string {
  if (val === null || val === undefined || val === '' || val === '—') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? `${num.toFixed(2).replace('.', ',')}%` : '—';
}

function formatMarketCap(val: string | null | undefined): string {
  if (val === null || val === undefined || val === '' || val === '—') return '—';
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num >= 1e12) return `R$ ${(num / 1e12).toFixed(2).replace('.', ',')} T`;
  if (num >= 1e9) return `R$ ${(num / 1e9).toFixed(2).replace('.', ',')} B`;
  if (num >= 1e6) return `R$ ${(num / 1e6).toFixed(2).replace('.', ',')} M`;
  return formatCurrency(val, 'BRL');
}

export interface PositionDetailModalProps {
  position: PositionValuationDto | null;
  isOpen: boolean;
  onClose: () => void;
  totalMarketValue?: string | null;
  portfolioId?: string | null;
}

export const PositionDetailModal: React.FC<PositionDetailModalProps> = ({
  position,
  isOpen,
  onClose,
  totalMarketValue,
  portfolioId,
}) => {
  const [isCorporateActionOpen, setIsCorporateActionOpen] = useState(false);

  // Register Android hardware back handler to dismiss modal first
  useEffect(() => {
    if (!isOpen) return;
    const unregister = registerAndroidBackHandler(() => {
      onClose();
      return true; // handled
    });
    return unregister;
  }, [isOpen, onClose]);

  const ticker = position?.ticker || (position?.assetId ? position.assetId.slice(0, 8) : '');
  const isMarketAsset = Boolean(
    position && (!position.assetType || ['STOCK', 'FII', 'ETF', 'BDR'].includes(position.assetType)),
  );

  const { data: fundamentalsRes, isLoading: isLoadingFundamentals } = useQuery({
    queryKey: ['asset-fundamentals', ticker],
    queryFn: () => marketApi.getAssetFundamentals(ticker),
    enabled: isOpen && !!ticker && isMarketAsset,
    staleTime: 5 * 60 * 1000,
  });

  const { data: foreignRecData } = useForeignReconciliation(portfolioId ?? null);
  const foreignItem = foreignRecData?.items.find(
    (item) =>
      item.ticker.toUpperCase() === ticker.toUpperCase() ||
      (position?.assetId && item.assetId === position.assetId),
  );

  if (!position) return null;

  const fundamentals = fundamentalsRes?.fundamentals;
  const provenance = fundamentalsRes?.source;

  const hasFundamentalsData = Boolean(
    fundamentals &&
      (fundamentals.priceEarnings !== null ||
        fundamentals.priceToBook !== null ||
        fundamentals.dividendYield !== null ||
        fundamentals.returnOnEquity !== null ||
        fundamentals.marketCap !== null),
  );

  const getFundamentalsBadge = () => {
    if (isLoadingFundamentals) {
      return <Badge variant="neutral">Carregando...</Badge>;
    }
    if (!provenance || !hasFundamentalsData || provenance.status === 'UNAVAILABLE') {
      return <Badge variant="neutral">INDISPONÍVEL</Badge>;
    }
    const providerName = provenance.provider === 'BRAPI' ? 'BRAPI' : provenance.provider || 'PROVEDOR';
    switch (provenance.status) {
      case 'FRESH':
        return <Badge variant="positive">{`PROVEDOR (${providerName})`}</Badge>;
      case 'CACHED':
        return <Badge variant="neutral">{`CACHE ATIVO (${providerName})`}</Badge>;
      case 'STALE':
        return <Badge variant="warning">{`CACHE D-1+ (${providerName})`}</Badge>;
      default:
        return <Badge variant="neutral">INDISPONÍVEL</Badge>;
    }
  };

  const isIncompleteCost = position.costBasisStatus === 'INCOMPLETE';
  const avgPriceFormatted = position.averageCost
    ? formatCurrency(position.averageCost.amount, position.averageCost.currency)
    : isIncompleteCost
      ? '— (Pendente)'
      : '—';
  const totalCostFormatted = position.totalCost
    ? formatCurrency(position.totalCost.amount, position.totalCost.currency)
    : isIncompleteCost
      ? '— (Pendente)'
      : '—';
  const currentPriceFormatted = position.quote
    ? formatCurrency(position.quote.price, position.quote.currency)
    : '—';
  const marketValueFormatted = position.marketValue
    ? formatCurrency(position.marketValue.amount, position.marketValue.currency)
    : '—';

  const unrealizedAmount = position.unrealizedGainLoss
    ? formatCurrency(position.unrealizedGainLoss.amount, position.unrealizedGainLoss.currency)
    : null;
  const unrealizedPercent = position.unrealizedGainLossPercent
    ? formatPercentage(position.unrealizedGainLossPercent, { showSign: true })
    : null;

  const isPositive = position.unrealizedGainLoss
    ? !position.unrealizedGainLoss.amount.startsWith('-') && position.unrealizedGainLoss.amount !== '0'
    : false;
  const isNegative = position.unrealizedGainLoss
    ? position.unrealizedGainLoss.amount.startsWith('-')
    : false;
  const resultColor = isPositive ? colors.positive : isNegative ? colors.negative : colors.textSecondary;

  const formatQuoteProvider = (source?: string | null): string => {
    if (!source || source === 'Sem cotação') return 'Sem cotação';
    const s = source.toUpperCase();
    if (s === 'YAHOO') return 'Yahoo Finance';
    if (s === 'BRAPI') return 'BRAPI';
    if (s === 'B3' || s === 'B3_DIRECT') return 'B3';
    if (s === 'STOOQ') return 'Stooq';
    return source;
  };

  const quoteDateFormatted = position.quote?.asOf ? formatDate(position.quote.asOf) : '—';
  const isForeignAsset = position.currency === 'USD' || (position.assetType === 'STOCK' && position.currency !== 'BRL');
  const rawQuoteSource = position.quote?.source;
  const quoteSource = rawQuoteSource === 'YAHOO' || (isForeignAsset && rawQuoteSource === 'BRAPI')
    ? 'YAHOO'
    : rawQuoteSource || 'EOD';
  const quoteProviderLabel = position.quote ? formatQuoteProvider(quoteSource) : 'Sem cotação';
  const freshnessLabel = position.quote?.freshness === 'FRESH' ? 'Em dia' : 'D-1';

  // Calculate weight % if available or from total
  const calculatedWeight =
    (position as unknown as { weightPercent?: string }).weightPercent ||
    (position.marketValue && totalMarketValue && Number(totalMarketValue) > 0
      ? ((Number(position.marketValue.amount) / Number(totalMarketValue)) * 100).toFixed(2)
      : null);

  const getAssetTypeLabel = (type?: string | null) => {
    switch (type) {
      case 'STOCK':
        return 'Ação';
      case 'FII':
        return 'FII';
      case 'ETF':
        return 'ETF';
      case 'BDR':
        return 'BDR';
      case 'FIXED_INCOME':
        return 'Renda Fixa';
      case 'TREASURY':
        return 'Tesouro';
      case 'CRYPTO':
        return 'Cripto';
      default:
        return type || 'Ativo';
    }
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={`Detalhes de ${ticker}`} maxWidth="520px">
      <div
        data-testid="position-detail-modal"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: `${spacing.lg}px`,
        }}
      >
        {/* Header Hero */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            paddingBottom: `${spacing.base}px`,
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ fontSize: '1.5rem', fontWeight: 800, color: colors.textPrimary }}>
                {ticker}
              </span>
              <CopyTickerButton ticker={ticker} size="md" />
              <Badge variant="neutral">{getAssetTypeLabel(position.assetType)}</Badge>
              {position.quote && (
                <Badge variant={position.quote.freshness === 'FRESH' ? 'positive' : 'warning'}>
                  {freshnessLabel}
                </Badge>
              )}
            </div>
            <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
              Custódia atual: <strong>{formatQuantity(position.quantity)} cotas/ações</strong>
            </span>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, display: 'block' }}>
              Valor Total de Mercado
            </span>
            <span style={{ fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}>
              {marketValueFormatted}
            </span>
            {unrealizedAmount && (
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: resultColor, display: 'block' }}>
                {unrealizedAmount} ({unrealizedPercent})
              </span>
            )}
          </div>
        </div>

        {/* Metrics Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: `${spacing.base}px`,
          }}
        >
          {/* Average Cost */}
          <div
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
              border: `1px solid ${colors.border}`,
            }}
          >
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
              Preço Médio de Aquisição
            </span>
            <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {avgPriceFormatted}
            </span>
          </div>

          {/* Total Cost */}
          <div
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
              border: `1px solid ${colors.border}`,
            }}
          >
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
              Custo Total no Ledger
            </span>
            <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {totalCostFormatted}
            </span>
          </div>

          {/* Current Quote */}
          <div
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
              border: `1px solid ${colors.border}`,
            }}
          >
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
              Cotação Atual (Fechamento)
            </span>
            <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {currentPriceFormatted}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' }}>
              <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
                {`Data: ${quoteDateFormatted}`}
              </span>
              {position.quote && (
                <span
                  data-testid="quote-source-label"
                  style={{ fontSize: '0.6875rem', color: colors.textSecondary }}
                >
                  {`Fonte da cotação: ${quoteProviderLabel}`}
                </span>
              )}
            </div>
          </div>

          {/* Weight in Portfolio */}
          <div
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
              border: `1px solid ${colors.border}`,
            }}
          >
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
              Participação na Carteira
            </span>
            <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {calculatedWeight ? `${calculatedWeight}%` : '—'}
            </span>
            <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginTop: '2px' }}>
              Cálculo derivado (Patrimônio)
            </span>
          </div>
        </div>

        {/* Indicadores Fundamentalistas Section */}
        {isMarketAsset && (
          <div
            data-testid="fundamentals-section"
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
              border: `1px solid ${colors.border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: `${spacing.sm}px`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <div>
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: colors.textPrimary }}>
                  Indicadores Fundamentalistas
                </span>
                <span
                  data-testid="fundamentals-source-label"
                  style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginTop: '2px' }}
                >
                  {hasFundamentalsData
                    ? `Provedor de indicadores: ${provenance?.provider ?? 'BRAPI'} • Caráter exclusivamente informativo.`
                    : 'Indicadores fundamentalistas públicos indisponíveis para este ativo no provedor atual.'}
                </span>
              </div>
              <div data-testid="fundamentals-status-badge">
                {getFundamentalsBadge()}
              </div>
            </div>

            {/* 5 Indicators Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(80px, 1fr))',
                gap: `${spacing.sm}px`,
                marginTop: '4px',
              }}
            >
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}60`,
                }}
              >
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
                  P/L
                </span>
                <span
                  data-testid="fundamental-pl"
                  style={{ fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
                >
                  {isLoadingFundamentals ? '...' : formatRatio(fundamentals?.priceEarnings)}
                </span>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}60`,
                }}
              >
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
                  P/VP
                </span>
                <span
                  data-testid="fundamental-pvp"
                  style={{ fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
                >
                  {isLoadingFundamentals ? '...' : formatRatio(fundamentals?.priceToBook)}
                </span>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}60`,
                }}
              >
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
                  DY (12m)
                </span>
                <span
                  data-testid="fundamental-dy"
                  style={{ fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
                >
                  {isLoadingFundamentals ? '...' : formatPercentVal(fundamentals?.dividendYield)}
                </span>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}60`,
                }}
              >
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
                  ROE
                </span>
                <span
                  data-testid="fundamental-roe"
                  style={{ fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
                >
                  {isLoadingFundamentals ? '...' : formatPercentVal(fundamentals?.returnOnEquity)}
                </span>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: colors.surface,
                  border: `1px solid ${colors.border}60`,
                }}
              >
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block', marginBottom: '2px' }}>
                  Cap. Mercado
                </span>
                <span
                  data-testid="fundamental-market-cap"
                  style={{ fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
                >
                  {isLoadingFundamentals ? '...' : formatMarketCap(fundamentals?.marketCap)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Cost Basis Status & Audit Note */}
        <div
          style={{
            padding: `${spacing.md}px`,
            borderRadius: `${borderRadius.md}px`,
            backgroundColor: `${isIncompleteCost ? colors.warning : colors.accent}10`,
            border: `1px solid ${isIncompleteCost ? colors.warning : colors.accent}30`,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
              Status da Base de Custo
            </span>
            <Badge variant={position.costBasisStatus === 'KNOWN' ? 'positive' : 'warning'}>
              {position.costBasisStatus === 'KNOWN' ? 'AUDITADO VIA LEDGER' : 'DOCUMENTAÇÃO PENDENTE'}
            </Badge>
          </div>
          <span style={{ fontSize: '0.75rem', color: colors.textSecondary, lineHeight: 1.5 }}>
            {isIncompleteCost
              ? 'Aquisição original anterior a 28/11/2019 pendente de comprovação documental (ex: nota de corretagem, extrato da corretora, declaração de IR ou documento de transferência da época). Custódia, proventos e cotações operam normalmente.'
              : 'Posição calculada matematicamente sob demanda a partir do histórico imutável de transações. Modo estritamente de consulta (read-only).'}
          </span>
        </div>

        {/* Foreign Documentary Reconciliation Card (APP-23C-R4A-R11) */}
        {foreignItem && (
          <div
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: `${colors.border}15`,
              border: `1px solid ${colors.border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: `${spacing.xs}px`,
            }}
            data-testid="foreign-reconciliation-detail-card"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
                Reconciliação Documental (Extrato Avenue)
              </span>
              <Badge variant={DOCUMENTARY_STATUS_BADGE_VARIANTS[foreignItem.documentaryStatus]}>
                {DOCUMENTARY_STATUS_LABELS[foreignItem.documentaryStatus]}
              </Badge>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: `${spacing.xs}px`,
                backgroundColor: `${colors.border}20`,
                padding: '6px 10px',
                borderRadius: `${borderRadius.sm}px`,
                margin: '4px 0',
              }}
            >
              <div>
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Extrato</span>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
                  {foreignItem.statementQuantity}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Atlas (Ledger)</span>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.textPrimary }}>
                  {foreignItem.ledgerQuantity}
                </div>
              </div>
              <div>
                <span
                  style={{
                    fontSize: '0.6875rem',
                    color: foreignItem.documentaryStatus === 'RECONCILED' ? colors.positive : colors.warning,
                  }}
                >
                  {foreignItem.documentaryStatus === 'RECONCILED' ? 'Divergência' : 'Gap Pendente'}
                </span>
                <div
                  style={{
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    color: foreignItem.documentaryStatus === 'RECONCILED' ? colors.positive : colors.warning,
                  }}
                  data-testid="foreign-reconciliation-gap-value"
                >
                  {foreignItem.documentaryStatus === 'RECONCILED'
                    ? '0'
                    : formatReconciliationGap(
                        foreignItem.deltaQuantity,
                        foreignItem.statementQuantity,
                        foreignItem.ledgerQuantity,
                      )}
                </div>
              </div>
            </div>

            <span style={{ fontSize: '0.75rem', color: colors.textPrimary, lineHeight: 1.5 }}>
              {foreignItem.documentaryMessage}
            </span>

            {foreignItem.isSourceExhausted && (
              <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, fontStyle: 'italic' }}>
                {DOCUMENT_EXHAUSTION_TOOLTIP}
              </span>
            )}
          </div>
        )}

        {/* Actions Row: Corporate Action & Close Button (Touch target >= 48px) */}
        <div
          style={{
            display: 'flex',
            gap: `${spacing.sm}px`,
            marginTop: `${spacing.sm}px`,
          }}
        >
          <Button
            variant="secondary"
            onClick={() => setIsCorporateActionOpen(true)}
            style={{
              flex: 1,
              minHeight: '48px',
              fontSize: '0.9375rem',
              fontWeight: 600,
            }}
            data-testid="open-corporate-action-button"
          >
            Ação Corporativa
          </Button>
          <Button
            variant="outline"
            onClick={onClose}
            style={{
              flex: 1,
              minHeight: '48px',
              fontSize: '0.9375rem',
              fontWeight: 600,
            }}
            data-testid="close-position-detail-button"
          >
            Fechar Detalhes
          </Button>
        </div>
      </div>
    </Modal>

    {/* Canonical Corporate Action Modal */}
    <CorporateActionModal
      portfolioId={portfolioId}
      isOpen={isCorporateActionOpen}
      onClose={() => setIsCorporateActionOpen(false)}
      initialPosition={position}
    />
  </>
  );
};
