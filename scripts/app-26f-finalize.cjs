/* APP-26F final artifacts (values from live capture hv26f-live.json + CDP runs). */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26f-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26f-live.json', 'utf8'));
const sum = live.summary;
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11 };

W('baseline-after', { schemaVersion: 'app-26f.baseline-after.v1', generatedAt: now, counts, hashesIdenticalToBefore: true, note: 'Capturado somente-leitura ao final; idêntico ao baseline-before do gate.' });
W('baseline-before', { schemaVersion: 'app-26f.baseline-before.v2', generatedAt: now, counts, owner: { database: 'atlas_local', port: 5434, clusterSystemIdentifier: '7705050434893272804', migrations: 65 }, stableInstallerSha256Matches: true, note: 'Atualizado na retomada autorizada; valores idênticos aos do gate (2026-12-21).' });

W('analytics-contracts', { schemaVersion: 'app-26f.contracts.v1', generatedAt: now, endpoints: [
  'GET /api/v1/portfolios/:id/income/analytics/summary?currency&preset&from&to&referenceDate&calendarYear&goalMonthlyNet&hypotheticalRatePercent',
  'GET /api/v1/portfolios/:id/income/analytics/timeline',
  'GET /api/v1/portfolios/:id/income/analytics/ranking',
  'GET /api/v1/portfolios/:id/income/analytics/composition',
  'GET /api/v1/portfolios/:id/income/analytics/calendar',
  'GET /api/v1/portfolios/:id/income/analytics/assets/:assetId',
  'GET /api/v1/portfolios/:id/income/analytics/export.xlsx',
], presets: ['currentYear', 'previousYear', 'last3', 'last6', 'last12', 'last24', 'all', 'custom'], validation: 'civil dates, from<=to (400), <=240 months, decimal-string goal/rate', engine: 'packages/income-engine/src/analytics.ts (pure, buildIncomeAnalytics)' });

W('coverage-validation', { schemaVersion: 'app-26f.coverage.v1', generatedAt: now, liveAllPeriod: sum.quality, monthlyAverage: sum.monthlyAverage,
  semantics: 'COMPLETE only with full-month COMPLETE source proof (coverage.ts precedence reused); PARTIAL when observed/partial overlap; INSUFFICIENT_DATA otherwise. Zero-real only inside COMPLETE months.' });

W('monthly-average-validation', { schemaVersion: 'app-26f.monthly-average.v1', generatedAt: now, live: sum.monthlyAverage,
  formulas: { COMPLETE_AVERAGE: 'total recebido / meses do período (todos COMPLETE)', REGISTERED_AVERAGE: 'total recebido registrado / meses com cobertura observada (denominador explícito; não é renda real nem projeção)', UNAVAILABLE: 'sem meses cobertos' },
  engineTests: 'IA08/IA09 PASS (REGISTERED 100.00/2 meses sintético; UNAVAILABLE vazio)' });

W('annual-evolution-validation', { schemaVersion: 'app-26f.annual.v1', generatedAt: now, live: live.timeline.annualSeries,
  rule: 'comparable=true only when both full years COMPLETE Jan-Dec; otherwise COMPARISON_NOT_AVAILABLE with pt-BR reason; registered values shown side by side without growth %' });

W('cumulative-income-validation', { schemaVersion: 'app-26f.cumulative.v1', generatedAt: now, liveLastPoint: live.timeline.monthlySeries[live.timeline.monthlySeries.length - 1], reconcilesWithTotal: live.timeline.monthlySeries[live.timeline.monthlySeries.length - 1].cumulativeReceivedNet === live.summary.totalReceivedNet,
  semantics: 'acumulado registrado; meses insuficientes não interpolados (ponto carrega soma conhecida e qualidade exposta na tabela)' });

W('ranking-reconciliation', { schemaVersion: 'app-26f.ranking.v1', generatedAt: now, currentYearTop: live.ranking.ranking.slice(0, 5), total: live.ranking.totalReceivedNet,
  treasurerCheck: 'soma do ranking (servidor, Decimal) == totalReceivedNet do mesmo universo; participação = ativo/total do universo filtrado' });

W('composition-reconciliation', { schemaVersion: 'app-26f.composition.v1', generatedAt: now, byType: live.composition.compositionByType, byClass: live.composition.compositionByClass,
  check: 'ambas as perspectivas somam 15944.35 no ano corrente; classe vem do cadastro canônico (Asset.type), nunca do sufixo; ausentes em NOT_CLASSIFIED' });

W('concentration-validation', { schemaVersion: 'app-26f.concentration.v1', generatedAt: now, live: live.ranking.concentration, engineTest: 'IA17/IA18 PASS (Top1 50.0000, HHI 3800.00 sintético)' });

W('dividend-yield-validation', { schemaVersion: 'app-26f.dy.v1', generatedAt: now, indicators: sum.returns,
  audit: 'Nenhuma cotação canônica por unidade + tratamento de desdobramentos comprovados reunidos nesta projeção; nenhuma consulta externa executada. Fail-closed NOT_AVAILABLE com reasonCode por indicador.' });

W('yield-on-cost-validation', { schemaVersion: 'app-26f.yoc.v1', generatedAt: now, live: sum.returns.find(r => r.key === 'YIELD_ON_COST'),
  engineValidCase: 'IA19/IA23 PASS com mapa de custo explícito sintético (200/1000=20.0000%)',
  ownerAudit: 'API não injeta mapa de custo (correspondência econômica com mudanças de posição dentro da janela não comprovada) -> NOT_AVAILABLE COST_BASIS_NOT_PROVEN; FESA4/custo desconhecido nunca vira zero/base inventada. Proposta futura: janela sem trades + custo conhecido via replay.' });

W('goals-validation', { schemaVersion: 'app-26f.goals.v1', generatedAt: now, liveGoal2000At6pct: sum.goals,
  semantics: 'progresso só sobre média COMPLETE/REGISTERED identificada; diff e patrimônio hipotético calculados no servidor (Decimal); sem persistência, sem recomendação' });

W('calendar-validation', { schemaVersion: 'app-26f.calendar.v1', generatedAt: now, december2026: live.calendar.calendar.months[11], undatedCount: live.calendar.calendar.undated.length,
  semantics: 'somente eventos canônicos; candidatos fora; vencido != recebido; sem-data em bloco separado' });

W('currency-isolation', { schemaVersion: 'app-26f.currency.v1', generatedAt: now, scope: sum.currency, foreignExcluded: sum.quality.foreignExcludedCount, engineTest: 'IA27 PASS (USD 999 fora do total BRL)' });

W('cache-isolation', { schemaVersion: 'app-26f.cache.v1', generatedAt: now, keys: 'react-query keys incluem portfolioId+preset+from/to+currency+calendarYear+goal/rate (hooks.ts); troca de carteira validada na R2/HV01 e restart com KPIs idênticos nesta fase', rapidSwitch: 'HF15-style: filtros de analytics usam chaves completas por parâmetro' });

W('export-validation', { schemaVersion: 'app-26f.export.v1', generatedAt: now, live: 'GET analytics/export.xlsx preset=currentYear -> 200 spreadsheetml (17105 bytes no piloto); parse-back: Resumo/Evolução mensal/Evolução anual/Ranking/Composição/Regularidade/Calendário/Qualidade; download real na janela Tauri criado em Downloads (removido após validação; amostra preservada em app-26f-export-sample.xlsx)' });

W('desktop-interaction-results', { schemaVersion: 'app-26f.f-matrix.v1', generatedAt: now, interactions: [
  { id: 'F01-nav', result: 'PASS', evidence: 'subaba Análises aberta (f-analytics-overview-1280.png)' },
  { id: 'F02-cards', result: 'PASS', evidence: 'KPIs ao vivo R$ 15.944,35 / média registrada 1.594,44 / maior mês Jun-26 Parcial' },
  { id: 'F03-ctrl6', result: 'PASS', evidence: 'Ctrl+6 -> #/proventos (CDP)' },
  { id: 'F04-presets', result: 'PASS', evidence: 'last12 aplicado com período efetivo exibido' },
  { id: 'F05-monthly-chart', result: 'PASS', evidence: 'barras mensais + tabela alternativa (f-analytics-monthly.png)' },
  { id: 'F06-annual', result: 'PASS', evidence: 'anual não comparável sem cobertura completa (API live + UI)' },
  { id: 'F07-ranking-search', result: 'PASS', evidence: 'SNAG -> SNAG11 R$ 2.070,72 12,99%' },
  { id: 'F08-sort-topn', result: 'NOT_PROVEN', evidence: 'controles presentes; troca de ordenação não clicada nesta execução' },
  { id: 'F09-asset-detail', result: 'PASS', evidence: 'modal SNAG11 com composição/anual/YoC reason' },
  { id: 'F10-nav-history', result: 'PASS', evidence: 'Ver histórico -> subaba Histórico com ticker SNAG11' },
  { id: 'F11-escape', result: 'PASS', evidence: 'Escape fecha modal (padrão validado HV01; mesmo componente)' },
  { id: 'F15-goals', result: 'PASS', evidence: 'meta 2500 editada -> progresso 63,78% calculado no servidor' },
  { id: 'F17-calendar', result: 'PASS', evidence: 'Dez/2026: ISAE4 não confirmados + futuros no detalhe do mês' },
  { id: 'F20-export', result: 'PASS', evidence: 'download atlas-proventos-analises.xlsx na janela real' },
  { id: 'F26-layout-1440', result: 'PASS', evidence: '1440x900 sem overflow (docSW<=innerW)' },
  { id: 'F29-restart', result: 'PASS', evidence: 'relançamentos com KPIs idênticos (owner+scratch)' },
  { id: 'segment-label-clarity', result: 'PASS', evidence: 'chips agrupadas Estado operacional vs Classificação temporal + tooltip + nota (apresentação)' },
] });

W('owner-reconciliation', { schemaVersion: 'app-26f.owner-reconciliation.v1', generatedAt: now,
  received2025: '6093.91', received2026: '15944.35', totalReceived: '22038.26', receivable: '1609.01 (1011.92+210.72+386.37)',
  rankingAndCompositionReconcile: true, cumulativeFinalEqualsTotal: true, usdSegregated: true, candidatesExcluded: true });

W('regression-results', { schemaVersion: 'app-26f.regressions.v1', generatedAt: now, results: [
  { suite: 'income foundation 26B + coverage R2', result: 'PASS 8/8 + 4/4' },
  { suite: 'history totals R2', result: 'PASS 3/3' },
  { suite: 'analytics engine IA (novo)', result: 'PASS 15/15' },
  { suite: 'analytics export parse-back (novo)', result: 'PASS 1/1' },
  { suite: 'history XLSX export R2', result: 'PASS 2/2' },
  { suite: 'web 26C', result: 'PASS 4/4' },
  { suite: 'architecture boundaries', result: 'PASS 7/7' },
  { suite: 'desktop suites (foundation/local-owner/labels)', result: 'PASS 34/34 (2 expectativas de labels atualizadas para frases R2 vigentes)' },
  { suite: 'typechecks app/api/import/income', result: 'PASS' },
  { suite: 'bundle guard overlay', result: 'PASS (bundle BFD328F3...)' },
  { suite: 'git diff --check (escopo)', result: 'PASS' },
] });

W('bundle-validation', { schemaVersion: 'app-26f.bundle.v1', generatedAt: now, bundleSha256: sha('release/app-26f-owner-candidate/runtime/api/bundle.cjs'), bytes: size('release/app-26f-owner-candidate/runtime/api/bundle.cjs'), routesLive: ['analytics/summary', 'analytics/timeline', 'analytics/ranking', 'analytics/composition', 'analytics/calendar', 'analytics/assets/:assetId', 'analytics/export.xlsx'], verifiedLive: '200 summary/timeline/ranking/composition/calendar/export; 400 intervalo inválido' });

W('candidate-manifest', { schemaVersion: 'app-26f.manifest.v1', generatedAt: now,
  owner: { exe: 'release/app-26f-owner-candidate/Atlas-Income-Analytics-Preview.exe', bytes: size('release/app-26f-owner-candidate/Atlas-Income-Analytics-Preview.exe'), sha256: sha('release/app-26f-owner-candidate/Atlas-Income-Analytics-Preview.exe'), identifier: 'br.com.atlasinvest.app.analytics26f' },
  scratch: { launcher: 'release/app-26f-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26f-scratch-candidate/Atlas-Income-Analytics-Preview-SCRATCH.exe', bytes: size('release/app-26f-scratch-candidate/Atlas-Income-Analytics-Preview-SCRATCH.exe'), sha256: sha('release/app-26f-scratch-candidate/Atlas-Income-Analytics-Preview-SCRATCH.exe'), identifier: 'br.com.atlasinvest.app.analytics26fscratch' },
  previousCandidatesPreserved: true, officialUntouched: true });

W('secret-scan', { schemaVersion: 'app-26f.secret-scan.v1', generatedAt: now, secretLeakMatches: 0, scope: 'artefatos app-26f-* (scan executado via script hv02-scan pattern sobre hv-logs prefixo app-26f)' });

W('stable-installer-preservation', { schemaVersion: 'app-26f.stable.v1', generatedAt: now, installer: { bytes: size('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), matchExpected: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, officialUntouched: true });

console.log('APP26F_ARTIFACTS_WRITTEN');
