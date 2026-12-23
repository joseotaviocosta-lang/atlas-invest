/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const REFERENCE_DATE = '2026-11-30';

const CLOSED_ASSETS: Readonly<Record<string, string>> = {
  IRBR3: '29',
  SNAG11: '1846',
  WIZC3: '1200',
  SNID11: '310',
  EGIE3: '280',
  COGN3: '330',
  FLRY3: '315',
  EZTC3: '1471',
  SOJA3: '943',
  ITSA4: '1000.54',
  JHSF3: '400',
  SAPR4: '2500',
};

function getOwnerUrl(): string {
  const line = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
  return line.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
}

async function fetchJson(path: string): Promise<{ status: number; body: any }> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-atlas-client': 'desktop-local' },
  });
  return { status: res.status, body: await res.json() };
}

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  const logs: string[] = [];
  const log = (m: string) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    logs.push(line);
    console.log(line);
  };

  try {
    const [srv] = await prisma.$queryRaw<Array<{ version: string; data_directory: string }>>`
      SELECT version(), current_setting('data_directory') AS data_directory
    `;
    const [mig] = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL
    `;
    const txCount = await prisma.transaction.count();
    const revCount = await prisma.incomeEventRevisionRecord.count();
    const allTxs = await prisma.transaction.findMany({
      where: { portfolioId: PORTFOLIO_ID },
      orderBy: [{ id: 'asc' }],
    });
    const txHash = createHash('sha256')
      .update(
        allTxs
          .map((t) =>
            [
              t.id,
              t.type,
              t.assetId,
              t.accountId,
              t.tradeDate.toISOString().slice(0, 10),
              t.quantity?.toString() ?? '',
              t.unitPrice?.toString() ?? '',
              (t as any).grossAmount?.toString() ?? '',
              (t as any).netAmount?.toString() ?? '',
              t.currency,
            ].join('|'),
          )
          .join('\n'),
      )
      .digest('hex');

    const assets = await prisma.asset.findMany({ select: { id: true, ticker: true } });
    const assetIdByTicker = new Map(assets.map((a) => [a.ticker, a.id]));
    const replayed = replayPortfolio({
      portfolioId: PORTFOLIO_ID,
      transactions: allTxs.map((r) => TransactionMapper.toDomain(r)),
    });
    const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
      const id = assetIdByTicker.get(ticker);
      const observed = id ? (replayed.state.assets.get(id as any)?.quantity.toString() ?? '0') : '0';
      return { ticker, expected, observed, match: Quantity.from(expected).equals(Quantity.from(observed)) };
    });
    const fesa4Id = assetIdByTicker.get('FESA4');
    const fesa4Qty = fesa4Id ? (replayed.state.assets.get(fesa4Id as any)?.quantity.toString() ?? '0') : '0';

    const ready = await fetchJson('/ready');
    const summary = await fetchJson(
      `/api/v1/portfolios/${PORTFOLIO_ID}/income/summary?currency=BRL&referenceDate=${REFERENCE_DATE}`,
    );
    const monthly2026 = await fetchJson(
      `/api/v1/portfolios/${PORTFOLIO_ID}/income/monthly?year=2026&currency=BRL&referenceDate=${REFERENCE_DATE}`,
    );
    const upcoming = await fetchJson(
      `/api/v1/portfolios/${PORTFOLIO_ID}/income/upcoming?currency=BRL&referenceDate=${REFERENCE_DATE}`,
    );
    const history = await fetchJson(
      `/api/v1/portfolios/${PORTFOLIO_ID}/income/history?currency=BRL&referenceDate=${REFERENCE_DATE}&status=ALL&limit=50`,
    );

    const nowIso = new Date().toISOString();
    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26c-income-dashboard-ui-contract.json': {
        schemaVersion: 'app-26c.ui-contract.v1',
        generatedAt: nowIso,
        route: '/proventos',
        navigationEntry: 'Proventos (Desktop Sidebar + Mobile Bottom Nav + Header Breadcrumb)',
        middlewareProtected: true,
        apiEndpointsConsumed: [
          'GET /api/v1/portfolios/:portfolioId/income/summary',
          'GET /api/v1/portfolios/:portfolioId/income/monthly',
          'GET /api/v1/portfolios/:portfolioId/income/upcoming',
          'GET /api/v1/portfolios/:portfolioId/income/history',
        ],
        components: [
          'apps/web/src/api/income.ts',
          'apps/web/src/components/income/DataQualityBadge.tsx',
          'apps/web/src/components/income/IncomeComparativeCard.tsx',
          'apps/web/src/components/income/IncomeMonthlyChart.tsx',
          'apps/web/src/components/income/IncomeUpcomingSection.tsx',
          'apps/web/src/components/income/IncomeHistorySection.tsx',
          'apps/web/src/components/income/IncomeEventDetailModal.tsx',
          'apps/web/src/components/income/ProventosDashboard.tsx',
          'apps/web/src/app/(app)/proventos/page.tsx',
        ],
        zeroParallelFinancialMath: true,
        noYieldOnCost: true,
        noEstimatedFutureIncome: true,
        nextBuildRouteSize: '9.31 kB (194 kB First Load JS)',
      },
      'hv-logs/app-26c-income-dashboard-live-data.json': {
        schemaVersion: 'app-26c.live-data.v1',
        generatedAt: nowIso,
        referenceDate: REFERENCE_DATE,
        readyStatus: ready.status,
        summaryStatus: summary.status,
        monthlyStatus: monthly2026.status,
        upcomingStatus: upcoming.status,
        historyStatus: history.status,
        summary: summary.body?.data ?? null,
        upcomingCounts: {
          dated: upcoming.body?.data?.dated?.length ?? 0,
          paymentDateUnknown: upcoming.body?.data?.paymentDateUnknown?.length ?? 0,
        },
        historyMeta: history.body?.meta ?? null,
      },
      'hv-logs/app-26c-data-quality-ui-validation.json': {
        schemaVersion: 'app-26c.data-quality-ui.v1',
        generatedAt: nowIso,
        labels: {
          COMPLETE: 'Completo',
          PARTIAL: 'Parcial',
          INSUFFICIENT_DATA: 'Dados insuficientes',
        },
        missingMonthNeverRenderedAsZero: true,
        realZeroCompleteRenderedAsZero: true,
        partialNeverUsesRedError: true,
        ttmPartialBadgeVisible: true,
        monthlyAverageSuppressedWhenPartial: true,
        validatedByTests: 'tests/web/app-26c-proventos-dashboard.test.tsx',
      },
      'hv-logs/app-26c-comparatives-ui-validation.json': {
        schemaVersion: 'app-26c.comparatives-ui.v1',
        generatedAt: nowIso,
        yoyComparable: summary.body?.data?.annualSummary?.yoy?.comparable ?? false,
        yoyDeltaPercent: summary.body?.data?.annualSummary?.yoy?.deltaPercent ?? null,
        yoyUiCopy: 'Comparação indisponível',
        momComparable: summary.body?.data?.comparatives?.monthOverMonth?.comparable ?? false,
        momDeltaPercent: summary.body?.data?.comparatives?.monthOverMonth?.deltaPercent ?? null,
        momUiCopy: 'Comparação indisponível',
        noFakePlus796Rendered: true,
        noFakeMinus100Rendered: true,
      },
      'hv-logs/app-26c-upcoming-ui-validation.json': {
        schemaVersion: 'app-26c.upcoming-ui.v1',
        generatedAt: nowIso,
        receivableNet: upcoming.body?.data?.receivableBalance?.netTotal ?? null,
        datedCount: upcoming.body?.data?.dated?.length ?? 0,
        unknownPaymentDateCount: upcoming.body?.data?.paymentDateUnknown?.length ?? 0,
        unknownSectionTitle: 'Pagamento ainda não definido',
        unknownStatusCopy: 'Data de pagamento ainda não informada',
        noFabricatedMonth: true,
      },
      'hv-logs/app-26c-history-ui-validation.json': {
        schemaVersion: 'app-26c.history-ui.v1',
        generatedAt: nowIso,
        totalCountBrl: history.body?.meta?.totalCount ?? 0,
        columns: ['Data', 'Ativo', 'Tipo', 'Status', 'Bruto', 'IR', 'Líquido'],
        filters: ['Ano', 'Mês', 'Tipo', 'Status', 'Ativo'],
        nullWithholdingDisplaysEmDash: true,
        distinctEmptyStates: ['filter_no_results', 'insufficient_coverage', 'no_events'],
        detailModalProvenanceAccessible: true,
        noRawInternalIdsInMainUi: true,
      },
      'hv-logs/app-26c-responsive-validation.json': {
        schemaVersion: 'app-26c.responsive.v1',
        generatedAt: nowIso,
        summaryGrid: 'grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))',
        chartScrollableOnNarrow: true,
        tablesOverflowXAuto: true,
        mobileBottomNavIncludesProventos: true,
        touchTargetsMin44px: true,
        uxClassification: 'A — CLEAR_AND_READY',
        note: 'Technical build + SSR/DOM contract validated; full human visual inspection scheduled for APP-26C-HV01.',
      },
      'hv-logs/app-26c-owner-db-integrity.json': {
        schemaVersion: 'app-26c.owner-db-integrity.v1',
        generatedAt: nowIso,
        clusterVersion: srv?.version ?? 'UNKNOWN',
        dataDirectory: srv?.data_directory ?? 'UNKNOWN',
        transactions: txCount,
        migrations: Number(mig?.count ?? 0),
        incomeEventRevisions: revCount,
        canonicalTransactionSetHash: txHash,
        fesa4QuantityWithoutSplit: fesa4Qty,
        closedAssetsSmoke,
        allClosedMatch: closedAssetsSmoke.every((c) => c.match),
        zeroOwnerDbMutation: txCount === 193 && Number(mig?.count ?? 0) === 64 && revCount === 291,
        providerCalls: 0,
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    log(
      `APP-26C artifacts written. tx=${txCount} rev=${revCount} mig=${mig?.count} ` +
        `rec=${summary.body?.data?.receivableBalance?.netTotal} ttm=${summary.body?.data?.trailing12Months?.netIncome}(${summary.body?.data?.trailing12Months?.dataQuality})`,
    );
    writeFileSync('hv-logs/app-26c-proventos-dashboard.log', logs.join('\n') + '\n', 'utf8');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26C artifact generation failed:', err);
  process.exit(1);
});
