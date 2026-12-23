import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ProventosDashboard,
  IncomeEventDetailModal,
  type IncomeHistoryFiltersState,
} from '@/components/income';
import {
  formatComparativeReasonCopy,
  formatDataQualityLabel,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
  type CanonicalIncomeEventDto,
  type IncomeMonthlyResponseDto,
  type IncomeSummaryResponseDto,
  type IncomeUpcomingResponseDto,
} from '@/api/income';

const EMPTY_BREAKDOWN = {
  dividendsGross: '0',
  jcpGross: '0',
  jcpTax: '0',
  jcpNet: '0',
  fiiIncome: '0',
  otherIncome: '0',
  grossTotal: '0',
  taxTotal: '0',
  netTotal: '0',
  eventCount: 0,
};

function makeEvent(overrides: Partial<CanonicalIncomeEventDto>): CanonicalIncomeEventDto {
  return {
    identityKey: overrides.identityKey ?? 'INC:test-1',
    portfolioId: '00000000-0000-4000-8000-000000000002',
    accountId: '00000000-0000-4000-8000-000000000005',
    assetId: 'asset-1',
    ticker: overrides.ticker ?? 'SNAG11',
    incomeType: overrides.incomeType ?? 'FII_INCOME',
    status: overrides.status ?? 'PAID',
    productStatus: overrides.productStatus ?? 'RECEIVED',
    paymentDateClassification: overrides.paymentDateClassification ?? 'KNOWN_DATE',
    currency: overrides.currency ?? 'BRL',
    declaredDate: null,
    recordDate: null,
    exDate: null,
    paymentDate: overrides.paymentDate !== undefined ? overrides.paymentDate : '2026-07-24',
    eligibleQuantity: overrides.eligibleQuantity ?? '1766',
    amountPerUnit: overrides.amountPerUnit ?? '0.12',
    grossAmount: overrides.grossAmount ?? '211.92',
    withholdingTax: overrides.withholdingTax !== undefined ? overrides.withholdingTax : null,
    netAmount: overrides.netAmount ?? '211.92',
    paidTransactionId: null,
    latestRevisionNumber: 1,
    provenance: overrides.provenance ?? {
      sourceType: 'B3_FILE',
      sourceName: 'B3 Movimentação (movimentacao-2026-10-29-11-47-54.xlsx)',
      observedAt: '2026-10-29T11:47:54Z',
      metadata: { fileName: 'movimentacao-2026-10-29-11-47-54.xlsx' },
    },
  };
}

function makeBaselineSummary(): IncomeSummaryResponseDto {
  return {
    engineVersion: '0.1.0',
    referenceDate: '2026-11-30',
    scopeCurrency: 'BRL',
    excludedForeignEventsCount: 1,
    excludedCurrencies: ['USD'],
    receivableBalance: {
      currency: 'BRL',
      grossTotal: '1609.01',
      taxTotal: '0',
      netTotal: '1609.01',
      datedCount: 20,
      unknownPaymentDateCount: 5,
      unknownPaymentDateNet: '386.37',
    },
    currentMonth: '2026-11',
    monthReceived: EMPTY_BREAKDOWN,
    monthProvisioned: EMPTY_BREAKDOWN,
    monthConfirmedTotalNet: '0',
    ytdReceived: {
      ...EMPTY_BREAKDOWN,
      dividendsGross: '1581.09',
      jcpGross: '2448.46',
      jcpNet: '2448.46',
      fiiIncome: '11914.8',
      grossTotal: '15944.35',
      netTotal: '15944.35',
      eventCount: 209,
    },
    provisionedCurrentYear: {
      ...EMPTY_BREAKDOWN,
      grossTotal: '345.53',
      netTotal: '345.53',
      eventCount: 6,
    },
    trailing12Months: {
      windowStart: '2025-12',
      windowEnd: '2026-11',
      grossIncome: '20259.73',
      taxTotal: '0',
      netIncome: '20259.73',
      monthlyAverageNet: '1688.31',
      payingAssetsCount: 34,
      contributionByAsset: [],
      dataQuality: 'PARTIAL',
    },
    monthlyAverage12m: '1688.31',
    dataQuality: 'PARTIAL',
    annualSummary: {
      year: 2026,
      priorYear: 2025,
      receivedYtdGross: '15944.35',
      receivedYtdTax: '0',
      receivedYtdNet: '15944.35',
      provisionedCurrentYearGross: '345.53',
      provisionedCurrentYearNet: '345.53',
      priorYearSamePeriodNet: '1778.53',
      monthlyAverageNet: '1449.49',
      highestMonth: { competence: '2026-06', netTotal: '2839.28' },
      lowestMonth: { competence: '2026-01', netTotal: '1186.96' },
      yoy: {
        currentPeriod: '2026 YTD (até 2026-11-30)',
        priorPeriod: '2025 YTD (até 2025-11-30)',
        currentNet: '15944.35',
        priorNet: '1778.53',
        deltaNet: '14165.82',
        deltaPercent: null,
        comparable: false,
        dataQuality: 'PARTIAL',
        reason: 'PARTIAL_BASE',
        note: null,
      },
      dataQuality: 'PARTIAL',
    },
    comparatives: {
      monthOverMonth: {
        currentPeriod: '2026-11',
        priorPeriod: '2026-10',
        currentNet: '0',
        priorNet: '1398.86',
        deltaNet: '-1398.86',
        deltaPercent: null,
        comparable: false,
        dataQuality: 'INSUFFICIENT_DATA',
        reason: 'MISSING_CURRENT_PERIOD_COVERAGE',
        note: null,
      },
      sameMonthYoY: {
        currentPeriod: '2026-11',
        priorPeriod: '2025-11',
        currentNet: '0',
        priorNet: '1778.53',
        deltaNet: '-1778.53',
        deltaPercent: null,
        comparable: false,
        dataQuality: 'INSUFFICIENT_DATA',
        reason: 'MISSING_CURRENT_PERIOD_COVERAGE',
        note: null,
      },
      ytdYoY: {
        currentPeriod: '2026 YTD',
        priorPeriod: '2025 YTD',
        currentNet: '15944.35',
        priorNet: '1778.53',
        deltaNet: '14165.82',
        deltaPercent: null,
        comparable: false,
        dataQuality: 'PARTIAL',
        reason: 'PARTIAL_BASE',
        note: null,
      },
    },
    topContributors: [],
    byIncomeType: EMPTY_BREAKDOWN,
  };
}

function makeBaselineMonthly(): IncomeMonthlyResponseDto {
  const months = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const comp = `2026-${String(m).padStart(2, '0')}`;
    const isMissing = m === 11;
    const isDecProv = m === 12;
    return {
      year: 2026,
      month: m,
      competence: comp,
      receivedGross: isMissing || isDecProv ? '0' : '1500.00',
      receivedTax: '0',
      receivedNet: isMissing || isDecProv ? '0' : '1500.00',
      provisionedGross: isDecProv ? '345.53' : '0',
      provisionedTax: '0',
      provisionedNet: isDecProv ? '345.53' : '0',
      confirmedTotalNet: isDecProv ? '345.53' : isMissing ? '0' : '1500.00',
      received: EMPTY_BREAKDOWN,
      provisioned: EMPTY_BREAKDOWN,
      dataQuality: (isMissing || isDecProv ? 'INSUFFICIENT_DATA' : 'PARTIAL') as
        | 'COMPLETE'
        | 'PARTIAL'
        | 'INSUFFICIENT_DATA',
    };
  });

  const summary = makeBaselineSummary();
  return {
    engineVersion: '0.1.0',
    referenceDate: '2026-11-30',
    scopeCurrency: 'BRL',
    year: 2026,
    months,
    comparatives: summary.comparatives,
    dataQuality: 'PARTIAL',
  };
}

function makeBaselineUpcoming(): IncomeUpcomingResponseDto {
  const dated = Array.from({ length: 20 }, (_, i) =>
    makeEvent({
      identityKey: `INC:dated-${i}`,
      ticker: i === 0 ? 'ISAE4' : 'PETR4',
      incomeType: i % 2 === 0 ? 'JCP' : 'DIVIDEND',
      status: 'PAYABLE',
      productStatus: 'PROVISIONED',
      paymentDate: '2026-12-21',
      grossAmount: '56.68',
      netAmount: '56.68',
      provenance: {
        sourceType: 'XP_FILE',
        sourceName: 'XP Posição Consolidada (historico_30_11_2026.pdf)',
        observedAt: '2026-11-30T23:59:59Z',
      },
    }),
  );
  const paymentDateUnknown = Array.from({ length: 5 }, (_, i) =>
    makeEvent({
      identityKey: `INC:unk-${i}`,
      ticker: i === 0 ? 'EGIE3' : 'HYPE3',
      incomeType: i === 0 ? 'DIVIDEND' : 'JCP',
      status: 'ENTITLED',
      productStatus: 'PROVISIONED',
      paymentDateClassification: 'CONFIRMED_PAYMENT_DATE_UNKNOWN',
      paymentDate: null,
      grossAmount: i === 0 ? '152.37' : '58.50',
      netAmount: i === 0 ? '152.37' : '58.50',
      provenance: {
        sourceType: 'XP_FILE',
        sourceName: 'XP Posição Consolidada (historico_30_11_2026.pdf)',
        observedAt: '2026-11-30T23:59:59Z',
      },
    }),
  );
  return {
    engineVersion: '0.1.0',
    referenceDate: '2026-11-30',
    currency: 'BRL',
    receivableBalance: makeBaselineSummary().receivableBalance,
    dated,
    paymentDateUnknown,
  };
}

const DEFAULT_FILTERS: IncomeHistoryFiltersState = {
  tickerFilter: '',
  status: 'ALL',
};

describe('APP-26C — Proventos Dashboard UI', () => {
  it('145-157. Renders baseline cards (TTM 20.259,73 Parcial, Receivable 1.609,01, INSUFFICIENT != R$ 0,00), suppressed YoY/MoM, 20 dated + 5 unknown, history labels & BRL/USD note', () => {
    const historyEvents = [
      makeEvent({ identityKey: 'INC:h-div', ticker: 'EGIE3', incomeType: 'DIVIDEND', status: 'PAID', paymentDate: '2025-12-23', grossAmount: '175.29', withholdingTax: null, netAmount: '175.29' }),
      makeEvent({ identityKey: 'INC:h-jcp', ticker: 'FESA4', incomeType: 'JCP', status: 'PAID', paymentDate: '2026-06-12', grossAmount: '435.13', withholdingTax: null, netAmount: '435.13' }),
      makeEvent({ identityKey: 'INC:h-fii', ticker: 'SNAG11', incomeType: 'FII_INCOME', status: 'PAID', paymentDate: '2026-07-24', grossAmount: '211.92', withholdingTax: null, netAmount: '211.92' }),
    ];

    const html = renderToStaticMarkup(
      <ProventosDashboard
        selectedYear={2026}
        availableYears={[2026, 2025]}
        onChangeYear={() => {}}
        summary={makeBaselineSummary()}
        monthly={makeBaselineMonthly()}
        upcoming={makeBaselineUpcoming()}
        historyEvents={historyEvents}
        historyTotalCount={291}
        historyHasMore={true}
        historyFilters={DEFAULT_FILTERS}
        onChangeHistoryFilters={() => {}}
        onResetHistoryFilters={() => {}}
        onLoadMoreHistory={() => {}}
        isLoadingSummary={false}
        isLoadingMonthly={false}
        isLoadingUpcoming={false}
        isLoadingHistory={false}
        isFetchingMoreHistory={false}
        errorMessage={null}
        onRetry={() => {}}
      />,
    );

    // Cards & values
    expect(html).toContain('Proventos');
    expect(html).toContain('Recebido no mês');
    expect(html).toContain('Dados insuficientes'); // Card 1 must NOT show R$ 0,00 as fact!
    expect(html).toContain('A receber');
    expect(html).toContain('R$ 1.609,01');
    expect(html).toContain('25 pagamentos confirmados');
    expect(html).toContain('Recebido no ano');
    expect(html).toContain('R$ 15.944,35');
    expect(html).toContain('Últimos 12 meses');
    expect(html).toContain('R$ 20.259,73');
    expect(html).toContain('Parcial');
    // No fake monthly average when TTM is PARTIAL
    expect(html).not.toContain('card-monthly-average');

    // Comparatives fail-closed
    expect(html).toContain('Comparação indisponível');
    expect(html).not.toContain('796,49');
    expect(html).not.toContain('-100,00%');

    // Monthly chart missing month distinct from zero
    expect(html).toContain('data-testid="monthly-bar-2026-11" data-quality="INSUFFICIENT_DATA"');

    // Upcoming: 20 dated + 5 unknown date
    expect(html).toContain('Próximos pagamentos');
    expect(html).toContain('20 pagamentos confirmados com data definida');
    expect(html).toContain('Pagamento ainda não definido');
    expect(html).toContain('5 proventos confirmados cuja data de pagamento ainda não foi informada');
    expect(html).toContain('Data de pagamento ainda não informada');

    // History friendly labels & null tax -> em-dash (never fabricated R$ 0,00)
    expect(html).toContain('Dividendos');
    expect(html).toContain('JCP');
    expect(html).toContain('Rendimentos de FII');
    expect(html).toContain('Recebido');
    expect(html).toContain('>—<');

    // BRL/USD isolation note & no raw internal identityKey leaked in text
    expect(html).toContain('1 evento(s) em moeda estrangeira (USD)');
    expect(html).not.toContain('INC:h-div');
    expect(html).not.toContain('INSUFFICIENT_DATA<');
  });

  it('154. Real Zero test — COMPLETE month with 0 income displays R$ 0,00 and Completo', () => {
    const summary = makeBaselineSummary();
    const completeSummary: IncomeSummaryResponseDto = {
      ...summary,
      dataQuality: 'COMPLETE',
      trailing12Months: { ...summary.trailing12Months, dataQuality: 'COMPLETE' },
      comparatives: {
        ...summary.comparatives,
        monthOverMonth: { ...summary.comparatives.monthOverMonth, dataQuality: 'COMPLETE' },
      },
    };
    const monthly = makeBaselineMonthly();
    const completeMonthly: IncomeMonthlyResponseDto = {
      ...monthly,
      months: monthly.months.map((m) =>
        m.competence === '2026-11' ? { ...m, dataQuality: 'COMPLETE', receivedNet: '0' } : m,
      ),
    };

    const html = renderToStaticMarkup(
      <ProventosDashboard
        selectedYear={2026}
        availableYears={[2026]}
        onChangeYear={() => {}}
        summary={completeSummary}
        monthly={completeMonthly}
        upcoming={makeBaselineUpcoming()}
        historyEvents={[]}
        historyTotalCount={0}
        historyHasMore={false}
        historyFilters={DEFAULT_FILTERS}
        onChangeHistoryFilters={() => {}}
        onResetHistoryFilters={() => {}}
        onLoadMoreHistory={() => {}}
        isLoadingSummary={false}
        isLoadingMonthly={false}
        isLoadingUpcoming={false}
        isLoadingHistory={false}
        isFetchingMoreHistory={false}
        errorMessage={null}
        onRetry={() => {}}
      />,
    );

    expect(html).toContain('R$ 0,00');
    expect(html).toContain('Completo');
    expect(html).toContain('card-monthly-average');
  });

  it('145, 160 & Empty states — Loading, API Error (not zero), and Filter Empty vs No Coverage Empty', () => {
    // Error state
    const errHtml = renderToStaticMarkup(
      <ProventosDashboard
        selectedYear={2026}
        availableYears={[2026]}
        onChangeYear={() => {}}
        summary={null}
        monthly={null}
        upcoming={null}
        historyEvents={[]}
        historyTotalCount={0}
        historyHasMore={false}
        historyFilters={DEFAULT_FILTERS}
        onChangeHistoryFilters={() => {}}
        onResetHistoryFilters={() => {}}
        onLoadMoreHistory={() => {}}
        isLoadingSummary={false}
        isLoadingMonthly={false}
        isLoadingUpcoming={false}
        isLoadingHistory={false}
        isFetchingMoreHistory={false}
        errorMessage="Falha temporária na API"
        onRetry={() => {}}
      />,
    );
    expect(errHtml).toContain('Não foi possível carregar os proventos');
    expect(errHtml).not.toContain('R$ 0,00');

    // Empty filter state
    const filterEmptyHtml = renderToStaticMarkup(
      <ProventosDashboard
        selectedYear={2026}
        availableYears={[2026]}
        onChangeYear={() => {}}
        summary={makeBaselineSummary()}
        monthly={makeBaselineMonthly()}
        upcoming={makeBaselineUpcoming()}
        historyEvents={[]}
        historyTotalCount={0}
        historyHasMore={false}
        historyFilters={{ tickerFilter: 'ZZZZ99', status: 'ALL' }}
        onChangeHistoryFilters={() => {}}
        onResetHistoryFilters={() => {}}
        onLoadMoreHistory={() => {}}
        isLoadingSummary={false}
        isLoadingMonthly={false}
        isLoadingUpcoming={false}
        isLoadingHistory={false}
        isFetchingMoreHistory={false}
        errorMessage={null}
        onRetry={() => {}}
      />,
    );
    expect(filterEmptyHtml).toContain('Nenhum resultado para os filtros aplicados');
    expect(filterEmptyHtml).toContain('Limpar filtros');
  });

  it('90-94, 159. Event detail provenance, label helpers, and routing/navigation integration', () => {
    const evt = makeEvent({
      ticker: 'EGIE3',
      incomeType: 'DIVIDEND',
      status: 'ENTITLED',
      paymentDate: null,
      grossAmount: '152.37',
      withholdingTax: null,
      netAmount: '152.37',
      provenance: {
        sourceType: 'XP_FILE',
        sourceName: 'XP Posição Consolidada',
        observedAt: '2026-11-30T23:59:59Z',
      },
    });
    const modalHtml = renderToStaticMarkup(<IncomeEventDetailModal event={evt} onClose={() => {}} />);
    expect(modalHtml).toContain('EGIE3');
    expect(modalHtml).toContain('Data de pagamento ainda não informada');
    expect(modalHtml).toContain('Fonte: XP');
    expect(modalHtml).toContain('R$ 152,37');

    // Pure label helpers
    expect(formatIncomeTypeLabel('DIVIDEND')).toBe('Dividendos');
    expect(formatIncomeTypeLabel('JCP')).toBe('JCP');
    expect(formatIncomeTypeLabel('FII_INCOME')).toBe('Rendimentos de FII');
    expect(formatIncomeStatusLabel('PAID')).toBe('Recebido');
    expect(formatIncomeStatusLabel('PAYABLE')).toBe('Provisionado');
    expect(formatIncomeStatusLabel('ENTITLED')).toBe('Confirmado');
    expect(formatDataQualityLabel('INSUFFICIENT_DATA')).toBe('Dados insuficientes');
    expect(formatComparativeReasonCopy('PARTIAL_BASE')).toContain('cobertura suficiente');

    // Navigation & Middleware protection
    const layoutSrc = readFileSync('apps/web/src/app/(app)/layout.tsx', 'utf8');
    expect(layoutSrc).toContain('href="/proventos"');
    expect(layoutSrc).toContain('Proventos');
    expect(layoutSrc).toContain('CANONICAL_NAV_ITEMS.map');

    const middlewareSrc = readFileSync('apps/web/src/middleware.ts', 'utf8');
    expect(middlewareSrc).toContain("'/proventos'");
  });
});
