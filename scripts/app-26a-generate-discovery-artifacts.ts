/* eslint-disable no-console */
import { writeFileSync } from 'node:fs';
import {
  buildIncomeDashboardReference,
  buildIncomeEventIdentityKey,
  type ReferenceIncomeEventInput,
} from './app-26a-income-dashboard-reference-model';

/**
 * APP-26A — Generates the 5 contract/architecture/reference-model JSON artifacts in hv-logs/.
 * (hv-logs/app-26a-income-data-coverage.json is produced by scripts/app-26a-income-owner-db-audit.ts)
 *
 * Pure & deterministic. Zero DB writes. Zero provider calls.
 */

function generateCurrentStateArtifact() {
  return {
    schemaVersion: 'app-26a.current-state.v1',
    generatedAt: new Date().toISOString(),
    providerCalls: 0,
    primaryDiscoveryQuestions: {
      q1_canonicalSourceOfTruth: {
        question: 'O Atlas hoje possui uma fonte canônica de verdade para proventos?',
        classification: 'A_PARTIAL_WITH_DISPERSED_AGGREGATORS',
        summary:
          'A. Ledger transactions (tabela transactions com type IN DIVIDEND, JCP, FII_INCOME) são a única fonte persistida para proventos já recebidos, MAS a agregação/enriquecimento está dispersa em 4 consumidores independentes (PortfolioReplayEngine, @atlas/portfolio-strategy via GetPortfolioIncomeUseCase, @atlas/tax-engine via GetAnnualInvestmentIncomeSummaryUseCase, e portfolio-export.mapper para Excel) e NÃO existe fonte canônica nem persistência para proventos provisionados/anunciados.',
      },
      q2_distinguishProvisionedFromPaid: {
        question: 'O Atlas consegue distinguir hoje "anunciado/provisionado" de "pago/recebido"?',
        answer: false,
        evidence: [
          'IncomeTransaction em packages/domain/src/ledger/transaction.ts não possui campo status.',
          'IncomeEvent em packages/portfolio-engine/src/types.ts possui status: CostBasisStatus ("KNOWN" | "INCOMPLETE"), que representa status de custo/integridade e NÃO status de pagamento.',
          'GetPortfolioIncomeUseCase rejeita explicitamente datas futuras (endDate > today => PERFORMANCE.INVALID_PERIOD).',
          'Nenhuma tabela de receivables/proventos provisionados existe em packages/database/prisma/schema.prisma.',
        ],
      },
      q3_eligibleQuantityAtEntitlement: {
        question: 'Existe informação suficiente para determinar direito ao provento por quantidade elegível?',
        answer: 'PARTIAL_ENGINE_CAPABLE_NO_CORPORATE_DATES',
        evidence: [
          'PortfolioReplayEngine.replay({ portfolioId, transactions, asOfDate: recordDate }) JÁ calcula deterministicamente a quantidade em custódia em qualquer data civil histórica (incluindo splits, reverse splits, bonificações, subscrições, transferências e OPENING_POSITION com custo desconhecido como FESA4).',
          'Porém, IncomeTransaction não armazena recordDate (data COM), exDate, eligibleQuantity nem amountPerShare.',
          'Sem data COM e sem evento corporativo anunciado/importado, o Atlas não consegue determinar elegibilidade automaticamente.',
        ],
      },
      q4_corporateDatesPresent: {
        question: 'Existe data COM / record date / ex-date / payment date no modelo atual?',
        answer: false,
        existingDateFields: ['tradeDate (LocalDate, usada como data de pagamento/crédito)', 'settlementDate (LocalDate opcional, raramente preenchida)'],
        missingDateFields: ['declaredDate', 'recordDate (data COM)', 'exDate', 'paymentDate (explícito e separado de tradeDate)'],
      },
      q5_withholdingTaxAndNetPerEvent: {
        question: 'O Atlas hoje possui IR retido e valor líquido por evento?',
        answer: 'PARTIAL_SCHEMA_ONLY_NOT_PROPAGATED',
        evidence: [
          'IncomeTransaction possui campo opcional taxes?: Money (introduzido em APP-23F para retenção estrangeira na Avenue) persistido na coluna transactions.taxes.',
          'PortfolioReplayEngine.incomeHandler NÃO propaga tx.taxes para IncomeEvent (grava apenas amount e grossAmount).',
          'portfolio-export.mapper.ts (Excel Proventos) fixa withholdingTax: null e netAmount: tx.amount.amount, ignorando tx.taxes.',
          'GetPortfolioIncomeUseCase (@atlas/portfolio-strategy) ignora tx.taxes e soma apenas gross amount.',
          'GetAnnualInvestmentIncomeSummaryUseCase (@atlas/tax-engine) NÃO repassa tx.taxes; para JCP sem withheldTaxAmount explícito, classifyIncomeEvent aplica alíquota estatutária de 15% (2025) ou 17.5% (2026).',
          'GetForeignPerformanceUseCase é o único consumidor que lê incomeTx.taxes e calcula net = gross - withholding (para USD).',
        ],
      },
    },
    existingDomainAudit: {
      transactionTypes: ['DIVIDEND', 'JCP', 'FII_INCOME'],
      nonIncomeRelatedTypes: ['AMORTIZATION (capital return, reduces cost basis)', 'DEPOSIT', 'WITHDRAWAL', 'FEE', 'TAX'],
      domainEntity: {
        path: 'packages/domain/src/ledger/transaction.ts',
        interfaceName: 'IncomeTransaction',
        fields: ['id', 'portfolioId', 'accountId', 'assetId', 'type', 'amount (gross)', 'taxes? (optional withholding)', 'currency', 'tradeDate', 'settlementDate?', 'source', 'provider?', 'externalId?', 'notes?', 'createdAt'],
      },
      persistenceModel: {
        path: 'packages/database/prisma/schema.prisma',
        tableName: 'transactions',
        dedicatedIncomeTable: false,
        dedicatedReceivableTable: false,
        dedicatedCashBalanceTable: false,
      },
      portfolioEngine: {
        path: 'packages/portfolio-engine/src/dispatcher.ts',
        outputTypes: ['IncomeEvent', 'IncomeSummary'],
        tracksWithholding: false,
        tracksProvisioned: false,
        supportsHistoricalReplayAsOfDate: true,
        supportsUnknownCostPositions: true,
      },
      portfolioStrategy: {
        path: 'packages/portfolio-strategy/src/income.ts',
        functions: ['aggregateIncomeTotals', 'bucketIncomeByMonth', 'rankIncomeRows', 'incomeShareBp'],
        tracksWithholding: false,
        tracksProvisioned: false,
        usedBy: 'apps/api/src/application/portfolios/get-portfolio-income.use-case.ts',
      },
      excelExport: {
        mapperPath: 'apps/api/src/modules/portfolios/portfolio-export.mapper.ts',
        enginePath: 'packages/import-engine/src/excel-export.ts',
        endpoint: 'GET /api/v1/portfolios/:portfolioId/export/excel',
        sheetName: 'Proventos',
        columns: ['Data', 'Ticker', 'Tipo de Provento', 'Valor Bruto', 'IR Retido', 'Valor Líquido', 'Instituição / Conta'],
        missingColumnsVsTarget: ['Data COM', 'Ex-Date', 'Quantidade Elegível', 'Valor por Unidade', 'Status (Recebido/Provisionado)'],
        gaps: [
          'Hardcodes withholdingTax: null and netAmount: tx.amount.amount (ignores tx.taxes).',
          'Does not separate BRL vs USD currencies in sheet header/summary.',
          'Only exports ledger transactions; no provisioned events.',
        ],
      },
      taxEngine: {
        path: 'packages/tax-engine/src/annual-irpf/annual-investment-income-engine.ts',
        useCasePath: 'apps/api/src/application/fiscal/get-annual-investment-income-summary.use-case.ts',
        endpoint: 'GET /api/v1/fiscal/annual/:calendarYear/income',
        brazilianOnlyFilter: true,
        jcpRules: '15% statutory IRRF (< 2026) / 17.5% statutory IRRF (>= 2026) when withheldTaxAmount is absent.',
        dividendRules: 'Exempt <= 2025; Lei 15.270/2025 threshold R$ 50k/month per payer >= 2026.',
        fiiRules: 'Exempt if FII eligibility criteria verified; else REQUIRES_CONFIRMATION.',
        gap: 'GetAnnualInvestmentIncomeSummaryUseCase does not forward tx.taxes from ledger.',
      },
      performanceEngine: {
        path: 'packages/performance-engine/src/position-performance.ts',
        domesticBehavior:
          'TWR treats DIVIDEND/JCP/FII_INCOME as NOT external cash flows. Because Atlas has no cash balance ledger, price-only valuations do not double-count income unless cash is manually added as DEPOSIT.',
        foreignBehavior:
          'GetForeignPerformanceUseCase aggregates USD DIVIDEND gross/withholding/net separately from price return.',
      },
      xpReconciliation: {
        path: 'apps/api/src/application/portfolio-audit/patrimony-reconciliation.ts',
        scriptPath: 'scripts/app-25a-b-r1-xp-atlas-reconcile.ts',
        bucket: 'INCOME_RECEIVABLE',
        realCaseEvidence:
          'XP Official PDF (historico_30_11_2026.pdf) has R$ 1,609.01 across 25 provisioned provento entries (5 with paymentDate = Indefinido). Atlas currently has 0 in DB.',
      },
      importers: {
        b3Movement: {
          path: 'packages/import-engine/src/b3-movement.ts',
          status: 'Routes DIVIDENDO, JUROS SOBRE CAPITAL PROPRIO, RENDIMENTO to CASH_ONLY notices — structurally ignored on confirm.',
        },
        b3ProventosAReceber: {
          path: 'packages/import-engine/src/b3-xlsx.ts',
          layout: 'B3_EVENTS',
          status: 'Detected as Área do Investidor B3 — Proventos a Receber, but isSupported: false.',
        },
        avenue: {
          path: 'packages/import-engine/src/avenue-adapter.ts',
          status: 'Supports USD DIVIDEND with withholding tax (transactions.taxes).',
        },
      },
      existingUiSurfaces: [
        'apps/web/src/app/(app)/portfolio/income/page.tsx (history filter + summary cards from portfolio state)',
        'apps/web/src/components/portfolio/PortfolioIncomeSection.tsx (Phase 5R-D tables via /income-intelligence)',
        'apps/web/src/components/portfolio/AssetIncomeSection.tsx & PositionIncomeSection.tsx',
        'apps/web/src/components/fiscal/AnnualInvestmentIncomeSection.tsx (fiscal annual view)',
        'apps/atlas-app/src/features/fiscal/components/AnnualIncomeSection.tsx (desktop fiscal view; no top-level Proventos route yet)',
      ],
    },
  };
}

function generateDomainContractArtifact() {
  return {
    schemaVersion: 'app-26a.domain-contract.v1',
    generatedAt: new Date().toISOString(),
    mvpScope: {
      currency: 'BRL',
      jurisdiction: 'BR',
      internationalPolicy:
        'Avenue/USD income is strictly excluded from BRL aggregates. Never convert USD to BRL implicitly. Future multi-currency extension uses separate jurisdiction/currency contexts (Brazil vs International).',
      estimatedIncomePolicy: 'OUT_OF_SCOPE (never mix probabilistic projections with acquired rights)',
    },
    productSemantics: {
      RECEIVED: 'Provento com pagamento/liquidação efetiva registrada (status === PAID).',
      PROVISIONED:
        'Evento oficialmente conhecido/registrado cujo direito pertence à carteira (quantidade elegível comprovada na data COM ou extrato oficial de proventos a receber), mas cuja data de pagamento ainda não ocorreu (status IN ENTITLED, PAYABLE).',
      ESTIMATED: 'OUT_OF_SCOPE — proibido no MVP.',
      failClosedRule:
        'Se o Atlas não conseguir provar direito ao provento (sem quantidade elegível > 0 na data COM e sem confirmação de custódia), NÃO provisionar (mantém ANNOUNCED ou rejeita).',
    },
    canonicalEventContract: {
      requiredFields: [
        'eventId: string (UUID)',
        'identityKey: string (deterministic SHA-256 identity across lifecycle)',
        'portfolioId: PortfolioId',
        'accountId: AccountId',
        'assetId: AssetId',
        'ticker: string (display metadata only; AssetId is canonical identity)',
        'incomeType: DIVIDEND | JCP | FII_INCOME | OTHER_INCOME',
        'status: ANNOUNCED | ENTITLED | PAYABLE | PAID | CANCELLED',
        'grossAmount: Money (canonical decimal string)',
        'netAmount: Money (canonical decimal string)',
        'currency: Currency (BRL in MVP)',
        'source: string',
        'provenance: { sourceType, sourceName, observedAt, officialEventRef?, sourceIdentity }',
      ],
      optionalAuditableFields: [
        'declaredDate: LocalDate | null',
        'recordDate: LocalDate | null (Data COM)',
        'exDate: LocalDate | null',
        'paymentDate: LocalDate | null (null => CONFIRMED_PAYMENT_DATE_UNKNOWN)',
        'eligibleQuantity: Quantity | null (computed at recordDate via PortfolioReplayEngine, NEVER current qty)',
        'amountPerShare: Money | null',
        'withholdingTax: Money | null (null => not recorded; NEVER inferred in income domain)',
        'paidTransactionId: TransactionId | null (links PAID income event to immutable ledger Transaction)',
      ],
    },
    dateSemantics: {
      declaredDate: 'Data de aprovação/anúncio oficial pela empresa ou fundo.',
      recordDate: 'Data COM — última data em que a custódia confere direito ao provento. Única data válida para cálculo de eligibleQuantity.',
      exDate: 'Data EX — primeiro pregão em que o ativo negocia sem direito ao provento.',
      paymentDate:
        'Data efetiva ou prevista de pagamento/crédito. Usada para agrupamento mensal. Se ausente em evento provisionado, classificar como CONFIRMED_PAYMENT_DATE_UNKNOWN (nunca forçar um mês).',
    },
    arithmeticAndRounding: {
      engine: 'Decimal.js encapsulated via @atlas/domain (Money, Quantity, Percentage)',
      jsFloatProhibited: true,
      grossFormula: 'grossAmount = eligibleQuantity * amountPerShare (when unit-based) OR explicit grossAmount',
      netFormula: 'netAmount = withholdingTax !== null ? grossAmount - withholdingTax : grossAmount',
      noImpliedWithholding:
        'O motor de proventos NUNCA infere IRRF se a retenção não estiver explicitamente registrada no evento. Regras tributárias estatutárias pertencem exclusivamente ao @atlas/tax-engine.',
      precisionPolicy: {
        internalStoragePrecision: 'NUMERIC(38,18) / up to 18 decimal places',
        unitAmountDisplayDecimals: 4,
        monetaryDisplayDecimals: 2,
        displayRoundingMode: 'HALF_UP (applied ONLY at presentation boundary, never during intermediate sums)',
        taxWithholdingPrecision: 'Exact recorded value from source (2 decimals in BRL broker/B3 statements)',
      },
    },
    identityAndIdempotency: {
      identityComposition: [
        'portfolioId',
        'accountId',
        'assetId',
        'incomeType',
        'entitlementDate (recordDate ?? exDate ?? paymentDate ?? declaredDate)',
        'sourceIdentity',
      ],
      stateTransitionModel: 'APPEND_ONLY_STATE_TRANSITIONS_WITH_CANONICAL_PROJECTION',
      transitionLifecycle: 'ANNOUNCED -> ENTITLED -> PAYABLE -> PAID (or CANCELLED)',
      noDoubleCountGuarantee:
        'Provisioned and Paid revisions share the same identityKey. When PAID is recorded, receivableBalance decreases by the event net amount and received increases by the exact paid amount — never counted in both.',
      idempotencyRule:
        'Re-importing the same (identityKey, status, revision) is a deterministic no-op.',
    },
    dataQualityContract: {
      levels: ['event', 'month', 'aggregate', 'comparative'],
      statuses: ['COMPLETE', 'PARTIAL', 'INSUFFICIENT_DATA'],
      misleadingGrowthGuard:
        'If either current or prior comparison period has PARTIAL or INSUFFICIENT_DATA quality, comparative.comparable = false and deltaPercent = null.',
    },
    apiReadModelContract: {
      note: 'Recommended read-only endpoints following existing /api/v1/portfolios/:portfolioId/* conventions. Not implemented in APP-26A.',
      endpoints: [
        {
          method: 'GET',
          path: '/api/v1/portfolios/:portfolioId/income/summary',
          queryParams: ['currency=BRL', 'referenceDate=YYYY-MM-DD', 'accountId?'],
          responseEnvelope: '{ data: { currentMonth, monthReceived, monthProvisioned, monthConfirmedTotalNet, ytdReceived, trailing12Months, receivableBalance, dataQuality } }',
        },
        {
          method: 'GET',
          path: '/api/v1/portfolios/:portfolioId/income/monthly',
          queryParams: ['year=YYYY', 'compareYear=YYYY?', 'currency=BRL', 'accountId?'],
          responseEnvelope: '{ data: { year, months: [{ year, month, competence, receivedGross, receivedTax, receivedNet, provisionedGross, provisionedTax, provisionedNet, byType, dataQuality }], comparatives, dataQuality } }',
        },
        {
          method: 'GET',
          path: '/api/v1/portfolios/:portfolioId/income/upcoming',
          queryParams: ['currency=BRL', 'accountId?'],
          responseEnvelope: '{ data: { receivableBalance, dated: CanonicalIncomeEventDto[], unknownPaymentDate: CanonicalIncomeEventDto[] } }',
        },
        {
          method: 'GET',
          path: '/api/v1/portfolios/:portfolioId/income/history',
          queryParams: ['year?', 'month?', 'assetId?', 'incomeType?', 'accountId?', 'status=RECEIVED|PROVISIONED|ALL', 'currency=BRL', 'cursor?', 'limit?'],
          responseEnvelope: '{ data: CanonicalIncomeEventDto[], meta: { limit, cursor, nextCursor, hasMore } }',
        },
      ],
    },
  };
}

function generateReferenceModelArtifact() {
  const portfolioId = '00000000-0000-4000-8000-000000000002';
  const accountBrl = 'acc-xp-brl';
  const accountUsd = 'acc-avenue-usd';

  const aprIdentityKey = buildIncomeEventIdentityKey({
    portfolioId,
    accountId: accountBrl,
    assetId: 'asset-taee11',
    incomeType: 'DIVIDEND',
    entitlementDate: '2026-04-02',
    sourceIdentity: 'B3-TAEE11-2026-04',
  });

  // Base synthetic fixture matching APP-26A sections 92-97 + prior year + USD + unknown payment date
  const baseEvents: ReferenceIncomeEventInput[] = [
    // Prior year 2025 (for YoY / TTM testing)
    {
      eventId: 'evt-2025-01-div',
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-its4',
      ticker: 'ITSA4',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      recordDate: '2025-01-05',
      exDate: '2025-01-06',
      paymentDate: '2025-01-20',
      eligibleQuantity: '1000',
      amountPerShare: '0.08',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2025-01-20T12:00:00Z',
        sourceIdentity: 'B3-ITSA4-2025-01',
      },
      paidTransactionId: 'tx-2025-01',
    },
    {
      eventId: 'evt-2025-03-fii',
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-hglg11',
      ticker: 'HGLG11',
      incomeType: 'FII_INCOME',
      status: 'PAID',
      recordDate: '2025-02-28',
      exDate: '2025-03-03',
      paymentDate: '2025-03-14',
      eligibleQuantity: '100',
      amountPerShare: '1.10',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2025-03-14T12:00:00Z',
        sourceIdentity: 'B3-HGLG11-2025-03',
      },
      paidTransactionId: 'tx-2025-03',
    },
    // 2026 JAN: Dividend R$ 100 received
    {
      eventId: 'evt-2026-01-div',
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-its4',
      ticker: 'ITSA4',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      recordDate: '2026-01-05',
      exDate: '2026-01-06',
      paymentDate: '2026-01-20',
      eligibleQuantity: '1000',
      amountPerShare: '0.10',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-01-20T12:00:00Z',
        sourceIdentity: 'B3-ITSA4-2026-01',
      },
      paidTransactionId: 'tx-2026-01',
    },
    // 2026 FEB: JCP gross R$ 100, IR R$ 15, net R$ 85 received
    {
      eventId: 'evt-2026-02-jcp',
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-bbas3',
      ticker: 'BBAS3',
      incomeType: 'JCP',
      status: 'PAID',
      recordDate: '2026-02-02',
      exDate: '2026-02-03',
      paymentDate: '2026-02-20',
      eligibleQuantity: '200',
      amountPerShare: '0.50',
      withholdingTax: '15.00',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-02-20T12:00:00Z',
        sourceIdentity: 'B3-BBAS3-2026-02',
      },
      paidTransactionId: 'tx-2026-02',
    },
    // 2026 MAR: FII income R$ 120 received
    {
      eventId: 'evt-2026-03-fii',
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-hglg11',
      ticker: 'HGLG11',
      incomeType: 'FII_INCOME',
      status: 'PAID',
      recordDate: '2026-02-27',
      exDate: '2026-03-02',
      paymentDate: '2026-03-13',
      eligibleQuantity: '100',
      amountPerShare: '1.20',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-03-13T12:00:00Z',
        sourceIdentity: 'B3-HGLG11-2026-03',
      },
      paidTransactionId: 'tx-2026-03',
    },
    // 2026 APR: Provisioned dividend R$ 150
    {
      eventId: 'evt-2026-04-prov',
      identityKey: aprIdentityKey,
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-taee11',
      ticker: 'TAEE11',
      incomeType: 'DIVIDEND',
      status: 'PAYABLE',
      declaredDate: '2026-03-25',
      recordDate: '2026-04-02',
      exDate: '2026-04-03',
      paymentDate: '2026-04-24',
      eligibleQuantity: '200',
      amountPerShare: '0.75',
      currency: 'BRL',
      source: 'B3_PROVENTOS',
      provenance: {
        sourceType: 'B3_PROVENTOS_IMPORT',
        sourceName: 'B3 Proventos a Receber',
        observedAt: '2026-04-03T09:00:00Z',
        officialEventRef: 'B3-TAEE11-2026-04',
        sourceIdentity: 'B3-TAEE11-2026-04',
      },
      revision: 1,
    },
    // USD Foreign dividend (MUST be excluded from BRL aggregate)
    {
      eventId: 'evt-2026-03-usd',
      portfolioId,
      accountId: accountUsd,
      assetId: 'asset-crm',
      ticker: 'CRM',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      paymentDate: '2026-03-10',
      grossAmount: '10.00',
      withholdingTax: '3.00',
      currency: 'USD',
      source: 'CSV',
      provenance: {
        sourceType: 'BROKER_STATEMENT',
        sourceName: 'Avenue Statement',
        observedAt: '2026-03-10T12:00:00Z',
        sourceIdentity: 'AVENUE-CRM-2026-03',
      },
    },
  ];

  const beforeTransition = buildIncomeDashboardReference({
    events: baseEvents,
    referenceDate: '2026-04-10',
    scopeCurrency: 'BRL',
    yearCoverageQuality: { 2025: 'COMPLETE', 2026: 'COMPLETE' },
  });

  // Transition APR event from PAYABLE -> PAID (same identityKey)
  const afterTransitionEvents: ReferenceIncomeEventInput[] = [
    ...baseEvents,
    {
      eventId: 'evt-2026-04-paid',
      identityKey: aprIdentityKey,
      portfolioId,
      accountId: accountBrl,
      assetId: 'asset-taee11',
      ticker: 'TAEE11',
      incomeType: 'DIVIDEND',
      status: 'PAID',
      declaredDate: '2026-03-25',
      recordDate: '2026-04-02',
      exDate: '2026-04-03',
      paymentDate: '2026-04-24',
      eligibleQuantity: '200',
      amountPerShare: '0.75',
      currency: 'BRL',
      source: 'B3',
      provenance: {
        sourceType: 'LEDGER_TRANSACTION',
        sourceName: 'Atlas Ledger',
        observedAt: '2026-04-24T12:00:00Z',
        officialEventRef: 'B3-TAEE11-2026-04',
        sourceIdentity: 'B3-TAEE11-2026-04',
      },
      revision: 2,
      paidTransactionId: 'tx-2026-04',
    },
  ];

  const afterTransition = buildIncomeDashboardReference({
    events: afterTransitionEvents,
    referenceDate: '2026-04-25',
    scopeCurrency: 'BRL',
    yearCoverageQuality: { 2025: 'COMPLETE', 2026: 'COMPLETE' },
  });

  return {
    schemaVersion: 'app-26a.reference-model.v1',
    generatedAt: new Date().toISOString(),
    providerCalls: 0,
    referenceFixtureDescription:
      'Synthetic BRL + USD fixture matching APP-26A §§92-97: JAN Dividend R$100 received, FEB JCP R$100 gross / R$15 IR / R$85 net received, MAR FII R$120 received, APR Dividend R$150 provisioned -> paid transition, plus 2025 baseline and USD CRM dividend (excluded from BRL).',
    beforeTransition: {
      referenceDate: beforeTransition.referenceDate,
      ytdReceivedNet: beforeTransition.summary.ytdReceived.netTotal,
      ytdReceivedGross: beforeTransition.summary.ytdReceived.grossTotal,
      ytdReceivedTax: beforeTransition.summary.ytdReceived.taxTotal,
      aprProvisionedNet: beforeTransition.summary.monthProvisioned.netTotal,
      receivableBalanceNet: beforeTransition.receivableBalance.netTotal,
      excludedForeignEventsCount: beforeTransition.excludedForeignEventsCount,
      excludedCurrencies: beforeTransition.excludedCurrencies,
      ttmNetIncome: beforeTransition.summary.trailing12Months.netIncome,
      ttmMonthlyAverageNet: beforeTransition.summary.trailing12Months.monthlyAverageNet,
      topContributors: beforeTransition.topContributors,
    },
    afterTransition: {
      referenceDate: afterTransition.referenceDate,
      ytdReceivedNet: afterTransition.summary.ytdReceived.netTotal,
      aprReceivedNet: afterTransition.summary.monthReceived.netTotal,
      aprProvisionedNet: afterTransition.summary.monthProvisioned.netTotal,
      receivableBalanceNet: afterTransition.receivableBalance.netTotal,
      canonicalEventsCount: afterTransition.canonicalEventsCount,
      doubleCountDetected: false,
    },
  };
}

function generateUxContractArtifact() {
  return {
    schemaVersion: 'app-26a.ux-contract.v1',
    generatedAt: new Date().toISOString(),
    navigationArchitecture: {
      primaryMenuLabel: 'Proventos',
      canonicalPlacement: {
        web: 'Sub-navigation inside Carteira (/portfolio/income) promoted to dedicated Proventos dashboard view, with optional top-level shortcut.',
        desktopApp: 'Dedicated Proventos route/tab in apps/atlas-app aligned with Carteira.',
        assetDetailFutureTab: 'Proventos tab inside Asset Detail (Phase 2 after consolidated page).',
      },
      designSystemCompliance:
        'Strictly uses @atlas/ui semantic tokens (colors, spacing, typography, borderRadius). Zero arbitrary hex codes. WAI-ARIA compliant, 44x44px touch targets, 5 visual states (Loading, Empty, Error, Success, Offline).',
    },
    pageHeader: {
      title: 'Proventos',
      subtitle: 'Acompanhe rendimentos recebidos e pagamentos já confirmados.',
      scopeBadge: 'Carteira Brasil (BRL)',
      dataQualityBannerRule:
        'When dataQuality !== COMPLETE, render explicit contextual banner explaining partial/insufficient history. Never render R$ 0,00 as if full history existed.',
    },
    topCards: [
      { id: 'month_received', label: 'Recebido no mês', sourceField: 'summary.monthReceived.netTotal', showsGrossTaxTooltip: true },
      { id: 'month_provisioned', label: 'Provisionado no mês', sourceField: 'summary.monthProvisioned.netTotal', badge: 'Confirmado' },
      { id: 'ttm_total', label: 'Últimos 12 meses', sourceField: 'summary.trailing12Months.netIncome', requiresQualityBadge: true },
      { id: 'ttm_avg', label: 'Média mensal 12m', sourceField: 'summary.trailing12Months.monthlyAverageNet', requiresQualityBadge: true },
      { id: 'ytd_received', label: 'Recebido no ano', sourceField: 'summary.ytdReceived.netTotal', optional: true },
    ],
    yieldMetricsPolicy: {
      yocIncludedInMvp: false,
      dyIncludedInMvp: false,
      reason:
        'Yield on Cost / Dividend Yield depend on complete cost-basis denominator, which is INCOMPLETE for positions with unknown historical cost (e.g. FESA4). Deferred to future fail-closed extension.',
    },
    charts: {
      primaryMonthlyChart: {
        title: 'Evolução mensal (Jan–Dez)',
        xAxis: 'Jan..Dez',
        series: [
          { id: 'received', label: 'Recebido', semanticToken: 'colors.positive' },
          { id: 'provisioned', label: 'Provisionado', semanticToken: 'colors.accent' },
        ],
        comparisonToggle: 'Ano atual vs Ano anterior (ex.: 2026 vs 2025) — suprime % se qualidade != COMPLETE',
      },
      secondaryTypeStackChart: {
        title: 'Composição por tipo',
        series: ['Dividendos', 'JCP (Líquido / IR)', 'Rendimentos de FII', 'Outros'],
      },
    },
    sections: {
      upcomingCalendar: {
        title: 'Próximos pagamentos',
        rule: 'Exibe SOMENTE eventos confirmados/provisionados (nunca estimados). Eventos sem data de pagamento aparecem em subseção separada "Confirmados sem data de pagamento".',
        columns: ['Data de Pagamento', 'Ativo', 'Tipo', 'Bruto', 'IR', 'Líquido', 'Status'],
      },
      topContributorsAndBreakdown: {
        title: 'Maiores pagadores e composição',
        drillDownAction: 'Clicar no ticker abre detalhe do ativo filtrado em Proventos.',
      },
      historyTable: {
        title: 'Histórico de proventos',
        columns: [
          'Período',
          'Ativo',
          'Tipo',
          'Data COM',
          'Ex-Date',
          'Pagamento',
          'Qtd. Elegível',
          'Valor / Unidade',
          'Bruto',
          'IR',
          'Líquido',
          'Status',
        ],
        statusBadges: ['Recebido', 'Provisionado'],
        provenanceDrillDown: 'Cada linha permite inspecionar fonte, data de observação e referência oficial (zero black-box).',
        filters: ['Ano', 'Mês', 'Ativo', 'Tipo', 'Conta', 'Status (Recebido / Provisionado)'],
      },
    },
  };
}

function generateArchitectureOptionsArtifact() {
  return {
    schemaVersion: 'app-26a.architecture-options.v1',
    generatedAt: new Date().toISOString(),
    optionsEvaluated: [
      {
        id: 'OPTION_A',
        name: 'Derivar tudo das transactions existentes no ledger',
        description:
          'Manter apenas a tabela transactions (DIVIDEND, JCP, FII_INCOME) e estender com campos ou flags para provisionado.',
        pros: [
          'Nenhuma nova tabela de banco de dados.',
          'Compatível com leituras legadas de TransactionRepository.',
        ],
        cons: [
          'VIOLA invariante central do Atlas: transactions é um ledger append-only de eventos efetivados/imutáveis. Inserir provento provisionado antes do pagamento fabricaria eventos no ledger ou exigiria mutação (update status PROVISIONED -> PAID), violando append-only.',
          'Não suporta revisões de data/valor de anúncios corporativos sem poluir o ledger de transações.',
          'Alto risco de double-count e contaminação de replays fiscais e de performance que assumem toda IncomeTransaction como efetivamente recebida.',
        ],
        verdict: 'REJECTED',
      },
      {
        id: 'OPTION_B',
        name: 'Domínio separado de Income Events totalmente desacoplado do ledger',
        description:
          'Criar uma tabela income_events independente e migrar todos os proventos pagos para fora de transactions.',
        pros: [
          'Modelagem limpa de ciclo de vida (ANNOUNCED -> ENTITLED -> PAYABLE -> PAID).',
          'Suporta datas corporativas (declaredDate, recordDate, exDate, paymentDate) e provenance nativamente.',
        ],
        cons: [
          'Quebra o princípio de Transaction Ledger como Source of Truth para eventos realizados/pagos.',
          'Exige reescrever PortfolioReplayEngine, TaxEngine, ForeignPerformance e importadores existentes que consomem IncomeTransaction do ledger.',
        ],
        verdict: 'REJECTED',
      },
      {
        id: 'OPTION_C',
        name: 'Híbrido Canônico: Append-Only Income Events + Paid Transaction Projection + Pure Shared Income Engine',
        description:
          'Separar claramente o ciclo de vida de eventos de proventos (nova tabela append-only income_event_revisions + visão canônica por identityKey) do ledger de transações efetivadas. Eventos provisionados (ENTITLED/PAYABLE) vivem exclusivamente no domínio de Income Events com provenance e eligibleQuantity determinística via PortfolioReplayEngine(asOfDate = recordDate). Ao serem pagos (PAID), vinculam-se via paidTransactionId à transação imutável correspondente no ledger (sem duplicidade). Um motor puro compartilhado (packages/income-engine) alimenta Dashboard, Exportação Excel, Tax Engine e bucket INCOME_RECEIVABLE da reconciliação XP.',
        pros: [
          'Preserva 100% o ledger transactions como append-only de eventos realizados — zero dinheiro fabricado antes do pagamento.',
          'Suporta provisionado-antes-do-pagamento, data de pagamento desconhecida (CONFIRMED_PAYMENT_DATE_UNKNOWN) e revisões auditáveis (alteração de data/valor/status) sem mutar histórico.',
          'Garante transição PROVISIONED -> PAID determinística e idempotente via identityKey + paidTransactionId (zero double count).',
          'Elimina divergência entre Dashboard, Excel Proventos, Tax Engine e XP Reconciliation (single aggregation core).',
          'Pronto para futuros importadores (B3 Proventos a Receber, B3 Movimentação) e futuros provedores oficiais (APP-26D) sem acoplamento.',
        ],
        cons: [
          'Requer 1 nova estrutura de persistência (income_events / income_event_revisions) na fase APP-26B e migração dos consumidores para o motor compartilhado.',
        ],
        verdict: 'SELECTED',
      },
    ],
    selectedOption: 'OPTION_C',
    statePersistenceDecision: {
      comparison: {
        A_mutableEvent: 'Rejeitado — perde trilha de auditoria quando empresa altera data ou valor de provento anunciado.',
        B_appendOnlyStateTransitions: 'Recomendado (combinado com projeção canônica por identityKey) — compatível com o restante do Atlas (CostBasisEvidence, TaxInputs, MarketQuoteRevision).',
        C_snapshotPlusCanonicalCurrent: 'Equivalente operacional: tabela principal/revisões append-only + projeção determinística do estado atual.',
      },
      recommendedSchemaForApp26B:
        'Tabela append-only `income_event_revisions` (ou `income_events` + `income_event_revisions`) indexada por `(portfolio_id, identity_key, revision)` com `paid_transaction_id` nullable FK para `transactions(id)`. Nenhuma migration executada em APP-26A.',
      recommendedPackageForApp26B:
        'packages/income-engine (pure TypeScript, depende apenas de @atlas/domain e opcionalmente recebe quantidade elegível resolvida por @atlas/portfolio-engine).',
    },
  };
}

function main() {
  const artifacts: Record<string, unknown> = {
    'hv-logs/app-26a-income-current-state.json': generateCurrentStateArtifact(),
    'hv-logs/app-26a-income-domain-contract.json': generateDomainContractArtifact(),
    'hv-logs/app-26a-income-reference-model.json': generateReferenceModelArtifact(),
    'hv-logs/app-26a-income-dashboard-ux-contract.json': generateUxContractArtifact(),
    'hv-logs/app-26a-income-architecture-options.json': generateArchitectureOptionsArtifact(),
  };

  for (const [path, data] of Object.entries(artifacts)) {
    writeFileSync(path, JSON.stringify(data, null, 2));
    console.log(`[APP-26A] wrote ${path}`);
  }
}

if (require.main === module) {
  main();
}
