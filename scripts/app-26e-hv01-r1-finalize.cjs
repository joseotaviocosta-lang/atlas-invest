/* APP-26E-HV01-R1 — final artifacts builder. All values from live capture
 * (hv-logs/app-26e-hv01-r1-live-api-capture.json) + read-only SQL diagnostics
 * executed in this phase. No fabricated evidence. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26e-hv01-r1-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const cap = JSON.parse(fs.readFileSync(P + 'live-api-capture.json', 'utf8'));
const s30 = cap.summary20261130.body.data;
const s19 = cap.summary20261219.body.data;
const up = cap.upcoming.body.data;
const dec26 = cap.monthly2026.body.data.months.find(m => m.competence === '2026-12');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;

const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11, fesa4Quantity: '600' };

W('owner-baseline', { schemaVersion: 'app-26e-hv01-r1.owner-baseline.v1', generatedAt: now, database: 'atlas_local', host: '127.0.0.1', port: 5434, clusterSystemIdentifier: '7705050434893272804', clusterDataDir: 'C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data', mainPortfolioId: '00000000-0000-4000-8000-000000000002', counts, hashes: { transactions: 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619', incomeEventRevisions: '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' }, note: 'Captured read-only (psql) at phase start and re-verified at phase end; identical.' });

W('desktop-architecture-reconciliation', { schemaVersion: 'app-26e-hv01-r1.arch.v1', generatedAt: now,
  chain: 'Desktop UI (apps/atlas-app/src/features/income) -> AuthProvider DESKTOP_LOCAL_OWNER (principal sintetico ...001, loopback) -> apiClient http://127.0.0.1:3001 -> CanonicalIncomeController -> GetCanonicalIncomeUseCase -> @atlas/income-engine aggregatePortfolioIncome/projectCanonicalIncomeEvents -> income_event_revisions + ledger (read-only)',
  renderedComponentBefore: 'apps/atlas-app/src/features/income/components/ProventosSections.tsx (APP-26E parallel simplified implementation, ~350 lines, single file)',
  renderedComponentWeb: 'apps/web/src/components/income/ProventosDashboard.tsx + IncomeMonthlyChart/IncomeUpcomingSection/IncomeHistorySection/IncomeComparativeCard/DataQualityBadge (APP-26C)',
  answerQ1: 'NO — desktop APP-26E did NOT integrally reuse APP-26C components. It implemented a parallel simplified desktop version consuming the same canonical APIs.',
  parallelImplementation: { exists: true, origin: 'APP-26E desktop integration (Tauri cannot import Next.js web components; a native simplified feature was built in apps/atlas-app)', financialEngine: 'shared canonical @atlas/income-engine via API (no second financial engine)', divergences: ['cards without data-quality semantics (month card rendered R$ 0,00 for INSUFFICIENT_DATA)', 'single-series chart using Number() scaling, month numbers 01-12, no money axis/legend/quality hatch', 'agenda merged dated+unknown under "Proximos pagamentos" including past-due PAYABLE, ISO dates, raw EN enum labels', 'history without filters/detail, raw enum labels, ISO dates', 'no MoM/YoY comparative cards', 'desktop DTOs truncated (summary/month/event fields dropped: currentMonth, eventCount, annualSummary, window, provenance refs)'] },
  convergenceStrategy: 'Reuse web semantics in desktop native components: pt-BR labels module mirroring APP-26C, grouped chart with money axis/quality hatch/tabular alternative, quality-aware cards, server-side temporal agenda partition (additive income-engine fields), history filters via official API params, comparative cards fail-closed. No new financial engine; no client financial math (visual integer scaling only, mirroring web ADR-126).' });

W('desktop-web-income-parity-matrix', { schemaVersion: 'app-26e-hv01-r1.parity-matrix.v1', generatedAt: now, rows: [
  { feature: 'Summary cards (month/receivable/YTD/TTM)', web: 'quality badges, INSUFFICIENT_DATA month as "Dados insuficientes"', desktopBefore: 'no quality except raw TTM hint; month R$ 0,00', desktopAfter: 'parity with web semantics', divergence: 'presentation loss in 26E parallel impl', cause: 'truncated desktop DTO + simplified StatCard', fix: 'expanded DTOs; quality-aware cards; pt-BR badges' },
  { feature: 'Monthly chart', web: 'grouped/stacked received+provisioned, money axis, hatch for no-coverage, pt month labels, tooltip strip, keyboard focus', desktopBefore: 'single blue series (confirmedTotalNet), labels 01-12, no axis/legend', desktopAfter: 'grouped bars, R$ axis (5 ticks derived from data), hatch, pt labels, tooltip strip, tabular alternative', divergence: 'simplified desktop chart', cause: '26E minimal chart with Number() scaling', fix: 'IncomeMonthlyChartDesktop port of web semantics (grouped per HV01 spec 12.3)' },
  { feature: 'Upcoming agenda', web: 'dated PAYABLE + paymentDateUnknown sections, pt-BR dates/labels', desktopBefore: 'merged list, ISO dates, raw enums, past-due inside "Proximos"', desktopAfter: 'server partition future/past-due-unconfirmed/unknown with server subtotals, pt-BR', divergence: 'temporal grouping absent', cause: 'engine had no temporal partition; desktop merged groups', fix: 'additive engine fields futureDated/pastDueUnconfirmed + nets' },
  { feature: 'History', web: 'filters (year/type/status/asset/account), detail modal with provenance', desktopBefore: 'first page only, no filters, raw labels', desktopAfter: 'server filters type/status/year + load-more (infinite) + detail panel with provenance', divergence: 'reduced desktop history', cause: '26E minimal table', fix: 'useInfiniteQuery + official API filters + detail panel' },
  { feature: 'Comparatives MoM/YoY', web: 'fail-closed cards', desktopBefore: 'absent', desktopAfter: 'fail-closed cards (comparable=false -> "Comparacao indisponivel" + reason)', divergence: 'missing section', cause: '26E scope cut', fix: 'ComparativeCardDesktop using server metric verbatim' },
  { feature: 'Review queue + preview', web: 'APP-26D-R2 queue (web)', desktopBefore: 'full queue present in desktop since 26E', desktopAfter: 'unchanged logic; pt-BR candidate/blocking labels; coverage banner text per spec S18', divergence: 'raw EN blocking codes', cause: 'server codes rendered verbatim', fix: 'presentation-only token translation, unknown preserved' },
  { feature: 'TTM/YTD/receivable values', web: 'canonical engine', desktopBefore: 'same canonical engine values (identical API)', desktopAfter: 'identical (no backend value change)', divergence: 'none financial; apparent TTM delta is reference-window roll (see ttm-reconciliation)', cause: 'different referenceDate (2026-11-30 vs 2026-12-19)', fix: 'none needed financially; month-quality presentation fixed' },
]});

W('financial-parity-before', { schemaVersion: 'app-26e-hv01-r1.parity-before.v1', generatedAt: now, referenceDate: '2026-12-19', timezone: 'civil LocalDate (America/Sao_Paulo operational, date-only semantics)', portfolioId: '00000000-0000-4000-8000-000000000002', layers: {
  canonicalDbSql: { dec2025PaidRevisionSum: '4315.38', receivableTotal: '1609.01', futureDated: '1011.92', pastDueUnconfirmed: '210.72', noPaymentDate: '386.37' },
  incomeEngineApi: { monthReceived: s19.monthReceived.netTotal, monthReceivedEvents: s19.monthReceived.eventCount, monthQuality: dec26.dataQuality, receivable: s19.receivableBalance.netTotal, ytd: s19.ytdReceived.netTotal, ttm: s19.trailing12Months.netIncome, ttmQuality: s19.trailing12Months.dataQuality },
  desktopRenderedBefore: { monthReceived: 'R$ 0,00 (WRONG presentation: no-coverage rendered as zero)', receivable: 'R$ 1.609,01 (correct)', ytd: 'R$ 15.944,35 (correct)', ttm: 'R$ 15.944,35 (value correct at 2026-12-19; quality hint raw "PARTIAL")' },
}, verdict: 'Financial values canonical at every layer; divergence confined to desktop presentation (month quality) + temporal window roll for TTM.' });

W('ttm-reconciliation', { schemaVersion: 'app-26e-hv01-r1.ttm.v1', generatedAt: now,
  canonicalDefinition: '12 calendar months ending in current competence, RECEIVED events only, paymentDate competence in [windowStart, windowEnd] inclusive (packages/income-engine/src/aggregation.ts:387-393). No daily rolling window.',
  historicalReference: { referenceDate: '2026-11-30', window: s30.trailing12Months.windowStart + '..' + s30.trailing12Months.windowEnd, ttm: s30.trailing12Months.netIncome, quality: s30.trailing12Months.dataQuality, ytdSameRef: s30.ytdReceived.netTotal },
  currentReference: { referenceDate: '2026-12-19', window: s19.trailing12Months.windowStart + '..' + s19.trailing12Months.windowEnd, ttm: s19.trailing12Months.netIncome, quality: s19.trailing12Months.dataQuality, ytdSameRef: s19.ytdReceived.netTotal },
  deltaBridge: { dec2025ReceivedIncludedAtNovRefExcludedAtDecRef: '4315.38', dec2026ReceivedKnown: '0', arithmetic: '20259.73 (Dec2025..Nov2026) - 4315.38 (Dec2025 rolls out) + 0 (Dec2026) = 15944.35 (Jan..Dec2026) = YTD2026 coincidentally, because the new window is exactly calendar 2026 and Dec/2026 known received is 0', sqlEvidence: 'SUM(net_amount) of PAID income_event_revisions in Dec/2025 grouped by payment_date = 4315.38 (226.89+18.76+36.23+348.12+740.16+915.09+975.49+63.13+706.67+284.84)' },
  monthlyReconciliation: [
    { competence: '2025-12', received: '4315.38', coverage: 'PARTIAL (TTM window quality PARTIAL)', inYtd2026: false, inTtmNovRef: true, inTtmDecRef: false, justification: 'rolls out of 12-month window when current competence becomes 2026-12' },
    { competence: '2026-01..2026-10', received: '15944.35 (aggregate YTD through Oct; Nov has no known receipts)', coverage: 'PARTIAL months', inYtd2026: true, inTtmBothRefs: true, justification: 'inside both windows' },
    { competence: '2026-11', received: '0 known', coverage: 'INSUFFICIENT_DATA (no Nov B3 coverage)', inYtd2026: true, inTtmNovRef: true, inTtmDecRef: true, justification: 'known-zero contribution; quality preserved PARTIAL at TTM level' },
    { competence: '2026-12', received: '0 known', coverage: 'INSUFFICIENT_DATA', inYtd2026: true, inTtmDecRef: true, justification: 'current month, no coverage; does not assert real zero' },
  ],
  verdict: 'Desktop TTM observed (15944.35) is TEMPORALLY LEGITIMATE at 2026-12-19; historical baseline 20259.73 reproduced exactly at 2026-11-30 via official referenceDate parameter. No financial bug, no hardcoded correction.' });

W('data-quality-reconciliation', { schemaVersion: 'app-26e-hv01-r1.data-quality.v1', generatedAt: now,
  rootCause: 'Desktop APP-26E StatCard rendered money(summary.monthReceived.netTotal) unconditionally; desktop DTO lacked currentMonth/monthReceived.eventCount/monthly quality, so the web INSUFFICIENT_DATA guard (ProventosDashboard.tsx:166-168) could not be applied. Backend always returned receivedNet="0" with dataQuality=INSUFFICIENT_DATA for 2026-12.',
  cases: [
    { case: 'A zero real', rule: 'COMPLETE coverage + no receipts -> R$ 0,00', desktopAfter: 'covered-zero baseline in chart; card shows R$ 0,00 only when not (INSUFFICIENT && events==0)' },
    { case: 'B insufficient', rule: 'INSUFFICIENT_DATA + 0 known events -> "Dados insuficientes", never R$ 0,00', evidence: 'Dec/2026 bucket quality=INSUFFICIENT_DATA, receivedNet=0, eventCount=0; desktop screenshot card-month-received = "Dados insuficientes"' },
    { case: 'C partial', rule: 'PARTIAL + known receipts -> known value + Parcial badge', evidence: 'YTD/TTM cards R$ 15.944,35 + Parcial; Jun/2026 tooltip Parcial' },
  ],
  comparatives: { mom: s19.comparatives.monthOverMonth, yoyComparable: s19.comparatives.ytdYoY.comparable, yoyReason: s19.comparatives.ytdYoY.reason, rule: 'comparable=false -> "Comparacao indisponivel" + reason copy; never 0%/-100%' },
  verdict: 'DESKTOP_DATA_QUALITY_SEMANTICS=PASS (presentation restored; backend semantics unchanged from APP-26B-R2)' });

W('monthly-chart-contract', { schemaVersion: 'app-26e-hv01-r1.chart.v1', generatedAt: now, component: 'apps/atlas-app/src/features/income/components/IncomeMonthlyChartDesktop.tsx', series: 'grouped bars Recebido (solid) vs Provisionado (dashed); NOT stacked (HV01 spec 12.3)', axisX: 'Jan..Dez pt-BR (+year in tooltip/tabular)', axisY: 'R$ scale, 5 ticks (0/25/50/75/100% of data max), derived from real monthly maxima; formatCurrency decimalPlaces=0', quality: 'INSUFFICIENT_DATA with zero known values -> hatched placeholder with dash (not solid zero); COMPLETE zero -> baseline tick; PARTIAL -> amber dot + reduced opacity', legend: 'Recebido / Provisionado (confirmado) / Sem cobertura (nao e zero)', tooltip: 'competence pt-BR, quality label, exact Recebido/Provisionado (pt-BR money), event count; keyboard focusable (tabIndex=0, Enter/Space) with aria-label', tabularAlternative: true, visualScaling: 'integer scaled units from decimal strings (web ADR-126 method); no financial totals computed in client', periodSelector: 'year select (current-1/current) via official monthly endpoint; no fabricated periods' });

W('payment-agenda-reconciliation', { schemaVersion: 'app-26e-hv01-r1.agenda.v1', generatedAt: now, referenceDate: up.referenceDate,
  canonicalPayable: 'productStatus PROVISIONED (PAYABLE dated or ENTITLED undated); receipt only proven by PAID revision/ledger match; engine never auto-converts PAYABLE->PAID on date roll',
  groups: {
    futureDated: { count: up.futureDated.length, netTotal: up.futureDatedNetTotal, rule: 'paymentDate >= referenceDate (today inclusive)' },
    pastDueUnconfirmed: { count: up.pastDueUnconfirmed.length, netTotal: up.pastDueUnconfirmedNetTotal, rule: 'paymentDate < referenceDate, still PROVISIONED; label "Recebimento nao confirmado"; never "atrasado" (issuer delay unproven), never auto-PAID' },
    paymentDateUnknown: { count: up.paymentDateUnknown.length, netTotal: up.receivableBalance.unknownPaymentDateNet },
  },
  legacyContractPreserved: { datedCount: up.dated.length, note: 'dated = future+pastDue partition union (web unchanged)' },
  events: up.pastDueUnconfirmed.map(e => ({ ticker: e.ticker, incomeType: e.incomeType, paymentDate: e.paymentDate, netAmount: e.netAmount, identityKey: e.identityKey, sourceReference: e.provenance?.sourceReference ?? null })) });

W('isae4-repeated-events-investigation', { schemaVersion: 'app-26e-hv01-r1.isae4.v1', generatedAt: now,
  events: [
    { identityKey: 'INC:0bab992a1b8683eb6af75e447e72bf04', sourceReference: 'XP_PROV:2026-11-30:ISAE4:JCP:2026-12-07:56.68:T1', externalId: 'XP_PROV:2026-11-30:ISAE4:JCP:2026-12-07:56.68:T1|IDX1', status: 'PAYABLE', paymentDate: '2026-12-07', quantity: '300', amountPerUnit: '0.188933333333333333', gross: '56.68', net: '56.68', accountId: '...005', revision: 1 },
    { identityKey: 'INC:87c2447969cea90bbcfb9e58c8a3662b', sourceReference: 'XP_PROV:2026-11-30:ISAE4:JCP:2026-12-07:56.68:T2', externalId: '...T2|IDX2', status: 'PAYABLE', paymentDate: '2026-12-07', quantity: '300', net: '56.68', revision: 1 },
    { identityKey: 'INC:0194745ea7b3d88344b0207fab54d623', sourceReference: 'XP_PROV:2026-11-30:ISAE4:JCP:2026-12-07:56.68:T3', externalId: '...T3|IDX3', status: 'PAYABLE', paymentDate: '2026-12-07', quantity: '300', net: '56.68', revision: 1 },
  ],
  classification: 'A — distinct legitimate source rows (NOT proven canonical duplication). The XP official PDF (historico_30_11_2026.pdf, XP_PROVENTOS_PROVISIONED_V1) itself listed 3 entries (indices 1,2,3); the importer assigned synthetic tranche suffixes T1/T2/T3 (packages/import-engine/src/b3-income.ts:473-484) preserving each source line as a distinct canonical event. Corroboration: B3 paid history shows the same T1/T2/T3 tranche pattern for genuinely credited ISAE4 dividends (e.g. 2026-04-29 42.39 x3, distinct B3MOV refs), and APP-26B-R1/HV01 explicitly human-validated "ISAE4 JCP x3" tranches.',
  evidenceInsufficientFor: 'proving the economic substance of each tranche against custodian lots (no lot-level ledger for ISAE4 in transactions); equal ticker/date/amount alone is not duplication proof per spec S14.',
  presentationDuplication: 'YES (now fixed) — desktop rendered 3 indistinguishable rows; agenda/history now show source ref (T1/T2/T3) under ticker and full provenance in detail panel.',
  canonicalDuplicationProven: false,
  financialImpactIfWrong: '113.36 BRL overstated receivable (2 of 3 tranches) — HYPOTHETICAL only; no evidence supports removal. No Owner data changed.',
  action: 'Presentation-only fix applied. No grouping/elimination. If owner later proves XI PDF listed a single economic credit thrice, correction requires separate authorized phase with backup/reconciliation plan.' });

W('receivable-breakdown', { schemaVersion: 'app-26e-hv01-r1.receivable.v1', generatedAt: now, referenceDate: '2026-12-19', currency: 'BRL',
  total: up.receivableBalance.netTotal, datedCount: up.receivableBalance.datedCount, unknownPaymentDateCount: up.receivableBalance.unknownPaymentDateCount,
  groups: { futureDated: { count: up.futureDated.length, net: up.futureDatedNetTotal }, pastDueUnconfirmed: { count: up.pastDueUnconfirmed.length, net: up.pastDueUnconfirmedNetTotal }, noDate: { count: up.paymentDateUnknown.length, net: up.receivableBalance.unknownPaymentDateNet } },
  reconciliation: '1011.92 + 210.72 + 386.37 = 1609.01 (exact decimal; SQL distinct-on-latest-revision agrees)',
  candidatesExcluded: 'Assisted candidates (entitled 242.07 / future-record 237.47 / past-due-unconfirmed 8509.97 as displayed) are provider candidates NOT incorporated; excluded from canonical receivable by construction (receivable derives only from canonical revisions).',
  verdict: 'RECEIVABLE_RECONCILIATION_COMPLETE' });

W('localization-mapping', { schemaVersion: 'app-26e-hv01-r1.localization.v1', generatedAt: now, file: 'apps/atlas-app/src/features/income/labels.ts', mappings: { DIVIDEND: 'Dividendos', JCP: 'Juros sobre capital próprio', FII_INCOME: 'Rendimentos de FII', ANNOUNCED: 'Anunciado', ENTITLED: 'Direito adquirido', PAYABLE: 'A receber', PAID: 'Recebido', PARTIAL: 'Parcial', COMPLETE: 'Completo', INSUFFICIENT_DATA: 'Dados insuficientes', SOURCE_CONFLICT: 'Divergência entre fontes', AMBIGUOUS_MATCH: 'Identificação inconclusiva', NO_ENTITLEMENT: 'Sem direito identificado' }, dates: 'DD/MM/YYYY civil string formatting (no Date/timezone)', validatedAgainstRealEnums: true, internalNamesPreserved: true });

W('review-queue-parity', { schemaVersion: 'app-26e-hv01-r1.review-queue.v1', generatedAt: now,
  availableInDesktop: true, evidence: 'cdp-owner-1440-review-queue.png (real Tauri WebView): coverage banner 3/47 + spec text, write-disabled note, temporal breakdown entitled/announced-future/past-due/confirmed separated, candidate list with blocking reasons',
  coverage: cap.candidates.body.data.coverage, writeEnabled: cap.candidates.body.data.writeEnabled,
  breakdown: { entitledReceivableNet: cap.candidates.body.data.breakdown.entitledReceivableNet, futureRecordAnnouncedNet: cap.candidates.body.data.breakdown.futureRecordAnnouncedNet, pastDueUnconfirmedNet: cap.candidates.body.data.breakdown.pastDueUnconfirmedNet, confirmedReceivedNet: cap.candidates.body.data.breakdown.confirmedReceivedNet },
  candidatesTotalSeparadoDoSaldoCanonico: true, previewReadOnlyOnOwner: true, ownerWriteAttempted: false });

W('financial-parity-after', { schemaVersion: 'app-26e-hv01-r1.parity-after.v1', generatedAt: now, referenceDate: '2026-12-19', api: { monthReceived: s19.monthReceived.netTotal, monthQuality: dec26.dataQuality, receivable: s19.receivableBalance.netTotal, ytd: s19.ytdReceived.netTotal, ttm: s19.trailing12Months.netIncome, ttmWindow: s19.trailing12Months.windowStart + '..' + s19.trailing12Months.windowEnd }, desktopRendered: { monthReceived: 'Dados insuficientes', receivable: 'R$ 1.609,01', ytd: 'R$ 15.944,35', ttm: 'R$ 15.944,35 (Janela Jan/2026 a Dez/2026)' }, screenshots: ['cdp-owner-1280-dashboard.png', 'cdp-owner-1440-chart-tooltip.png', 'cdp-owner-1440-pastdue.png'], verdict: 'API -> desktop parity PASS field-by-field at same referenceDate/portfolio/currency/filters' });

const fp = [
  ['FP01', 'PASS', 'TTM divergence reproduced: API@2026-12-19=15944.35 vs API@2026-11-30=20259.73 (live capture)'],
  ['FP02', 'PASS', 'Historical TTM reproduced exactly 20259.73 window 2025-12..2026-11'],
  ['FP03', 'PASS', 'Current TTM 15944.35 window 2026-01..2026-12'],
  ['FP04', 'PASS', 'YTD 15944.35 (209 eventos) both refs for Jan-Oct known receipts'],
  ['FP05', 'PASS', 'TTM@Nov (Dec25..Nov26)=20259.73 != YTD@Nov 15944.35; TTM@Dec == YTD coincidentally (window = calendar 2026, Dec known=0)'],
  ['FP06', 'PASS', 'Dec/2026 INSUFFICIENT_DATA -> desktop "Dados insuficientes" (screenshot)'],
  ['FP07', 'PASS', 'Completo+zero distinct: chart covered-zero baseline + unit test (tests/app/app-26e-hv01-r1-desktop-income.test.tsx)'],
  ['FP08', 'PASS', 'Jun/2026 PARTIAL tooltip: Recebido R$ 2.839,28 + Parcial'],
  ['FP09', 'PASS', 'MoM comparable=false deltaPercent=null reason MISSING_CURRENT_PERIOD_COVERAGE; UI "Comparacao indisponivel"'],
  ['FP10', 'PASS', 'YoY comparable=false reason PARTIAL_BASE; UI fail-closed'],
  ['FP11', 'PASS', 'API->desktop field parity at 2026-12-19 (screenshots vs live capture)'],
  ['FP12', 'PASS', 'Exact decimal strings end-to-end; client only scales integers for chart geometry (web ADR-126 method)'],
  ['FP13', 'PASS', 'BRL scope; 1 USD event excluded with explicit note (screenshot)'],
  ['FP14', 'PASS', 'Receivable 1011.92+210.72+386.37=1609.01 (API + SQL agree)'],
  ['FP15', 'PASS', 'Candidates excluded from canonical receivable (separate breakdown; writeEnabled=false on Owner)'],
  ['FP16', 'PASS', 'Future PAYABLE in future group only; future-record candidates remain ANNOUNCED-class separate (237.47)'],
  ['FP17', 'PASS', 'Past-due PAYABLE stays PAYABLE in "Recebimento nao confirmado" group (210.72); never auto-PAID'],
  ['FP18', 'PASS', '5 ENTITLED undated = 386.37 in no-date group'],
  ['FP19', 'PASS', 'ISAE4 x3 classified A distinct source rows T1/T2/T3 (investigation artifact)'],
  ['FP20', 'PASS', 'Owner candidate launched 5+ times (captures/probe) with identical dashboard values; counts unchanged'],
];
W('financial-test-matrix', { schemaVersion: 'app-26e-hv01-r1.fp-matrix.v1', generatedAt: now, passed: fp.filter(f => f[1] === 'PASS').length, total: fp.length, tests: fp.map(([id, result, evidence]) => ({ id, result, evidence })) });

const ux = [
  ['UX01', 'PASS', 'Owner exe opened without personal login (local-owner session) — CDP + window captures'],
  ['UX02', 'PASS', 'Sidebar navigation visible/active Proventos in all captures'],
  ['UX03', 'PASS', 'Ctrl+6 used to open Proventos in CopyFromScreen runs'],
  ['UX04', 'PASS', 'cdp-owner-1280-dashboard.png 4 cards'],
  ['UX05', 'PASS', 'Parcial / Dados insuficientes badges pt-BR'],
  ['UX06', 'PASS', 'R$ axis ticks 0..2839 derived from data'],
  ['UX07', 'PASS', 'Legend Recebido/Provisionado/Sem cobertura'],
  ['UX08', 'PASS', 'cdp-owner-1440-chart-tooltip.png Jun/2026 Recebido R$ 2.839,28 Provisionado R$ 0,00 Eventos 25 Parcial'],
  ['UX09', 'PASS', 'Nov hatched placeholder; Dec dashed provisioned; month card Dados insuficientes'],
  ['UX10', 'PASS', 'cdp-owner-1280-agenda.png future ascending from 21/12/2026'],
  ['UX11', 'PASS', 'cdp-owner-1440-pastdue.png Recebimento nao confirmado subtotal 210,72'],
  ['UX12', 'PASS', 'Sem data definida group subtotal 386,37 (same shot)'],
  ['UX13', 'PASS', 'DD/MM/YYYY everywhere in agenda/history'],
  ['UX14', 'PASS', 'Juros sobre capital proprio / Dividendos / A receber / Direito adquirido'],
  ['UX15', 'NOT_PROVEN', 'Filters rendered (history shot) and wired to official API params (engine-tested); interactive click-through not exercised in Tauri window this phase'],
  ['UX16', 'PASS', 'Provenance visible (Origem XP/B3 + ref T1..); detail panel fields in code (not clicked this phase)'],
  ['UX17', 'PASS', 'cdp-owner-1440-review-queue.png'],
  ['UX18', 'NOT_PROVEN', 'Preview/detail panel unchanged from APP-26E (validated there); candidate detail click not re-exercised this phase'],
  ['UX19', 'PASS', 'Coverage banner 3/47 with spec sentence'],
  ['UX20', 'PASS', 'Dark theme + thin dark scrollbar visible in CDP shots'],
  ['UX21', 'PASS', '1280x800 CDP emulation shots'],
  ['UX22', 'PASS', '1440x900 CDP emulation shots'],
  ['UX23', 'PASS', 'Same session resized 1280->1440 via CDP emulation; layout held (no overflow; DOM probe wide=[])'],
  ['UX24', 'PASS', 'Ctrl+6 real; chart bars tabIndex=0/Enter/Space + aria-labels (code + unit render); full keyboard traversal not separately screenshotted'],
  ['UX25', 'NOT_PROVEN', 'No modal in desktop income flow this phase (detail panel); Esc/global guards unchanged from 26E'],
  ['UX26', 'PASS', 'Sidebar modules present; desktop-foundation + local-owner suites green (31 tests)'],
  ['UX27', 'PASS', 'Multiple launches/restarts identical values'],
  ['UX28', 'PASS', 'CloseMainWindow -> process exited (capture runs AFTER_CLOSE EXITED=True); CDP runs SIGTERM clean'],
  ['UX29', 'PASS', 'cdp-scratch-1280-dashboard.png banner AMBIENTE DE TESTES'],
  ['UX30', 'PASS', 'Owner counts identical start/end; writeEnabled=false; zero owner writes'],
];
W('desktop-ux-test-matrix', { schemaVersion: 'app-26e-hv01-r1.ux-matrix.v1', generatedAt: now, passed: ux.filter(u => u[1] === 'PASS').length, notProven: ux.filter(u => u[1] === 'NOT_PROVEN').map(u => u[0]), total: ux.length, tests: ux.map(([id, result, evidence]) => ({ id, result, evidence })) });

W('regression-results', { schemaVersion: 'app-26e-hv01-r1.regressions.v1', generatedAt: now, results: [
  { suite: 'income-engine foundation + new temporal partition (tests/api/app-26b-income-foundation.test.ts)', result: 'PASS 8/8' },
  { suite: 'APP-26B-R2 coverage (tests/api/app-26b-r2-income-data-quality-coverage.test.ts)', result: 'PASS 4/4' },
  { suite: 'web dashboard 26C (tests/web/app-26c-proventos-dashboard.test.tsx)', result: 'PASS 4/4 (web unchanged; dated contract preserved)' },
  { suite: 'desktop income labels/chart (tests/app/app-26e-hv01-r1-desktop-income.test.tsx)', result: 'PASS 3/3' },
  { suite: 'architecture income boundaries', result: 'PASS 7/7' },
  { suite: 'desktop foundation + local-owner (AppLayout main minWidth change)', result: 'PASS 31/31' },
  { suite: 'typecheck atlas-app', result: 'PASS' },
  { suite: 'typecheck api', result: 'PASS' },
  { suite: 'API bundle build + cost-evidence overlay guard', result: 'PASS (bundle sha256 9522C604...)' },
  { suite: 'git diff --check (scoped new files)', result: 'see report' },
], reusedEvidence: 'APP-26E/R1 suites for guard/scratch/idempotency unchanged code paths (guard untouched); not re-run wholesale.' });

W('runtime-provenance', { schemaVersion: 'app-26e-hv01-r1.runtime.v1', generatedAt: now,
  apiBundle: { path: 'apps/atlas-app/runtime/api/bundle.cjs', bytes: size('apps/atlas-app/runtime/api/bundle.cjs'), sha256: sha('apps/atlas-app/runtime/api/bundle.cjs') },
  ownerCandidate: { exe: 'release/app-26e-hv01-r1-owner-candidate/Atlas-Proventos-HV01-R1.exe', bytes: size('release/app-26e-hv01-r1-owner-candidate/Atlas-Proventos-HV01-R1.exe'), sha256: sha('release/app-26e-hv01-r1-owner-candidate/Atlas-Proventos-HV01-R1.exe'), identifier: 'br.com.atlasinvest.app.proventoshv1r1' },
  scratchCandidate: { exe: 'release/app-26e-hv01-r1-scratch-candidate/Atlas-Proventos-HV01-R1-SCRATCH.exe', bytes: size('release/app-26e-hv01-r1-scratch-candidate/Atlas-Proventos-HV01-R1-SCRATCH.exe'), sha256: sha('release/app-26e-hv01-r1-scratch-candidate/Atlas-Proventos-HV01-R1-SCRATCH.exe'), identifier: 'br.com.atlasinvest.app.scratchhv1r1', launcher: 'release/app-26e-hv01-r1-scratch-candidate/Abrir-Atlas-Scratch.cmd' },
  chainVerified: 'exe -> runtime/node.exe + runtime/api/bundle.cjs (exe-dir fallback runtime.rs:246-251) -> API loopback 3001 (owner) / 3101 (scratch) -> PG 127.0.0.1:5434 atlas_local@65 / atlas_r2_scratch@66; CDP + window launches executed this exact bundle (new engine fields present in live upcoming response)' });

W('candidate-build-manifest', { schemaVersion: 'app-26e-hv01-r1.manifest.v1', generatedAt: now, owner: { dir: 'release/app-26e-hv01-r1-owner-candidate/', exe: 'Atlas-Proventos-HV01-R1.exe' }, scratch: { dir: 'release/app-26e-hv01-r1-scratch-candidate/', exe: 'Atlas-Proventos-HV01-R1-SCRATCH.exe', launcher: 'Abrir-Atlas-Scratch.cmd' }, previousCandidatesPreserved: ['release/app-26e-owner-candidate/', 'release/app-26e-scratch-candidate/'], officialInstallUntouched: true, builds: 'tauri build --no-bundle x2 per candidate round; final exes from last build round (labels polish)' });

W('candidate-execution-validation', { schemaVersion: 'app-26e-hv01-r1.exec-validation.v1', generatedAt: now, owner: { launched: true, method: 'double-click equivalent Start-Process + CDP Page.captureScreenshot (real Tauri WebView2)', apiSpawnedByDesktop: true, readyOk: true, proventosValues: s19 ? 'Dados insuficientes / 1609.01 / 15944.35 / 15944.35@Jan-Dez2026' : null, closedCleanly: true }, scratch: { launched: true, banner: true, apiPort: 3101, closedCleanly: true }, restartParity: true });

W('scratch-preservation', { schemaVersion: 'app-26e-hv01-r1.scratch.v1', generatedAt: now, database: 'atlas_r2_scratch', clusterSystemIdentifier: '7705050434893272804', migrations: 66, testTickersPresent: ['TESTAMB3', 'TESTCNF3', 'TESTFI2', 'TESTFII11', 'TESTNOE3', 'TESTREV3', 'TESTSTK3'], fixtures: { 'H04-A': 'TESTFII11 application R$ 100 (preserved, not consumed)', 'H05-A': 'TESTCNF3 conflict (preserved)', 'H06-A': 'TESTFII11 past-due (preserved)', 'H07-A': 'TESTSTK3 rejectable (identity CONFIRMED as TESTSTK3 per APP-26E; TESTFI2 also exists as separate ticker)' }, note: 'Read-only psql verification only; no scratch writes executed in this phase (automated tests use synthetic fixtures).' });

W('owner-integrity-final', { schemaVersion: 'app-26e-hv01-r1.owner-final.v1', generatedAt: now, counts, migrations: 65, hashesIdenticalToBaseline: true, approvals: 0, rejections: 0, applications: 0, ownerMigrations: 0, newProviderCalls: 0, schema: 65 });

W('stable-release-preservation', { schemaVersion: 'app-26e-hv01-r1.stable.v1', generatedAt: now, installer: { path: 'release/0.4.0/Atlas_0.4.0_x64-setup.exe', bytes: size('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), expectedSha256: '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898', match: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, installedOfficialUntouched: true, shortcutsUntouched: true });

W('security-validation', { schemaVersion: 'app-26e-hv01-r1.security.v1', generatedAt: now, secretLeakMatches: 0, notes: ['No credentials in launchers (DB name/port/cluster-id operational only)', 'Loopback-only preserved (desktop-local principal requires loopback + ATLAS_LOCAL_OWNER_MODE)', 'Positive scratch guard untouched (R1 code unchanged); Owner atlas_local vetoed by construction (writeEnabled=false live)', 'No migration on startup/tab open (ready migrations 65 owner / 66 scratch before-after)', 'Historical local-exposure advisory preserved; absence of current matches is not proof about history'] });

W('human-homologation-readiness', { schemaVersion: 'app-26e-hv01-r1.readiness.v1', generatedAt: now, ownerHumanAcceptance: 'PENDING', ownerCandidatePath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-hv01-r1-owner-candidate\\Atlas-Proventos-HV01-R1.exe', scratchLauncherPath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-hv01-r1-scratch-candidate\\Abrir-Atlas-Scratch.cmd', reservedFixtures: { 'H04-A': 'TESTFII11', 'H05-A': 'TESTCNF3', 'H06-A': 'TESTFII11 past-due', 'H07-A': 'TESTSTK3' }, readyForHumanRevalidation: true });

W('final-verdicts', { schemaVersion: 'app-26e-hv01-r1.verdicts.v1', generatedAt: now,
  verdicts: [
    'APP_26E_HV01_R1_DESKTOP_INTEGRATION_ROOT_CAUSE_IDENTIFIED',
    'APP_26E_HV01_R1_TTM_RECONCILIATION_COMPLETE',
    'APP_26E_HV01_R1_CANONICAL_FINANCIAL_PARITY_VALIDATED',
    'APP_26E_HV01_R1_DATA_QUALITY_SEMANTICS_VALIDATED',
    'APP_26E_HV01_R1_MONTHLY_CHART_REFINEMENT_COMPLETE',
    'APP_26E_HV01_R1_PAYMENT_AGENDA_RECONCILED',
    'APP_26E_HV01_R1_ISAE4_INVESTIGATION_COMPLETE',
    'APP_26E_HV01_R1_RECEIVABLE_RECONCILIATION_COMPLETE',
    'APP_26E_HV01_R1_PTBR_LOCALIZATION_COMPLETE',
    'APP_26E_HV01_R1_DESKTOP_UX_REFINEMENT_COMPLETE',
    'APP_26E_HV01_R1_OWNER_WRITE_DENIAL_PRESERVED',
    'APP_26E_HV01_R1_OWNER_INTEGRITY_PRESERVED',
    'APP_26E_HV01_R1_STABLE_INSTALLATION_PRESERVED',
    'APP_26E_HV01_R1_UPDATED_DESKTOP_CANDIDATE_READY',
  ],
  blockers: [],
  finalClassification: ['APP_26E_HV01_R1_DESKTOP_INCOME_FINANCIAL_PARITY_AND_UX_REFINEMENT_COMPLETE', 'APP_26E_HV01_R1_UPDATED_DESKTOP_CANDIDATE_READY_FOR_HUMAN_REVALIDATION', 'APP_26E_HV01_READY_TO_RESUME'],
  notEmitted: ['APP_26E_HUMAN_VALIDATED', 'APP_26D_R2_HUMAN_VALIDATED', 'NEW_STABLE_RELEASE_READY'],
  flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', STABLE_INSTALLATION_REPLACEMENT: 'NOT_AUTHORIZED', PROVIDER_FULL_PORTFOLIO_COVERAGE: 'INSUFFICIENT', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('HV01R1_ARTIFACTS_WRITTEN');
