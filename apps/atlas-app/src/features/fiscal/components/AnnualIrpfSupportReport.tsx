import React, { useState } from 'react';
import { colors, spacing, borderRadius, formatCurrency, formatCnpj } from '@atlas/ui';
import { Card, Badge, Skeleton, EmptyState, ErrorState } from '../../../components/ui';
import { FiscalIdentityOverrideModal } from './FiscalIdentityOverrideModal';
import type { AnnualTaxReportingViewModel } from '../types';

interface AnnualIrpfSupportReportProps {
  viewModel: AnnualTaxReportingViewModel | null | undefined;
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  onRetry?: () => void;
  calendarYear: number;
  onYearChange: (year: number) => void;
}

export const AnnualIrpfSupportReport: React.FC<AnnualIrpfSupportReportProps> = ({
  viewModel,
  isLoading,
  isError,
  error,
  onRetry,
  calendarYear,
  onYearChange,
}) => {
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [overrideModalItem, setOverrideModalItem] = useState<{
    assetId: string;
    ticker: string;
    taxId?: string | null;
    legalName?: string | null;
  } | null>(null);

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const getStatusBadgeVariant = (variant: 'success' | 'warning' | 'danger' | 'neutral') => {
    switch (variant) {
      case 'success':
        return 'positive' as const;
      case 'warning':
        return 'warning' as const;
      case 'danger':
        return 'negative' as const;
      default:
        return 'neutral' as const;
    }
  };

  return (
    <div style={{ marginTop: `${spacing.lg}px` }} data-testid="annual-irpf-support-report">
      {/* 1. Header Toolbar */}
      <Card style={{ marginBottom: `${spacing.md}px` }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.md}px`,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
              <h3
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  margin: 0,
                }}
              >
                Relatório de Apoio ao IRPF
              </h3>
              {viewModel && (
                <Badge
                  variant={getStatusBadgeVariant(viewModel.overallStatusVariant)}
                  data-testid="irpf-report-status-badge"
                >
                  {viewModel.overallStatusLabel}
                </Badge>
              )}
            </div>
            <p
              style={{
                fontSize: '0.8125rem',
                color: colors.textSecondary,
                margin: '4px 0 0 0',
              }}
            >
              Documento de suporte e conferência baseado no replay temporal e regras determinísticas do Atlas.
            </p>
          </div>

          {/* Action Toolbar: Print & Year Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.md}px`, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handlePrint}
              data-testid="irpf-print-button"
              title="Imprimir ou salvar em PDF (Ctrl+P)"
              aria-label="Imprimir relatório de apoio ou salvar como PDF"
              disabled={isLoading || isError || !viewModel}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: `${borderRadius.sm}px`,
                border: `1px solid ${colors.accent}`,
                background: `${colors.accent}15`,
                color: colors.accent,
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: isLoading || isError || !viewModel ? 'not-allowed' : 'pointer',
                opacity: isLoading || isError || !viewModel ? 0.5 : 1,
                transition: 'all 0.15s ease-in-out',
              }}
            >
              <span>🖨️</span>
              <span>Imprimir / Salvar em PDF</span>
              <kbd
                style={{
                  fontSize: '0.6875rem',
                  padding: '2px 5px',
                  borderRadius: '4px',
                  background: `${colors.accent}30`,
                  color: colors.textPrimary,
                  border: `1px solid ${colors.accent}50`,
                }}
              >
                Ctrl+P
              </kbd>
            </button>

            {/* Year Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
              <label
                htmlFor="irpf-support-year-select"
                style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textSecondary }}
              >
                Ano-base:
              </label>
              <select
                id="irpf-support-year-select"
                value={calendarYear}
                onChange={(e) => onYearChange(Number(e.target.value))}
                data-testid="irpf-support-year-select"
                style={{
                  padding: '6px 12px',
                  borderRadius: `${borderRadius.sm}px`,
                  border: `1px solid ${colors.border}`,
                  background: colors.surface,
                  color: colors.textPrimary,
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {[2023, 2024, 2025, 2026, 2027].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} (Exercício {yr + 1})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Print-Only Header Summary (Visible exclusively in @media print) */}
        {viewModel && (
          <div
            className="print-only"
            data-testid="irpf-print-header"
            style={{
              padding: '12px 0',
              borderBottom: '2px solid #111827',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h1 style={{ margin: 0, fontSize: '16pt', fontWeight: 800, color: '#111827' }}>
                  Project Atlas — Relatório de Apoio ao IRPF
                </h1>
                <div style={{ fontSize: '9pt', color: '#4B5563', marginTop: '4px' }}>
                  <strong>Ano-base:</strong> {viewModel.calendarYear} &nbsp;|&nbsp;{' '}
                  <strong>Exercício:</strong> {viewModel.declarationExercise} &nbsp;|&nbsp;{' '}
                  <strong>Status Fiscal:</strong> {viewModel.overallStatusLabel} (
                  {viewModel.isReadyForReporting ? 'Pronto para Declaração' : 'Requer Atenção / Dados Parciais'})
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '8pt', color: '#6B7280' }}>
                <div>Gerado em: {new Date(viewModel.generatedAt || Date.now()).toLocaleString('pt-BR')}</div>
                <div>Regras: v{viewModel.reportingRuleVersion}</div>
              </div>
            </div>

            {/* Print Metric Badges */}
            <div
              style={{
                display: 'flex',
                gap: '16px',
                marginTop: '10px',
                paddingTop: '8px',
                borderTop: '1px solid #E5E7EB',
                fontSize: '8.5pt',
              }}
            >
              <div>
                <strong>Total de Itens Declaráveis:</strong> {viewModel.totalItemCount}
              </div>
              <div>
                <strong>Itens com Pendências:</strong> {viewModel.totalBlockedCount}
              </div>
              <div>
                <strong>Integridade:</strong>{' '}
                {viewModel.isReadyForReporting ? 'COMPLETO' : 'PARCIAL — DADOS PENDENTES'}
              </div>
            </div>
          </div>
        )}

        {/* Legal Disclaimer Box */}
        <div
          data-testid="irpf-support-disclaimer"
          style={{
            marginTop: `${spacing.md}px`,
            padding: '10px 14px',
            borderRadius: `${borderRadius.sm}px`,
            backgroundColor: `${colors.accent}10`,
            border: `1px solid ${colors.accent}30`,
            fontSize: '0.8125rem',
            color: colors.textSecondary,
            lineHeight: 1.45,
          }}
        >
          <strong style={{ color: colors.textPrimary }}>Aviso Legal: </strong>
          Documento de suporte e conferência. Não substitui a declaração oficial nem a conferência profissional das informações fiscais. O Atlas não realiza a transmissão para a Receita Federal.
        </div>

        {/* Partial Completeness Warning Banner */}
        {viewModel && !viewModel.isReadyForReporting && (
          <div
            data-testid="irpf-support-partial-banner"
            style={{
              marginTop: `${spacing.sm}px`,
              padding: '10px 14px',
              borderRadius: `${borderRadius.sm}px`,
              backgroundColor: `${colors.warning}15`,
              border: `1px solid ${colors.warning}50`,
              color: colors.warning,
              fontSize: '0.8125rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>⚠️</span>
            <span>
              <strong>Relatório Parcial: </strong>
              Existem dados históricos pendentes de conferência, custos de aquisição desconhecidos ou identidades fiscais não localizadas. Verifique os avisos individuais.
            </span>
          </div>
        )}
      </Card>

      {/* 2. Loading State */}
      {isLoading && (
        <Card data-testid="irpf-support-loading">
          <Skeleton height={260} />
        </Card>
      )}

      {/* 3. Error State */}
      {isError && (
        <ErrorState
          title="Falha ao carregar relatório de apoio IRPF"
          message={error?.message || 'Não foi possível recuperar os dados fiscais anuais.'}
          onRetry={onRetry}
        />
      )}

      {/* 4. Loaded State Content */}
      {!isLoading && !isError && viewModel && (
        <>
          {/* Section Filter Pills */}
          <div
            style={{
              display: 'flex',
              gap: `${spacing.xs}px`,
              marginBottom: `${spacing.md}px`,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              data-testid="filter-section-ALL"
              onClick={() => setSelectedSection('ALL')}
              style={{
                padding: '6px 14px',
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${selectedSection === 'ALL' ? colors.accent : colors.border}`,
                backgroundColor: selectedSection === 'ALL' ? `${colors.accent}15` : colors.surface,
                color: selectedSection === 'ALL' ? colors.accent : colors.textPrimary,
                fontWeight: selectedSection === 'ALL' ? 700 : 500,
                fontSize: '0.8125rem',
                cursor: 'pointer',
              }}
            >
              Todas as Seções ({viewModel.totalItemCount})
            </button>
            {viewModel.sections.map((sec) => (
              <button
                key={sec.section}
                type="button"
                data-testid={`filter-section-${sec.section}`}
                onClick={() => setSelectedSection(sec.section)}
                style={{
                  padding: '6px 14px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${selectedSection === sec.section ? colors.accent : colors.border}`,
                  backgroundColor: selectedSection === sec.section ? `${colors.accent}15` : colors.surface,
                  color: selectedSection === sec.section ? colors.accent : colors.textPrimary,
                  fontWeight: selectedSection === sec.section ? 700 : 500,
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>{sec.title}</span>
                <span
                  style={{
                    fontSize: '0.6875rem',
                    padding: '1px 6px',
                    borderRadius: '10px',
                    backgroundColor: colors.surfaceElevated,
                  }}
                >
                  {sec.itemCount}
                </span>
              </button>
            ))}
          </div>

          {/* Sections List */}
          {viewModel.sections.map((sec) => {
            const isVisibleOnScreen = selectedSection === 'ALL' || selectedSection === sec.section;
            return (
              <div
                key={sec.section}
                className={`irpf-print-section ${isVisibleOnScreen ? '' : 'no-screen-display'}`}
                style={{ display: isVisibleOnScreen ? 'block' : 'none' }}
              >
                <Card
                  data-testid={`irpf-section-card-${sec.section}`}
                  style={{ marginBottom: `${spacing.md}px` }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: `${spacing.sm}px`,
                      flexWrap: 'wrap',
                      gap: `${spacing.sm}px`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
                        {sec.title}
                      </h4>
                      <Badge variant={getStatusBadgeVariant(sec.statusVariant)}>
                        {sec.statusLabel}
                      </Badge>
                    </div>
                    <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                      {sec.itemCount} {sec.itemCount === 1 ? 'item' : 'itens'}
                    </span>
                  </div>

                  {/* Section Empty State */}
                  {sec.items.length === 0 ? (
                    <EmptyState
                      title={`Nenhum lançamento em ${sec.title}`}
                      description={`Não há dados apurados para esta ficha no ano-base ${calendarYear}.`}
                    />
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: '0.8125rem',
                          textAlign: 'left',
                        }}
                        data-testid={`table-${sec.section}`}
                      >
                        <thead>
                          <tr style={{ borderBottom: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                            <th style={{ padding: '8px 10px', fontWeight: 600 }}>Item / Código</th>
                            <th style={{ padding: '8px 10px', fontWeight: 600 }}>Descrição / Fonte Pagadora</th>
                            {sec.section === 'BENS_E_DIREITOS' ? (
                              <>
                                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Qtd em 31/12</th>
                                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Custo Histórico em 31/12</th>
                              </>
                            ) : (
                              <>
                                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Valor Bruto</th>
                                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>IR Retido</th>
                                <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Valor Líquido</th>
                              </>
                            )}
                            <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'center' }}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sec.items.map((item) => (
                            <tr
                              key={item.reportingItemId}
                              data-testid={`row-${item.reportingItemId}`}
                              style={{
                                borderBottom: `1px solid ${colors.border}30`,
                                backgroundColor: item.isBlocked ? `${colors.negative}08` : 'transparent',
                              }}
                            >
                              <td style={{ padding: '8px 10px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                <div style={{ fontWeight: 700, color: colors.textPrimary }}>
                                  {item.ticker || item.officialMappingCode || '—'}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                                  Cód. {item.officialMappingCode}
                                </div>
                              </td>

                              <td style={{ padding: '8px 10px', verticalAlign: 'middle' }}>
                                <div style={{ color: colors.textPrimary }}>
                                  {item.description || item.payerName || '—'}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                                  CNPJ/Fonte: {formatCnpj(item.payerId)}
                                </div>
                                {item.blockingReasons.length > 0 && (
                                  <div style={{ fontSize: '0.75rem', color: colors.negative, marginTop: '2px' }}>
                                    ⚠️ {item.blockingReasons.join(', ')}
                                  </div>
                                )}
                                {item.assetId && (
                                  <div style={{ marginTop: '4px' }}>
                                    <button
                                      type="button"
                                      data-testid={`edit-fiscal-identity-${item.reportingItemId}`}
                                      onClick={() =>
                                        setOverrideModalItem({
                                          assetId: item.assetId!,
                                          ticker: item.ticker || '—',
                                          taxId: item.payerId,
                                          legalName: item.payerName,
                                        })
                                      }
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '2px 8px',
                                        borderRadius: `${borderRadius.sm}px`,
                                        border: `1px solid ${item.isBlocked ? colors.negative : colors.border}`,
                                        backgroundColor: item.isBlocked ? `${colors.negative}12` : colors.surfaceElevated,
                                        color: item.isBlocked ? colors.negative : colors.textPrimary,
                                        fontSize: '0.6875rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <span>{item.isBlocked ? '🔧 Corrigir CNPJ' : '✏️ Editar Dados Fiscais'}</span>
                                    </button>
                                  </div>
                                )}
                              </td>

                              {sec.section === 'BENS_E_DIREITOS' ? (
                                <>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle' }}>
                                    {item.closingQuantity || '—'}
                                  </td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle', fontWeight: 600 }}>
                                    {item.closingCostBasis ? formatCurrency(item.closingCostBasis) : '—'}
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle' }}>
                                    {item.grossAmount ? formatCurrency(item.grossAmount) : '—'}
                                  </td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle' }}>
                                    {item.withheldAmount ? formatCurrency(item.withheldAmount) : '—'}
                                  </td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle', fontWeight: 600 }}>
                                    {item.netAmount ? formatCurrency(item.netAmount) : '—'}
                                  </td>
                                </>
                              )}

                              <td style={{ padding: '8px 10px', textAlign: 'center', verticalAlign: 'middle' }}>
                                <Badge variant={item.isBlocked ? 'negative' : 'positive'}>
                                  {item.isBlocked ? 'Pendente' : 'Completo'}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </>
      )}

      {overrideModalItem && (
        <FiscalIdentityOverrideModal
          isOpen={Boolean(overrideModalItem)}
          onClose={() => setOverrideModalItem(null)}
          assetId={overrideModalItem.assetId}
          ticker={overrideModalItem.ticker}
          initialTaxId={overrideModalItem.taxId}
          initialLegalName={overrideModalItem.legalName}
          onSuccess={() => {
            setOverrideModalItem(null);
            onRetry?.();
          }}
        />
      )}
    </div>
  );
};
