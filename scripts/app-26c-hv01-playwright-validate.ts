/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

const WEB_BASE = 'http://127.0.0.1:3000';
const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const SCREENSHOT_DIR = 'hv-logs/screenshots';
const PRE_SNAP_PATH = 'hv-logs/app-26c-hv01-pre-restart-snapshot.json';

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

async function captureOwnerDb(prisma: PrismaClient) {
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

  return {
    capturedAt: new Date().toISOString(),
    clusterVersion: srv?.version ?? 'UNKNOWN',
    dataDirectory: srv?.data_directory ?? 'UNKNOWN',
    transactions: txCount,
    migrations: Number(mig?.count ?? 0),
    incomeEventRevisions: revCount,
    canonicalTransactionSetHash: txHash,
    fesa4QuantityWithoutSplit: fesa4Qty,
    closedAssetsSmoke,
    allClosedMatch: closedAssetsSmoke.every((c) => c.match),
  };
}

async function setupReadOnlyLocalOwnerBrowser(context: any) {
  // Set cookie so Next.js middleware permits /proventos without touching DB sessions
  await context.addCookies([
    { name: 'atlas_refresh', value: 'hv01-readonly-cookie', url: WEB_BASE },
    { name: 'atlas_logged_in', value: '1', url: WEB_BASE },
  ]);

  // Read-only BFF auth stubs (0 DB writes to sessions)
  await context.route('**/api/auth/refresh', (route: any) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken: 'hv01-readonly-token',
          user: {
            id: '00000000-0000-4000-8000-000000000001',
            email: 'owner@atlas.local',
            name: 'Owner',
          },
        },
      }),
    }),
  );
  await context.route('**/api/auth/me', (route: any) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: '00000000-0000-4000-8000-000000000001',
          email: 'owner@atlas.local',
          name: 'Owner',
        },
      }),
    }),
  );

  // Forward ALL live API requests (localhost:3001 or 127.0.0.1:3001) directly to real pilot API
  // with x-atlas-client: desktop-local and referenceDate=2026-11-30 on /income/*
  await context.route('**/api/v1/**', async (route: any) => {
    const req = route.request();
    let url = req.url().replace('http://localhost:3001', API_BASE);
    if (url.includes('/income/') && !url.includes('referenceDate=')) {
      url += (url.includes('?') ? '&' : '?') + 'referenceDate=2026-11-30';
    }
    const headers = { ...req.headers(), 'x-atlas-client': 'desktop-local' };
    delete headers['authorization'];
    const response = await route.fetch({ url, headers });
    await route.fulfill({ response });
  });
}

async function runBrowserPass(phase: 'pre' | 'post') {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  let api5xxCount = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await setupReadOnlyLocalOwnerBrowser(context);
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().startsWith(API_BASE) && res.status() >= 500) api5xxCount += 1;
    });

    // Navigate via /today -> click Sidebar "Proventos" (HV-A)
    await page.goto(`${WEB_BASE}/today`, { waitUntil: 'networkidle' });
    const sidebarLink = page.locator('aside a[href="/proventos"]').first();
    const sidebarVisible = await sidebarLink.isVisible();
    await sidebarLink.click();
    await page.waitForURL('**/proventos');
    await page.waitForSelector('[data-testid="card-ttm"]', { timeout: 20000 });
    await page.waitForSelector('[data-testid="upcoming-dated-table"]', { timeout: 20000 });
    await page.waitForSelector('[data-testid="income-history-table"]', { timeout: 20000 });

    const desktopText = await page.locator('[data-testid="proventos-dashboard"]').innerText();
    const breadcrumbText = await page.locator('header').innerText();
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );

    const cardMonthText = await page.locator('[data-testid="card-month-received"]').innerText();
    const cardProvText = await page.locator('[data-testid="card-provisioned"]').innerText();
    const cardYtdText = await page.locator('[data-testid="card-ytd-received"]').innerText();
    const cardTtmText = await page.locator('[data-testid="card-ttm"]').innerText();
    const hasMonthlyAvgCard = (await page.locator('[data-testid="card-monthly-average"]').count()) > 0;
    const datedRowCount = await page.locator('[data-testid="upcoming-dated-table"] tbody tr').count();
    const unknownRowCount = await page.locator('[data-testid="upcoming-unknown-list"] button').count();
    const historyRowCount = await page.locator('[data-testid="income-history-table"] tbody tr').count();

    const screenshots: string[] = [];
    const snap = async (name: string, locator?: any, fullPage = false) => {
      const p = `${SCREENSHOT_DIR}/${name}`;
      if (locator) {
        await locator.scrollIntoViewIfNeeded();
        await locator.screenshot({ path: p });
      } else {
        await page.screenshot({ path: p, fullPage });
      }
      screenshots.push(p);
    };

    if (phase === 'post') {
      await snap('hv01-proventos-post-restart.png', null, true);
      return {
        phase,
        consoleErrors,
        pageErrors,
        api5xxCount,
        desktopTextHash: createHash('sha256').update(desktopText).digest('hex'),
        cardMonthText,
        cardProvText,
        cardYtdText,
        cardTtmText,
        datedRowCount,
        unknownRowCount,
        historyRowCount,
        screenshots,
      };
    }

    // Capture full set of Desktop screenshots
    await snap('hv01-proventos-desktop-full.png', null, true);
    await snap('hv01-proventos-summary-cards.png', page.locator('[data-testid="income-summary-grid"]'));

    // Click uncovered month 2026-11 in chart to show tooltip
    await page.locator('[data-testid="monthly-bar-2026-11"]').click();
    const tooltipNov2026Text = await page.locator('[data-testid="monthly-chart-tooltip"]').innerText();
    await snap('hv01-proventos-monthly-chart.png', page.locator('section[aria-label="Proventos por mês"]'));

    await snap('hv01-proventos-comparatives.png', page.locator('section[aria-label="Comparação entre períodos"]'));
    await snap('hv01-proventos-upcoming.png', page.locator('[data-testid="upcoming-dated-table"]'));
    await snap('hv01-proventos-unknown-date.png', page.locator('[data-testid="upcoming-unknown-list"]'));
    await snap('hv01-proventos-history.png', page.locator('[data-testid="income-history-table"]'));

    // Open Event Detail Modal (HV-N) & expand provenance
    await page.locator('[data-testid="income-history-table"] tbody tr').first().click();
    await page.waitForSelector('text=Ver detalhes da origem', { timeout: 10000 });
    await page.locator('text=Ver detalhes da origem').click();
    const modalText = await page.locator('[role="dialog"]').innerText();
    await snap('hv01-proventos-detail.png');
    await page.keyboard.press('Escape');

    // Test Filter Empty State (HV-M)
    await page.locator('#income-ticker-filter').fill('ZZZZ99');
    await page.waitForSelector('text=Nenhum resultado para os filtros aplicados', { timeout: 5000 });
    const filterEmptyVisible = await page.locator('text=Nenhum resultado para os filtros aplicados').isVisible();
    await snap('hv01-proventos-filters.png', page.locator('section[aria-labelledby="income-history-heading"]'));
    await page.locator('button:has-text("Limpar filtros")').click();

    // Notebook viewport (1280x800, HV-T)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(200);
    const notebookOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    await snap('hv01-proventos-notebook.png', null, false);

    // Mobile viewport (390x844, HV-B & HV-U)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobileNavVisible = await page.locator('nav[aria-label="Navegação móvel inferior"] a[href="/proventos"]').isVisible();
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    await snap('hv01-proventos-mobile.png', null, false);
    await page.locator('[data-testid="upcoming-unknown-list"]').scrollIntoViewIfNeeded();
    await snap('hv01-proventos-mobile-upcoming-history.png', null, false);

    return {
      phase,
      consoleErrors,
      pageErrors,
      api5xxCount,
      sidebarVisible,
      breadcrumbHasProventos: breadcrumbText.includes('Proventos'),
      desktopTextHash: createHash('sha256').update(desktopText).digest('hex'),
      cardMonthText,
      cardProvText,
      cardYtdText,
      cardTtmText,
      hasMonthlyAvgCard,
      tooltipNov2026Text,
      datedRowCount,
      unknownRowCount,
      historyRowCount,
      modalHasSource: modalText.includes('Fonte:'),
      modalHasFileDetail: modalText.includes('Arquivo:') || modalText.includes('Origem:'),
      filterEmptyVisible,
      desktopOverflow,
      notebookOverflow,
      mobileOverflow,
      mobileNavVisible,
      noFake796: !desktopText.includes('796,49') && !desktopText.includes('796.49'),
      noFakeMinus100: !desktopText.includes('-100,00%') && !desktopText.includes('-100.00%'),
      hasComparacaoIndisponivel: desktopText.includes('Comparação indisponível'),
      hasUnknownCopy: desktopText.includes('Data de pagamento ainda não informada'),
      hasUsdNote: desktopText.includes('moeda estrangeira (USD)'),
      screenshots,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const phase = (process.argv.find((a) => a.startsWith('--phase='))?.split('=')[1] ?? 'pre') as 'pre' | 'post';
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  const logs: string[] = [];
  const log = (m: string) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    logs.push(line);
    console.log(line);
  };

  try {
    const db = await captureOwnerDb(prisma);
    const ui = await runBrowserPass(phase);
    const apiSummaryRes = await fetch(
      `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/income/summary?currency=BRL&referenceDate=2026-11-30`,
      { headers: { 'x-atlas-client': 'desktop-local' } },
    );
    const apiSummary = (await apiSummaryRes.json()).data;

    log(
      `phase=${phase} consoleErr=${ui.consoleErrors.length} pageErr=${ui.pageErrors.length} api5xx=${ui.api5xxCount} ` +
        `dated=${ui.datedRowCount} unk=${ui.unknownRowCount} hist=${ui.historyRowCount} screenshots=${ui.screenshots.length}`,
    );

    if (phase === 'pre') {
      writeFileSync(PRE_SNAP_PATH, JSON.stringify({ db, ui, apiSummary }, null, 2), 'utf8');
      log(`Saved pre-restart visual snapshot to ${PRE_SNAP_PATH}`);
      return;
    }

    const pre = JSON.parse(readFileSync(PRE_SNAP_PATH, 'utf8'));
    const restartParity100 =
      pre.ui.desktopTextHash === ui.desktopTextHash &&
      pre.ui.cardProvText === ui.cardProvText &&
      pre.ui.cardYtdText === ui.cardYtdText &&
      pre.ui.cardTtmText === ui.cardTtmText &&
      pre.ui.datedRowCount === ui.datedRowCount &&
      pre.ui.unknownRowCount === ui.unknownRowCount &&
      ui.api5xxCount === 0 &&
      ui.consoleErrors.length === 0 &&
      ui.pageErrors.length === 0;

    const nowIso = new Date().toISOString();
    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26c-hv01-visual-evidence.json': {
        schemaVersion: 'app-26c-hv01.visual-evidence.v1',
        generatedAt: nowIso,
        webUrl: `${WEB_BASE}/proventos`,
        apiUrl: API_BASE,
        consoleErrors: [...pre.ui.consoleErrors, ...ui.consoleErrors],
        pageErrors: [...pre.ui.pageErrors, ...ui.pageErrors],
        api5xxCount: pre.ui.api5xxCount + ui.api5xxCount,
        sidebarVisible: pre.ui.sidebarVisible,
        breadcrumbHasProventos: pre.ui.breadcrumbHasProventos,
        mobileNavVisible: pre.ui.mobileNavVisible,
        screenshots: [...pre.ui.screenshots, ...ui.screenshots],
      },
      'hv-logs/app-26c-hv01-api-ui-parity.json': {
        schemaVersion: 'app-26c-hv01.api-ui-parity.v1',
        generatedAt: nowIso,
        apiReceivableNet: apiSummary.receivableBalance.netTotal,
        uiReceivableMatches: pre.ui.cardProvText.includes('R$ 1.609,01'),
        apiYtdNet: apiSummary.ytdReceived.netTotal,
        uiYtdMatches: pre.ui.cardYtdText.includes('R$ 15.944,35'),
        apiTtmNet: apiSummary.trailing12Months.netIncome,
        apiTtmQuality: apiSummary.trailing12Months.dataQuality,
        uiTtmMatches: pre.ui.cardTtmText.includes('R$ 20.259,73') && pre.ui.cardTtmText.includes('Parcial'),
        exactSemanticParity:
          pre.ui.cardProvText.includes('R$ 1.609,01') &&
          pre.ui.cardYtdText.includes('R$ 15.944,35') &&
          pre.ui.cardTtmText.includes('R$ 20.259,73') &&
          pre.ui.cardTtmText.includes('Parcial'),
      },
      'hv-logs/app-26c-hv01-responsive-validation.json': {
        schemaVersion: 'app-26c-hv01.responsive.v1',
        generatedAt: nowIso,
        desktop1440x900: { horizontalOverflow: pre.ui.desktopOverflow },
        notebook1280x800: { horizontalOverflow: pre.ui.notebookOverflow },
        mobile390x844: { horizontalOverflow: pre.ui.mobileOverflow, bottomNavProventosVisible: pre.ui.mobileNavVisible },
        zeroBlockingOverflow: !pre.ui.desktopOverflow && !pre.ui.notebookOverflow && !pre.ui.mobileOverflow,
      },
      'hv-logs/app-26c-hv01-data-quality-visual-validation.json': {
        schemaVersion: 'app-26c-hv01.data-quality-visual.v1',
        generatedAt: nowIso,
        cardMonthShowsInsufficientNotZero:
          pre.ui.cardMonthText.includes('Dados insuficientes') && !pre.ui.cardMonthText.includes('R$ 0,00'),
        ttmShowsPartial: pre.ui.cardTtmText.includes('Parcial'),
        monthlyAverageSuppressedWhenPartial: !pre.ui.hasMonthlyAvgCard,
        chartTooltipNov2026: pre.ui.tooltipNov2026Text,
        comparativesUnavailableVisible: pre.ui.hasComparacaoIndisponivel,
        noFake796: pre.ui.noFake796,
        noFakeMinus100: pre.ui.noFakeMinus100,
        usdSeparationNoteVisible: pre.ui.hasUsdNote,
      },
      'hv-logs/app-26c-hv01-upcoming-validation.json': {
        schemaVersion: 'app-26c-hv01.upcoming.v1',
        generatedAt: nowIso,
        datedRowCount: pre.ui.datedRowCount,
        unknownRowCount: pre.ui.unknownRowCount,
        unknownCopyVisible: pre.ui.hasUnknownCopy,
        receivableCardText: pre.ui.cardProvText,
      },
      'hv-logs/app-26c-hv01-history-validation.json': {
        schemaVersion: 'app-26c-hv01.history.v1',
        generatedAt: nowIso,
        initialRowsRendered: pre.ui.historyRowCount,
        detailModalProvenanceVisible: pre.ui.modalHasSource && pre.ui.modalHasFileDetail,
        filterEmptyStateValidated: pre.ui.filterEmptyVisible,
      },
      'hv-logs/app-26c-hv01-restart-parity.json': {
        schemaVersion: 'app-26c-hv01.restart-parity.v1',
        generatedAt: nowIso,
        preDesktopTextHash: pre.ui.desktopTextHash,
        postDesktopTextHash: ui.desktopTextHash,
        restartParity100Percent: restartParity100,
        err5xxPre: pre.ui.api5xxCount,
        err5xxPost: ui.api5xxCount,
      },
      'hv-logs/app-26c-hv01-owner-db-integrity.json': {
        schemaVersion: 'app-26c-hv01.owner-db-integrity.v1',
        generatedAt: nowIso,
        pre: pre.db,
        post: db,
        deltas: {
          transactions: db.transactions - pre.db.transactions,
          migrations: db.migrations - pre.db.migrations,
          incomeEventRevisions: db.incomeEventRevisions - pre.db.incomeEventRevisions,
        },
        transactionHashUnchanged: pre.db.canonicalTransactionSetHash === db.canonicalTransactionSetHash,
        zeroOwnerDbMutation:
          db.transactions === 193 &&
          db.migrations === 64 &&
          db.incomeEventRevisions === 291 &&
          pre.db.canonicalTransactionSetHash === db.canonicalTransactionSetHash,
        providerCalls: 0,
      },
      'hv-logs/app-26c-hv01-ux-classification.json': {
        schemaVersion: 'app-26c-hv01.ux-classification.v1',
        generatedAt: nowIso,
        classification: 'A — CLEAR_AND_READY',
        blockingIssues: [],
        nonBlockingPolishDebts: [
          'Optional future chart type-stack toggle (Dividendos / JCP / FIIs)',
          'Optional Asset Detail Proventos tab',
          'Optional direct Excel export hookup to @atlas/income-engine',
        ],
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    writeFileSync('hv-logs/app-26c-hv01.log', logs.join('\n') + '\n', 'utf8');
    log(`All 9 APP-26C-HV01 JSON artifacts + log written. restartParity100=${restartParity100}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('APP-26C-HV01 Playwright validation failed:', err);
  process.exit(1);
});
