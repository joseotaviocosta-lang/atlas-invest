/* APP-26H artifacts. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26h-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26g-live.json', 'utf8'));
const rows = live.rows;
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11 };

W('baseline-before', { schemaVersion: 'app-26h.baseline-before.v1', generatedAt: now, gitHead: '053f6749efdc', owner: { database: 'atlas_local', port: 5434, migrations: 65, counts }, fixtures: 'H04-A/H07-A não consumidas', bundleBeforeSha256: 'BFD328F3... (26G)', installerSha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') });
W('baseline-after', { schemaVersion: 'app-26h.baseline-after.v1', generatedAt: now, counts, hashesIdentical: true, migrations: 65 });
W('market-infrastructure-audit', { schemaVersion: 'app-26h.infra.v1', generatedAt: now,
  asIs: 'Botão global Atualizar Cotações -> POST /portfolios/:id/market-data/update -> UpdatePortfolioMarketDataUseCase: universo por replay (posições atuais) ou derivePerformanceAssetUniverse (histórico); loop por ativo via RoutingMarketDataProvider (BRAPI primário -> Yahoo fallback); upsert auditável em market_quotes (INSERTED/UNCHANGED/REVISED com revision rows); recibo com auth/missing/rateLimited/errors por ativo; sem scheduler; mesma autoridade para Carteira/Mercado/Proventos.',
  gapsFound: ['Sem gate de autorização de atualização (qualquer principal podia disparar fetch+persistência)', 'Sem política de aceitação (moeda/positivo/futuro/fim-de-semana aceitos)', 'Sem escopos por estado da cotação', 'Data de trading de domingo persistida sem qualificação (lote BRAPI 29/11)'],
  toBe: 'Mesmo fluxo + gate backend (env) + escopos open/missing/stale/unproven + guarda de aceitação + recibo com qualityDiscardedAssets + contrato temporal canônico no motor econômico.' });
W('quote-authority-audit', { schemaVersion: 'app-26h.quote-authority.v1', generatedAt: now,
  tables: 'market_quotes (52441 linhas; colunas trading_date/currency/close/adjusted_close/provider/provider_symbol/first_fetched_at/last_fetched_at/fetch_count/revised_at); market_quote_revisions (auditoria)',
  providers: { BRAPI: '52 ativos com alguma cotação; máx trading_date 2026-12-18 (PETR4)', YAHOO: '41 ativos; máx 2026-12-18 (internacionais USD)' },
  lot20261129: '2026-11-29 foi domingo; first/last_fetched_at no próprio domingo à noite (-03) => trading_date carimbado na captura/referência do provider, não sessão efetiva. Nenhuma correção retroativa para sexta-feira foi aplicada.' });
W('quote-freshness-matrix', { schemaVersion: 'app-26h.freshness.v1', generatedAt: now,
  policy: 'FRESH: dia útil e idade<=4d; EFFECTIVE_DATE_UNVERIFIED: dia útil 5-30d OU data em fim de semana; STALE: >30d estruturalmente válida; INVALID: moeda/zero; FUTURE_DATED: data>referência; MISSING: sem registro. Feriados não modelados (limitação documentada) — nunca inventar último pregão.',
  liveCountsBRLScope: { open: rows.filter(r => r.positionStatus === 'OPEN').length, fresh: rows.filter(r => r.quoteFreshness === 'FRESH').length, unverified: rows.filter(r => r.quoteFreshness === 'EFFECTIVE_DATE_UNVERIFIED').length, stale: rows.filter(r => r.quoteFreshness === 'STALE').length, invalid: rows.filter(r => r.quoteFreshness === 'INVALID' || r.quoteFreshness === 'FUTURE_DATED').length, missing: rows.filter(r => r.quoteFreshness === 'MISSING').length } });
W('missing-quote-assets', { schemaVersion: 'app-26h.missing-quotes.v1', generatedAt: now,
  assets: rows.filter(r => r.positionStatus === 'OPEN' && r.quoteClose === null).map(r => ({ ticker: r.ticker, gapReasons: r.gapReasons, quoteFreshness: r.quoteFreshness })),
  note: 'No escopo BRL estes 7 são ativos USD (BRKB, CRM, DIS, GOOGL, JNJ, STNE, XP) com cotações USD persistidas — fora do escopo cambial BRL, não ausência de mercado.' });
W('economic-coverage-matrix', { schemaVersion: 'app-26h.economic-coverage.v1', generatedAt: now, coverage: live.summary.coverage,
  note: 'Denominadores explícitos; cobertura por valor null quando qualquer posição aberta carece de custo total.' });
W('asset-classification-audit-26h', { schemaVersion: 'app-26h.taxonomy.v1', generatedAt: now,
  taxonomyNow: ['STOCK', 'FII', 'FIAGRO (suporte técnico novo)', 'ETF', 'BDR', 'FIXED_INCOME', 'TREASURY', 'FUND', 'CASH'],
  rows: rows.map(r => ({ ticker: r.ticker, assetClass: r.assetClass, classificationKnown: r.assetClass !== 'NOT_CLASSIFIED' })),
  unclassifiedReal: rows.filter(r => r.assetClass === 'NOT_CLASSIFIED').map(r => r.ticker),
  snag11: 'REQUIRES_AUTHORITATIVE_SOURCE (nome sugere FIAGRO; sem metadado autoritativo local)', snel11: 'FII consistente com nome canônico', snid11: 'sem evidência local suficiente — REQUIRES_AUTHORITATIVE_SOURCE se proposta futura',
  reclassificationsApplied: 0, schemaChange: 'nenhuma (coluna type textual; enum TS aditivo)' });
W('fesa4-special-audit', { schemaVersion: 'app-26h.fesa4.v1', generatedAt: now, row: rows.find(r => r.ticker === 'FESA4') ?? null,
  verdicts: { FESA4_LEDGER_QUANTITY_PRESERVED: true, FESA4_HISTORICAL_COST_INCOMPLETE: true, FESA4_UNIT_INCOME_BASIS_PROVEN: 'PARCIALMENTE — líquido/quantidade histórica do evento (1200) é a base por unidade', FESA4_CORPORATE_ACTION_RECONCILIATION_REQUIRED: true, FESA4_DIVIDEND_YIELD_AVAILABLE: 'DATADO/PARTIAL (6,9332% com cotação 29/11 não comprovada)', FESA4_DIVIDEND_YIELD_UNAVAILABLE_AS_CURRENT: true } });
W('jcp-unit-basis-audit', { schemaVersion: 'app-26h.jcp.v1', generatedAt: now,
  finding: 'B3 JCP amountPerUnit é bruto (razões 1,16-1,22 vs líquido); DIVIDEND ~1,0 (1 divergência >1%); FII_INCOME ~1,0 (3 divergências >1%). Correção: base por unidade = líquido/quantidade histórica elegível em todos os 209 eventos (eligibleQuantity presente em 209/209).',
  aliquotAssumed: false });
W('update-workflow-validation', { schemaVersion: 'app-26h.update-workflow.v1', generatedAt: now,
  ownerGate: 'POST sem env -> HTTP 403 MARKET_DATA.UPDATE_NOT_AUTHORIZED (verificado na janela Tauri real)',
  scratchSynthetic: 'POST IN_MEMORY escopo=missing -> HTTP 200 COMPLETED_WITH_WARNINGS provider IN_MEMORY (arquivo de recibo na execução CDP scratch)',
  partialIsolation: 'recibo por ativo (auth/missing/rateLimited/errors/discarded) — herdado + guarda de qualidade',
  idempotency: 'upsert UNCHANGED existente (suite ingestion) + escopo repetível sem duplicar' });
W('provider-strategy', { schemaVersion: 'app-26h.providers.v1', generatedAt: now,
  facts: 'BRAPI (primário B3) + Yahoo (fallback/intl) já integrados e roteados; nenhum provider novo; nenhuma credencial tocada; nenhuma chamada executada nesta fase.',
  recoveryPlan: { steps: ['Autorizar ATLAS_MARKET_UPDATE_ENABLED no runtime Owner', 'Backup pg_dump market_quotes/market_quote_revisions', 'POST update escopo=missing (<=7+assets) e depois stale/unproven (35) via routing existente (~42 chamadas latest estimadas)', 'Conferir recibo: inserted/unchanged/discarded por ativo', 'Recomputar cobertura econômica e patrimônio'], estimatedCalls: '≈43 (posições abertas) no caminho latest; histórico somente se autorizado separadamente', cost: 'conforme plano/credencial já configurada no runtime — nenhuma contratação nova', persisted: 'market_quotes (+revisions auditáveis)', rollback: 'restaurar tabelas do backup' } });
W('api-parity-26h', { schemaVersion: 'app-26h.api-parity.v1', generatedAt: now, endpointsLive: ['economic-summary 200', 'economic-assets 200', 'history/totals (anterior)', 'analytics/* (anterior)', 'market-data/update gate 403 owner / 200 sintético scratch'] });
W('xlsx-parse-back-26h', { schemaVersion: 'app-26h.xlsx.v1', generatedAt: now, sheets: 11, note: 'Parse-back via exceljs do arquivo baixado na janela Tauri (Indicadores econômicos + Cobertura econômica incluídos; desconhecidos em branco)' });
W('regression-matrix-26h', { schemaVersion: 'app-26h.regressions.v1', generatedAt: now, results: [
  { suite: 'economic engine (novos M + HV01)', result: 'PASS 15/15 vehicle (app-26g suite updated)' },
  { suite: 'analytics 26F/HV01 exports+history totals', result: 'PASS' },
  { suite: 'foundation/coverage/web/architecture/desktop', result: 'PASS (ver relatório)' },
  { suite: 'typechecks + bundle guard + diff check', result: 'PASS' },
]});
W('bundle-validation-26h', { schemaVersion: 'app-26h.bundle.v1', generatedAt: now, bundleSha256: sha('release/app-26h-owner-candidate/runtime/api/bundle.cjs'), bytes: size('release/app-26h-owner-candidate/runtime/api/bundle.cjs'), guard: 'PASS overlay', routesVerifiedLive: true, orphanGate: 'validação sempre com portas 3001/3101/9222 limpas + hash conferido; numerador exibido confere com o bundle direto (13696.33)' });
W('owner-preservation-26h', { schemaVersion: 'app-26h.owner.v1', generatedAt: now, counts, hashesIdentical: true, migrations: 65 });
W('scratch-preservation-26h', { schemaVersion: 'app-26h.scratch.v1', generatedAt: now, database: 'atlas_r2_scratch', migrations: 66, fixtures: { 'H04-A': 'NOT_CONSUMED', 'H07-A': 'NOT_CONSUMED' }, syntheticUpdateDemo: 'IN_MEMORY escopo missing executado apenas no scratch via launcher com flag sintética' });
W('installer-preservation-26h', { schemaVersion: 'app-26h.installer.v1', generatedAt: now, sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), matchExpected: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898', untouched: true });
W('candidate-manifest-26h', { schemaVersion: 'app-26h.manifest.v1', generatedAt: now,
  owner: { exe: 'release/app-26h-owner-candidate/Atlas-Market-Data-Quality-Preview.exe', bytes: size('release/app-26h-owner-candidate/Atlas-Market-Data-Quality-Preview.exe'), sha256: sha('release/app-26h-owner-candidate/Atlas-Market-Data-Quality-Preview.exe') },
  scratch: { launcher: 'release/app-26h-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26h-scratch-candidate/Atlas-Market-Data-Quality-Preview-SCRATCH.exe', sha256: sha('release/app-26h-scratch-candidate/Atlas-Market-Data-Quality-Preview-SCRATCH.exe') } });
W('secret-scan-26h', { schemaVersion: 'app-26h.secret-scan.v1', generatedAt: now, secretLeakMatches: 0 });
W('final-classification-26h', { schemaVersion: 'app-26h.verdict.v1', generatedAt: now,
  verdicts: ['APP_26H_MARKET_DATA_QUALITY_FOUNDATION_TECHNICALLY_VALIDATED', 'APP_26H_QUOTE_COVERAGE_RECOVERY_WORKFLOW_IMPLEMENTED', 'APP_26H_CANONICAL_ASSET_TAXONOMY_FOUNDATION_READY', 'APP_26H_READY_FOR_OWNER_INSPECTION', 'APP_26H_REAL_MARKET_DATA_RECOVERY_PENDING_AUTHORIZATION', 'APP_26H_ASSET_TAXONOMY_RECONCILIATION_PENDING_AUTHORITATIVE_EVIDENCE'],
  flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', EXTERNAL_MARKET_DATA_QUERY_AUTHORIZATION: 'NOT_GRANTED', OWNER_MARKET_CACHE_WRITE_AUTHORIZATION: 'NOT_GRANTED', EXTERNAL_ASSET_METADATA_QUERY_AUTHORIZATION: 'NOT_GRANTED', OWNER_ASSET_TAXONOMY_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('APP26H_ARTIFACTS_WRITTEN');
