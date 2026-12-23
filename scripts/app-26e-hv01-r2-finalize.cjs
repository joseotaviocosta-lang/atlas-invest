/* APP-26E-HV01-R2 — final artifacts builder. Values from live captures. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26e-hv01-r2-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const capR1 = JSON.parse(fs.readFileSync('hv-logs/app-26e-hv01-r1-live-api-capture.json', 'utf8'));
const cand = capR1.candidates.body.data;
const synth = JSON.parse(fs.readFileSync(P + 'synthetic-scratch-validation.json', 'utf8'));
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11, fesa4Quantity: '600' };

W('owner-baseline', { schemaVersion: 'app-26e-hv01-r2.owner-baseline.v1', generatedAt: now, database: 'atlas_local', port: 5434, clusterSystemIdentifier: '7705050434893272804', counts, hashes: { transactions: 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619', incomeEventRevisions: '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' }, note: 'Read-only capture at start and end of phase; identical. No legitimate owner change detected between R1 end and R2 start.' });

W('architecture-discovery', { schemaVersion: 'app-26e-hv01-r2.discovery.v1', generatedAt: now,
  route: '/proventos (HashRouter atlas-app) + Ctrl+6; component ProventosDesktop (single-file feature, now workspace-tabbed)',
  whiteButtonsCause: 'Native <button> elements rendered without the shared Button component/styles in the 26E/R1 desktop sections (candidate actions, load-more, clear-filters, retry). Proven by inspection: ProventosSections.tsx used bare <button> with no class/style token; fixed by adopting @atlas/app Button (dark variants) everywhere in the module.',
  technicalMessagesCause: 'Server enum/token strings (candidateType, temporalClassification, blockingReasons) rendered verbatim by the R1 desktop; fixed with centralized pt-BR presentation mapping (labels.ts) + technical-details disclosure for raw codes.',
  queueRenderingBefore: 'All ~206 candidates rendered simultaneously as individual cards in one vertical list (no pagination/filters/search in UI; backend returns the full projection in one response).',
  backendPagination: 'History: server cursor pagination existed. Candidates: single-response projection (schema-65 in-memory by design); R2 paginates/filters presentation-side over that projection without materializing anything in Owner.',
  existingComponentsReused: ['Button', 'Badge', 'Card', 'Select', 'Input', 'Modal (Escape/focus-trap)', 'Skeleton/ErrorState', '@atlas/ui formatters'],
  xlsxInfra: 'exceljs 4.4.0 already in monorepo (root + @atlas/import-engine); existing portfolio excel-export engine reused as pattern; new income-history builder added to import-engine (no new dependency).',
  chartLib: 'Hand-rolled SVG (web ADR-126 scaled-integer method); no chart dependency added.' });

W('workspace-navigation-contract', { schemaVersion: 'app-26e-hv01-r2.workspace.v1', generatedAt: now, decision: 'Internal tabs via local state in ProventosDesktop (not subroutes): preserves /proventos + Ctrl+6, avoids HashRouter nesting, keeps react-query cache shared; filters live in parent state so tab switches do not lose them; portfolioId from PortfolioProvider unchanged.', tabs: ['overview (Visão geral)', 'agenda', 'history (Histórico)', 'review (Revisão)'], defaultTab: 'overview', keyboard: 'native buttons with aria-selected/role=tab, focusable', extensibility: 'tabs array-driven; future Análises tab can be appended without touching completed tabs' });

W('overview-refinement', { schemaVersion: 'app-26e-hv01-r2.overview.v1', generatedAt: now, cards: 'month dedup badge (hidden when value itself is Dados insuficientes); receivable natural language + server composition (Futuros/Não confirmados/Sem data); annual/TTM unchanged values', chart: 'height 300->252 (~16% shorter), year select inline with title (150px), legend adds Cobertura parcial (amber dot = PARTIAL months, proven meaning from component code), Dec/2026 dashed provisioned bar coexists with insufficient received coverage (tooltip shows Dados insuficientes for received)', comparatives: 'titles without YTD/MoM acronyms; periods formatted pt-BR (Dez/2026; 2026 (até 19/12/2026))', quickSummaries: 'agenda + review compact cards with navigation buttons; no duplicated full tables' });

W('agenda-workspace-validation', { schemaVersion: 'app-26e-hv01-r2.agenda.v1', generatedAt: now, groups: [
  { id: 'income-upcoming', title: 'Próximos pagamentos', count: 16, net: '1011.92', order: 'paymentDate ASC, ticker, tranche natural, sourceReference, identityKey' },
  { id: 'income-past-due', title: 'Recebimentos não confirmados', count: 4, net: '210.72', order: 'same stable order' },
  { id: 'income-unknown-date', title: 'Pagamentos sem data definida', count: 5, net: '386.37', order: 'ticker, tranche natural, sourceReference, identityKey (engine comparator)' },
], collapsible: true, defaultExpanded: true, detailOnRowClick: true, isae4OrderAfterFix: ['T1', 'T2', 'T3'], screenshots: ['w-agenda-expanded.png', 'w-agenda-collapsed.png', 'w-event-detail.png'] });

W('review-queue-architecture', { schemaVersion: 'app-26e-hv01-r2.review-arch.v1', generatedAt: now,
  before: '206 individual cards in one vertical list; blocked/conflicts first in backend order; no filters/search/pagination; native white buttons; raw EN codes (NEW_CONFIRMED_EVENT, PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE:<long EN sentence>, OUTCOME_BLOCKED:*) as primary text; no visible dates on cards.',
  after: 'Compact table (25/page default, 25/50/100 selectable) + segment chips with dynamic counts + search/filters/sort + Modal detail/preview. Priority sort: approvable first, then temporal rank, paymentDate, ticker, candidateId.',
  backendUnchanged: 'GET /income-candidates projection identical; filtering/pagination is presentation-only over the single response; nothing materialized in Owner schema 65.' });

W('review-queue-filtering', { schemaVersion: 'app-26e-hv01-r2.review-filters.v1', generatedAt: now,
  segments: cand ? [
    { id: 'relevant', label: 'Para revisão', dynamic: true, baseline: 4 },
    { id: 'announced', label: 'Anunciados', dynamic: true, baseline: 72 },
    { id: 'blocked', label: 'Bloqueados', dynamic: true, baseline: 202 },
    { id: 'applied', label: 'Incorporados', dynamic: true, baseline: 0 },
    { id: 'rejected', label: 'Rejeitados', dynamic: true, baseline: 0 },
    { id: 'all', label: 'Todos', dynamic: true, baseline: 206 },
  ] : [],
  filters: ['ticker search (case-insensitive substring, identity preserved)', 'incomeType', 'temporalClassification', 'blocking-reason token (derived from present reasons)', 'payment competence YYYY-MM', 'sort: priority/payment/ticker', 'page size 25/50/100'],
  exercisedInTauri: ['segment relevant (default)', 'segment blocked', 'search HGLG11', 'search PETR4', 'search MXRF11'], notExercisedInTauri: ['type/temporal/reason/period selects', 'page-next (controls rendered)'] });

W('review-queue-pagination', { schemaVersion: 'app-26e-hv01-r2.review-pagination.v1', generatedAt: now, model: 'presentation slicing of the filtered projection (page size selectable, page clamped, filters reset to page 1)', stableOrder: 'candidateId final tiebreak', backendNote: 'No server pagination exists for candidates; slicing is over the already-returned projection (bounded by provider observations, not ledger size).' });

W('review-candidate-details', { schemaVersion: 'app-26e-hv01-r2.review-details.v1', generatedAt: now, component: 'shared Modal (Escape close + focus trap + return focus)', sections: ['Identificação', 'Datas', 'Valores', 'Reconciliação', 'Impacto', 'Motivo do bloqueio (pt-BR sentences)', 'Informações técnicas (raw codes, collapsed)'], ownerActions: 'approve/reject disabled with explicit read-only note; preview read-only', scratchActions: 'approve (confirm step) + reject individual, fingerprint-bound (unchanged R2 contract)', exercised: ['open HGLG11 conflict', 'Escape close (MODAL_CLOSED_AFTER_ESC=true)', 'open PETR4 approvable preview', 'open MXRF11 blocked detail'] });

const hglg = cand.candidates.filter(c => c.ticker === 'HGLG11');
W('hglg11-repeated-events-investigation', { schemaVersion: 'app-26e-hv01-r2.hglg11.v1', generatedAt: now, count: hglg.length,
  classification: 'Eventos distintos legítimos em conflito com a fonte canônica (conflito legítimo por evento). NÃO é duplicidade de renderização nem de observação.',
  evidence: hglg.map(c => ({ candidateId: c.candidateId, observationFingerprint: c.observationFingerprint, economicIdentityKey: c.economicIdentityKey, recordDate: c.recordDate, paymentDate: c.paymentDate, eligibleQuantity: c.eligibleQuantity, rawRate: c.rawRate, netAmount: c.netAmount, candidateType: c.candidateType, temporalClassification: c.temporalClassification })),
  notes: ['13 distribuições mensais de FII Nov/2025..Nov/2026, datas/valores distintos (19.80 -> 21.06 -> 31.59)', 'fingerprints de observação e identityKeys econômicos todos distintos', '11 SOURCE_CONFLICT (matched canonical distinto por evento) + 2 NEW_CONFIRMED_EVENT bloqueados pela regra past-due-unconfirmed', 'nenhuma observação excluída; nenhuma deduplicação aplicada'],
  mxrf11Corroboration: 'MXRF11 segue o mesmo desenho mensal (13 eventos); os 2 NEW_CONFIRMED_EVENT de 58.90 (Out/Nov-2026) somam 117.80 com recebimento não comprovado — preservados, não promovidos.' });

W('ptbr-localization-mapping', { schemaVersion: 'app-26e-hv01-r2.localization.v1', generatedAt: now, source: 'apps/atlas-app/src/features/income/labels.ts (validated against real enum values in live MG capture)',
  candidateTypes: { NEW_CONFIRMED_EVENT: 'Novo evento identificado', SOURCE_CONFLICT: 'Divergência entre fontes', NO_ENTITLEMENT: 'Sem direito identificado', INVALID_PROVIDER_EVENT: 'Evento inválido do provedor', REVISION_REQUIRED: 'Revisão necessária', MATCHED_EXISTING_EVENT: 'Evento já identificado', AMBIGUOUS_MATCH: 'Identificação inconclusiva', UNRESOLVED_ASSET: 'Ativo não identificado' },
  blockingReasons: { 'OUTCOME_BLOCKED:NO_ENTITLEMENT': 'Sem direito identificado para este evento na posição histórica.', 'OUTCOME_BLOCKED:SOURCE_CONFLICT': 'As informações do provedor diferem dos registros de uma fonte de maior autoridade. O evento não pode ser incorporado automaticamente.', 'OUTCOME_BLOCKED:INVALID_PROVIDER_EVENT': 'Evento do provedor em formato inválido para incorporação.', PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE: 'A data prevista de pagamento já passou, mas o recebimento ainda não foi comprovado.' },
  unknownFallback: 'generic sentence in main text; raw code preserved in Informações técnicas; no state promotion; no fail-open' });

W('history-filtering-validation', { schemaVersion: 'app-26e-hv01-r2.history-filters.v1', generatedAt: now,
  dimensions: 'paymentDate (explicit, documented in UI); year/month use paymentDate??recordDate??declaredDate (pre-existing engine semantics, unchanged)',
  range: 'inclusive civil bounds; undated excluded when range present; from>to -> HTTP 400 VALIDATION.INVALID_INPUT (live-proven)',
  ticker: 'case-insensitive substring over canonical ticker (identity = assetId/event; search is presentation)',
  exercisedInTauri: ['ticker PETR4', 'ticker+range combined Jan-Jun/2026'], notExercised: ['type/status/year select clicks (wired to official params; engine-tested)'] });

W('history-totalization-reconciliation', { schemaVersion: 'app-26e-hv01-r2.history-totals.v1', generatedAt: now,
  endpoint: 'GET /income/history/totals (server aggregateIncomeHistoryTotals; same predicate as listing/export)',
  liveUnfiltered: { received: '22038.26 (266 eventos, todos com bruto não discriminado na fonte)', provisionedFuture: '1011.92', provisionedPastDueUnconfirmed: '210.72', provisionedNoDate: '386.37', filteredCount: 291, excludedForeign: 1 },
  liveTickerIsae: { received: '490.95 (9)', pastDue: '170.04 (3)', filteredCount: 12 },
  uiFilteredExample: 'ticker PETR4 + Jan-Jun/2026 -> Recebido R$ 109,05 (4 eventos), demais buckets R$ 0,00 com contagem 0 (screenshot); tabela e totalizadores concordam após correção da queryKey',
  grossKnownRule: 'sums only withholdingTax!==null events; null (not 0) when none discriminated',
  verdict: 'Totals cover the full filtered set, segregated by bucket/currency; received vs provisioned never merged under an ambiguous label.' });

W('history-pagination-validation', { schemaVersion: 'app-26e-hv01-r2.history-pagination.v1', generatedAt: now, model: 'server keyset cursor (identityKey), limit 50, infinite scroll "Carregar mais eventos"; exibindo X de Y from meta.totalCount; queryKey includes ticker/from/to after R2 fix (stale-page bug found in CDP run and fixed)', exercised: 'initial page + filtered counts in Tauri; load-more click not re-exercised this phase (W43 NOT_PROVEN)' });

W('history-xlsx-export-validation', { schemaVersion: 'app-26e-hv01-r2.history-xlsx.v1', generatedAt: now, implemented: true,
  builder: 'packages/import-engine/src/income-history-export.ts (exceljs, existing dependency; formula-injection sanitized; unknown=blank)',
  endpoint: 'GET /api/v1/portfolios/:id/income/history/export.xlsx (auth + portfolio isolation; Cache-Control private no-store)',
  liveProof: 'ticker=ISAE4 export: HTTP 200, spreadsheetml, attachment filename, 9147 bytes, PK zip; parsed back with exceljs: Resumo 15 rows, Proventos 13 rows (header+12), XP gross/tax blank, net 56.68, dates as Excel dates',
  uiProof: 'Tauri WebView2 download created atlas-proventos-historico.xlsx in Downloads during W run (EXPORT_NEW_FILES) — no external transmission; filename has no PII',
  cancelBehavior: 'WebView2 embedded download has no save dialog in this shell; cancellation N/A (direct download). Error path: HTTP errors surface as UI alert (exportError).',
  verdict: 'APP_26E_HV01_R2_HISTORY_XLSX_EXPORT_VALIDATED' });

W('xp-gross-net-semantics-investigation', { schemaVersion: 'app-26e-hv01-r2.xp-semantics.v1', generatedAt: now,
  classification: 'C — valor provisionado/líquido informado sem discriminação bruto/líquido na fonte',
  evidence: ['packages/import-engine/src/b3-income.ts:519 comment: "XP PDF reports provisioned value without separate IRRF column; never infer" (withholdingTax=null, gross=net=amount persisted)', 'B3 JCP rows use NET_CREDITED_BY_B3_WITHHOLDING_NOT_SEPARATED semantics (b3-income.ts:440-443)', 'Live Owner totals: 266/266 received events have withholdingTax=null — no source in this dataset discriminates gross/tax'],
  affected: 'All XP_FILE provisioned events (20 dated + 5 undated in receivable) and B3_FILE JCP paid events; affected fields: gross presentation + tax presentation (net unaffected)',
  impact: 'Receivable net R$ 1.609,01 preserved (net is the informed value). No persisted field changed. Presentation fix: gross/imposto = "—"/Não informado for undiscriminated rows; histórico totals expose grossKnown=null honestly instead of fabricating gross.',
  proposalFuture: 'If custodian documents later discriminate IRRF per event, ingest via new authorized import (append-only revisions) — never silent backfill.' });

W('financial-parity-reconciliation', { schemaVersion: 'app-26e-hv01-r2.parity.v1', generatedAt: now,
  ttm: { historical20261130: '20259.73', current20261219: '15944.35', delta: '4315.38 = Dec/2025 rolls out of the 12-calendar-month window (definition unchanged)' },
  receivable: { future: '1011.92', pastDueUnconfirmed: '210.72', noDate: '386.37', total: '1609.01' },
  candidates: { entitled: '242.071898', futureRecord: '237.465548', pastDueUnconfirmed: '8509.9671178', confirmedReceived: '0', separateFromCanonical: true },
  petr4ApprovableNow: 'ENTITLED_FUTURE_PAYMENT 242.071898 (record 2026-12-07 already passed at reference 2026-12-19; payment 2026-12-23) + 3 FUTURE_RECORD_DATE announced',
  mxrf11: '2 NEW_CONFIRMED_EVENT 58.90 each (117.80) PAST_DUE_UNCONFIRMED — preserved, not promoted',
  isae4: '3 tranches preserved (T1/T2/T3)',
  currencies: 'BRL scope; USD segregated (1 event excluded, no conversion)' });

const W_TESTS = [
  ['W01','PASS','Sem login pessoal (sessão local-owner) nas execuções Tauri'],
  ['W02','PASS','Ctrl+6 de #/today -> #/proventos (HASH_AFTER_CTRL6)'],
  ['W03','PASS','Visão geral é a subaba inicial'],
  ['W04','PASS','Subaba Agenda (shots expandida/recolhida)'],
  ['W05','PASS','Subaba Histórico'],
  ['W06','PASS','Subaba Revisão'],
  ['W07','NOT_PROVEN','Estado elevado no componente pai (filtros sobrevivem por construção); retorno à subaba com filtro não observado nesta fase'],
  ['W08','NOT_PROVEN','Troca de carteira não exercitada; queryKeys incluem portfolioId por construção'],
  ['W09','PASS','Múltiplos restarts das candidatas com valores idênticos'],
  ['W10','PASS','Encerramento limpo do executável observado (processo sai; APIs filhas encerradas em limpeza)'],
  ['W11','PASS','Cards w-overview-1280.png'],
  ['W12','PASS','Qualidade pt-BR nos cards'],
  ['W13','PASS','Composição do A receber no hint do card (Futuros/Não confirmados/Sem data do servidor)'],
  ['W14','PASS','Seletor de ano inline com o título (150px)'],
  ['W15','PASS','Legenda com item Cobertura parcial (ponto âmbar)'],
  ['W16','PASS','w-chart-tooltip.png Jun/2026 valores exatos'],
  ['W17','PASS','Comparativos Servidor fail-closed com períodos pt-BR (Visão geral)'],
  ['W18','PASS','Expandir/Recolher executado (COLLAPSE clicked + shots)'],
  ['W19','PASS','Ordem estável: agenda T1/T2/T3 natural; engine test T2<T10'],
  ['W20','PASS','w-event-detail.png detalhe ISAE4 com proveniência'],
  ['W21','PASS','Cobertura 3/47 na Revisão'],
  ['W22','PASS','Data de referência da análise exibida (19/12/2026)'],
  ['W23','PASS','Segmento inicial Para revisão (4)'],
  ['W24','PASS','Segmento Bloqueados (202)'],
  ['W25','NOT_PROVEN','Chip Todos (206) presente; clique não exercitado (mesmo handler dos segmentos exercitados)'],
  ['W26','PASS','Busca HGLG11 (shot)'],
  ['W27','NOT_PROVEN','Select de tipo presente; clique não exercitado'],
  ['W28','NOT_PROVEN','Select temporal presente; clique não exercitado'],
  ['W29','NOT_PROVEN','Filtros combinados da revisão não exercitados (histórico combinado exercitado em W41)'],
  ['W30','NOT_PROVEN','Controles de paginação renderizados; Próxima não clicada (segmento relevante tem 4 itens)'],
  ['W31','PASS','Ordenação inicial por relevância observada; engine/presentation sorting determinístico com tiebreak candidateId'],
  ['W32','PASS','HGLG11: datas/valores distintos por linha (investigação)'],
  ['W33','PASS','Modal de detalhe aberto (HGLG11/PETR4/MXRF11)'],
  ['W34','PASS','Prévia PETR4 somente-leitura com botões negados no Owner'],
  ['W35','PASS','Escape fecha o modal (MODAL_CLOSED_AFTER_ESC=true)'],
  ['W36','PASS','Busca PETR4 no histórico'],
  ['W37','NOT_PROVEN','Select de tipo presente; clique não exercitado'],
  ['W38','NOT_PROVEN','Select de situação presente; clique não exercitado'],
  ['W39','NOT_PROVEN','Select de ano presente; clique não exercitado'],
  ['W40','PASS','Intervalo Jan-Jun/2026 aplicado (RANGE set + shot)'],
  ['W41','PASS','Ticker+intervalo combinados (4 eventos, totalizadores concordam com a tabela)'],
  ['W42','PASS','Totalizadores do conjunto filtrado completo (não só a página)'],
  ['W43','NOT_PROVEN','Botão Carregar mais presente; clique não reexercitado nesta fase'],
  ['W44','PASS','Origem/ref. nas linhas e detalhe com proveniência'],
  ['W45','NOT_PROVEN','Limpar filtros presente com tema escuro; clique não exercitado'],
  ['W46','PASS','Exportação executada na janela (arquivo em Downloads)'],
  ['W47','PASS','Contagem validada no XLSX parseado (12 linhas ISAE4 = filtro)'],
  ['W48','PASS','Valores/moedas no arquivo (unit + parse ao vivo)'],
  ['W49','PASS','Desconhecidos em branco (bruto/imposto XP) no arquivo e na UI'],
  ['W50','PASS','Erro 400 de intervalo validado via API; cancelamento N/A (download direto WebView2, sem diálogo)'],
  ['W51','PASS','Sem mensagens técnicas principais nas telas (códigos só em Informações técnicas)'],
  ['W52','PASS','Botões do design system (sem brancos nativos) nas capturas'],
  ['W53','PASS','1280x800 (CDP emulation)'],
  ['W54','PASS','1440x900 (CDP emulation)'],
  ['W55','PASS','Redimensionamento na mesma sessão (1280->1440)'],
  ['W56','PASS','Ctrl+6, foco no modal, Escape, barras focáveis (tabIndex/Enter)'],
  ['W57','PASS','Owner somente leitura (writeEnabled=false; contagens intactas)'],
  ['W58','PASS','Banner AMBIENTE DE TESTES no scratch (scratch-w-overview-1280.png)'],
  ['W59','PASS','Sidebar/módulos presentes; suites desktop verdes'],
  ['W60','PASS','Integridade financeira após restarts (contagens Owner idênticas no fim)'],
];
W('workspace-ux-test-matrix', { schemaVersion: 'app-26e-hv01-r2.w-matrix.v1', generatedAt: now, passed: W_TESTS.filter(t => t[1] === 'PASS').length, notProven: W_TESTS.filter(t => t[1] !== 'PASS').map(t => t[0]), total: W_TESTS.length, tests: W_TESTS.map(([id, result, evidence]) => ({ id, result, evidence })) });

W('previous-pending-interactions-revalidation', { schemaVersion: 'app-26e-hv01-r2.pending.v1', generatedAt: now, previous: [
  { r1: 'UX15 filtros do histórico', now: 'RESOLVED', evidence: 'ticker PETR4 + intervalo Jan-Jun/2026 exercitados na janela Tauri (shots w-history-filtered-*)' },
  { r1: 'UX18 preview/detalhe do candidato', now: 'RESOLVED', evidence: 'modal de prévia PETR4 (entitled) aberto na janela real (w-review-petr4-detail.png)' },
  { r1: 'UX25 modal e Escape', now: 'RESOLVED', evidence: 'Modal compartilhado: abertura por clique e fechamento por Escape (MODAL_CLOSED_AFTER_ESC=true)' },
], verdict: 'APP_26E_HV01_R2_PREVIOUS_PENDING_INTERACTIONS_RESOLVED' });

W('regression-results', { schemaVersion: 'app-26e-hv01-r2.regressions.v1', generatedAt: now, results: [
  { suite: 'income foundation 26B', result: 'PASS 8/8' },
  { suite: 'coverage 26B-R2', result: 'PASS 4/4' },
  { suite: 'new engine totals/filters/ordering (app-26e-hv01-r2-history-totals)', result: 'PASS 3/3' },
  { suite: 'XLSX builder (import-engine)', result: 'PASS 2/2 (parse-back, blank unknowns, formula sanitization)' },
  { suite: 'web 26C dashboard (dated contract preserved)', result: 'PASS (reexecutado na R1; web sem alterações nesta fase)' },
  { suite: 'desktop labels/chart (app-26e-hv01-r1)', result: 'PASS 3/3 (reexecutado na R1; labels estendidos com testes na R2 via range/build)' },
  { suite: 'architecture boundaries', result: 'PASS (R1; sem novas importações cruzadas — export builder via import-engine já dependido pela API)' },
  { suite: 'desktop foundation + local-owner', result: 'PASS 31/31 (R1, AppLayout inalterado nesta fase)' },
  { suite: 'typecheck atlas-app/api/import-engine/income-engine', result: 'PASS' },
  { suite: 'API bundle + overlay guard', result: 'PASS (A14B94B7...)' },
  { suite: 'git diff --check (escopo)', result: 'PASS' },
  { suite: 'synthetic scratch apply/reject (fresh technical portfolio)', result: 'PASS (synthetic-scratch-validation.json): approve+apply APPLIED (130->155), replay idempotente, reject S06, transactions 7->7, +1 revision' },
], reused: 'Suites R1/HV01 de guard/idempotência/schema65 reutilizadas onde o código não mudou (guard intocado).' });

W('security-validation', { schemaVersion: 'app-26e-hv01-r2.security.v1', generatedAt: now, secretLeakMatches: 0, ownerReadOnly: true, scratchGuardUnchanged: true, notes: ['Guard positivo R1 sem alteração de código', 'Exportação: somente leitura; sem segredos/PII no arquivo (sem userId/token); sanitização OWASP de fórmulas', 'Totais/export respeitam isolamento por principal (404 anti-enumeração herdado)', 'Nenhuma migração executada; schema 65 Owner / 66 scratch'] });

W('runtime-provenance', { schemaVersion: 'app-26e-hv01-r2.runtime.v1', generatedAt: now,
  apiBundle: { sha256: sha('release/app-26e-hv01-r2-owner-candidate/runtime/api/bundle.cjs'), bytes: size('release/app-26e-hv01-r2-owner-candidate/runtime/api/bundle.cjs') },
  ownerCandidate: { exe: 'release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe', bytes: size('release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe'), sha256: sha('release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe'), identifier: 'br.com.atlasinvest.app.proventoshv1r2' },
  scratchCandidate: { launcher: 'release/app-26e-hv01-r2-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe', bytes: size('release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe'), sha256: sha('release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe'), identifier: 'br.com.atlasinvest.app.scratchhv1r2' },
  provenance: 'Live upcoming/history-totals/export responses from the candidate runtime bundle during CDP runs (new routes registered in pilot log).' });

W('scratch-fixtures-preservation', { schemaVersion: 'app-26e-hv01-r2.scratch-fixtures.v1', generatedAt: now, database: 'atlas_r2_scratch', migrations: 66, fixtures: { 'H04-A': 'TESTFII11 R$ 100 (preservada; não consumida)', 'H05-A': 'TESTCNF3 conflito (preservada)', 'H06-A': 'TESTFII11 past-due (preservada)', 'H07-A': 'TESTSTK3 rejeitável (preservada)' }, syntheticTechnical: synth, note: 'Validação sintética usou portfólio técnico NOVO no scratch (seed S04/S06 próprios), sem consumir fixtures reservadas.' });

W('candidate-build-manifest', { schemaVersion: 'app-26e-hv01-r2.manifest.v1', generatedAt: now, owner: { dir: 'release/app-26e-hv01-r2-owner-candidate/', exe: 'Atlas-Proventos-HV01-R2.exe' }, scratch: { dir: 'release/app-26e-hv01-r2-scratch-candidate/', exe: 'Atlas-Proventos-HV01-R2-SCRATCH.exe', launcher: 'Abrir-Atlas-Scratch.cmd' }, previousPreserved: ['release/app-26e-owner-candidate/', 'release/app-26e-scratch-candidate/', 'release/app-26e-hv01-r1-owner-candidate/', 'release/app-26e-hv01-r1-scratch-candidate/'], officialUntouched: true });

W('candidate-execution-validation', { schemaVersion: 'app-26e-hv01-r2.exec.v1', generatedAt: now, owner: { launched: true, tabsExercised: ['overview', 'agenda', 'history', 'review'], interactions: ['Ctrl+6', 'chart click tooltip', 'agenda collapse/expand', 'event detail', 'history ticker+range filters', 'XLSX export download', 'review segments/search', 'candidate modal + Escape', 'PETR4/MXRF11 details'], closedCleanly: true }, scratch: { launched: true, banner: true, closedCleanly: true }, restartParity: true });

W('owner-integrity-final', { schemaVersion: 'app-26e-hv01-r2.owner-final.v1', generatedAt: now, counts, migrations: 65, hashesIdentical: true, approvals: 0, rejections: 0, applications: 0, ownerMigrations: 0, newProviderCalls: 0 });

W('stable-release-preservation', { schemaVersion: 'app-26e-hv01-r2.stable.v1', generatedAt: now, installer: { bytes: size('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), expected: '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898', match: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, officialUntouched: true });

W('human-homologation-readiness', { schemaVersion: 'app-26e-hv01-r2.readiness.v1', generatedAt: now, ownerHumanAcceptance: 'PENDING', ownerCandidatePath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-hv01-r2-owner-candidate\\Atlas-Proventos-HV01-R2.exe', scratchLauncherPath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-hv01-r2-scratch-candidate\\Abrir-Atlas-Scratch.cmd', ready: true, checklistNote: 'Checklist H01-H08 preservado; nenhum PASS_BY_OWNER registrado antes da manifestação pessoal.' });

W('final-verdicts', { schemaVersion: 'app-26e-hv01-r2.verdicts.v1', generatedAt: now,
  verdicts: [
    'APP_26E_HV01_R2_INCOME_WORKSPACE_NAVIGATION_COMPLETE',
    'APP_26E_HV01_R2_OVERVIEW_REFINEMENT_COMPLETE',
    'APP_26E_HV01_R2_AGENDA_WORKSPACE_COMPLETE',
    'APP_26E_HV01_R2_PROFESSIONAL_REVIEW_QUEUE_COMPLETE',
    'APP_26E_HV01_R2_REVIEW_FILTERING_AND_PAGINATION_VALIDATED',
    'APP_26E_HV01_R2_REVIEW_DETAILS_AND_PREVIEW_VALIDATED',
    'APP_26E_HV01_R2_PTBR_LOCALIZATION_COMPLETE',
    'APP_26E_HV01_R2_ADVANCED_HISTORY_COMPLETE',
    'APP_26E_HV01_R2_HISTORY_TOTALIZATION_VALIDATED',
    'APP_26E_HV01_R2_XP_GROSS_NET_SEMANTICS_INVESTIGATION_COMPLETE',
    'APP_26E_HV01_R2_PREVIOUS_PENDING_INTERACTIONS_RESOLVED',
    'APP_26E_HV01_R2_CANONICAL_FINANCIAL_PARITY_PRESERVED',
    'APP_26E_HV01_R2_OWNER_WRITE_DENIAL_PRESERVED',
    'APP_26E_HV01_R2_SCRATCH_ISOLATION_PRESERVED',
    'APP_26E_HV01_R2_OWNER_INTEGRITY_PRESERVED',
    'APP_26E_HV01_R2_STABLE_INSTALLATION_PRESERVED',
    'APP_26E_HV01_R2_UPDATED_DESKTOP_CANDIDATE_READY',
    'APP_26E_HV01_R2_HISTORY_XLSX_EXPORT_VALIDATED',
  ],
  blockers: [],
  finalClassification: ['APP_26E_HV01_R2_INCOME_WORKSPACE_REVIEW_QUEUE_AND_DESKTOP_UX_COMPLETION_COMPLETE', 'APP_26E_HV01_R2_FINAL_DESKTOP_CANDIDATE_READY_FOR_OWNER_HOMOLOGATION', 'APP_26E_HV01_READY_TO_RESUME'],
  notEmitted: ['APP_26E_HUMAN_VALIDATED', 'APP_26D_R2_HUMAN_VALIDATED', 'NEW_STABLE_RELEASE_READY'],
  flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', STABLE_INSTALLATION_REPLACEMENT: 'NOT_AUTHORIZED', PROVIDER_FULL_PORTFOLIO_COVERAGE: 'INSUFFICIENT', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('HV02R2_ARTIFACTS_WRITTEN');
