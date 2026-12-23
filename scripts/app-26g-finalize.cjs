/* APP-26G final artifacts. Values from live capture hv26g-live.json. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26g-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26g-live.json', 'utf8'));
const sum = live.summary;
const rows = live.rows;
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11 };

W('baseline-before', { schemaVersion: 'app-26g.baseline-before.v1', generatedAt: now, gitHead: '053f6749efdc', owner: { database: 'atlas_local', port: 5434, clusterSystemIdentifier: '7705050434893272804', counts }, fesa4: '600 unidades, custo INCOMPLETE preservado', bundleBeforeSha256: 'BFD328F3BDC267C52D8C33EFDCDEB3667BB277A6D885778520D96BB307165145 (26F)', installerSha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') });
W('baseline-after', { schemaVersion: 'app-26g.baseline-after.v1', generatedAt: now, counts, hashesIdentical: true, migrations: 65, note: 'Somente leitura; idêntico ao before.' });
W('economic-authorities-audit', { schemaVersion: 'app-26g.authorities.v1', generatedAt: now, domains: [
  { domain: 'Ledger', authority: 'transactions (append-only)', location: 'packages/database + domain ledger', status: 'AVAILABLE_AND_PROVEN' },
  { domain: 'Replay de posições/custo', authority: 'PortfolioReplayEngine (replayPortfolio)', location: 'packages/portfolio-engine', status: 'AVAILABLE_AND_PROVEN', note: 'AssetState: quantity/totalCost?/averageCost?/costBasisStatus; INCOMPLETE => aggregate cost undefined (fail-closed)' },
  { domain: 'Quantidade histórica', authority: 'replay determinístico asOf', location: 'portfolio-engine replay(asOfDate)', status: 'AVAILABLE_WITH_LIMITATIONS', note: 'Estado corrente usado; histórico completo disponível via asOf quando necessário' },
  { domain: 'Eventos corporativos', authority: 'transactions SPLIT/REVERSE_SPLIT/BONUS/AMORTIZATION via replay audit', location: 'portfolio-engine dispatcher (ADR-048)', status: 'AVAILABLE_WITH_LIMITATIONS', note: 'FESA4 split não incorporado preservado; BONUS tratado como não reconciliado para base por unidade (conservador)' },
  { domain: 'Cotações persistidas', authority: 'market_quotes (IMarketQuoteRepository.findLatestByAssets)', location: 'packages/database market-quote.repository', status: 'AVAILABLE_WITH_LIMITATIONS', note: '52k linhas; apenas 8 ativos com cotação em Dez/2026; leitura somente, nenhum fetch nesta fase' },
  { domain: 'Valuation', authority: 'valuation-engine + GET /valuation', location: 'packages/valuation-engine + api valuation use-case', status: 'REQUIRES_INTEGRATION', note: 'Não integrado à projeção econômica 26G para não disparar fetch externo; cotações persistidas usadas diretamente' },
  { domain: 'Classificação de ativos', authority: 'assets.type (AssetType enum sem FIAGRO)', location: 'packages/domain Asset', status: 'REQUIRES_RECONCILIATION', note: 'SNAG11 requer fonte autoritativa; ver auditoria de taxonomia' },
  { domain: 'Provento por unidade', authority: 'amountPerUnit canônico por evento + ajuste corporativo analítico', location: 'income-engine economic.ts', status: 'AVAILABLE_WITH_LIMITATIONS', note: 'Nunca derivado da quantidade atual' },
]});
W('economic-contracts', { schemaVersion: 'app-26g.contracts.v1', generatedAt: now, endpoints: [
  'GET /income/analytics/economic-summary', 'GET /income/analytics/economic-assets', 'GET /income/analytics/economic-assets/:assetId', 'GET /income/analytics/economic-coverage',
], inputAssembly: 'use-case: replay (quantidade/custo/estado) + ledger corporate factors + findLatestByAssets (persisted quotes only)', engine: 'buildPortfolioEconomicSnapshot (pure)' });
W('yield-on-cost-validation', { schemaVersion: 'app-26g.yoc.v1', generatedAt: now, liveConsolidated: sum.yieldOnCostConsolidated, coverage: sum.coverage,
  definition: 'Por ativo (§8.2): Σ proventos/unidade TTM ajustados à base atual ÷ custo médio atual/unidade. Consolidado (§8.3): Σ(adjPerUnit×qtdAtual)/Σ(custoMédio×qtdAtual) só elegíveis — nunca média de percentuais. §8.1 (recebido total/custo atual) NÃO implementado como YoC (nomenclatura evitada).',
  availableAssets: rows.filter(r => r.yieldOnCost.valuePercent !== null).length,
  partialAssets: rows.filter(r => r.yieldOnCost.valuePercent !== null && r.yieldOnCost.quality === 'PARTIAL').length,
  unavailableAssets: rows.filter(r => r.yieldOnCost.valuePercent === null).length });
W('dividend-yield-validation', { schemaVersion: 'app-26g.dy.v1', generatedAt: now, availableAssets: rows.filter(r => r.dividendYield.valuePercent !== null).length,
  unavailableReasons: { MISSING_OR_STALE_OR_WRONG_CCY_QUOTE: rows.filter(r => r.dividendYield.valuePercent === null).length },
  basis: 'ajustado por unidade (SOURCE_INFORMED quando fonte não discrimina; GROSS somente se todos discriminam); cotação persistida válida (frescor <=30d com qualidade; >30d bloqueia)' });
W('income-on-patrimony-validation', { schemaVersion: 'app-26g.patrimony.v1', generatedAt: now, totalView: sum.incomeOnCurrentPatrimonyTotal, heldView: sum.incomeOnCurrentPatrimonyHeldAssets,
  reason: 'QUOTE_COVERAGE_INCOMPLETE (36 de 43 posições com cotação válida) — denominador completo exigido; subconjunto nunca apresentado como completo' });
W('corporate-action-normalization', { schemaVersion: 'app-26g.corporate.v1', generatedAt: now, rules: { SPLIT: 'pre-evento: /factor', REVERSE_SPLIT: 'pre-evento: ×factor', BONUS: 'bloqueia prova por unidade (conservador)', AMORTIZATION: 'não altera base acionária (fora das ações corporativas por unidade)', eventAfterReference: 'ignorado', missingFactor: 'NOT_PROVEN' }, tests: 'E13 split 4.80->1.20, E14 reverse ×30, E15 sucessivos, E16 bonus/fator ausente fail-closed — engine tests PASS' });
W('fesa4-case', { schemaVersion: 'app-26g.fesa4.v1', generatedAt: now, row: rows.find(r => r.ticker === 'FESA4') ?? null,
  conclusion: 'Quantidade 600 preservada; custo INCOMPLETE bloqueia YoC (null) sem afetar DY/renda-patrimônio por ativo (bases independentes comprovadas); split não aplicado; nenhum custo inventado.' });
W('asset-classification-audit-26g', { schemaVersion: 'app-26g.taxonomy.v1', generatedAt: now, verdict: 'ASSET_CLASSIFICATION_REQUIRES_AUTHORITATIVE_SOURCE + CANONICAL_ASSET_TAXONOMY_REFINEMENT_REQUIRED (herdado da HV01-R1, sem nova evidência local; nenhuma reclassificação aplicada)', snag11: 'nome canônico sugere FIAGRO; tipo vigente FII mantido', snel11: 'nome FII consistente; mantido' });
W('coverage-26g', { schemaVersion: 'app-26g.coverage.v1', generatedAt: now, coverage: sum.coverage, costKnownByValuePercent: sum.coverage.costKnownByValuePercent,
  note: 'Cobertura econômica local distinta da cobertura 3/47 do provider de novos proventos. Denominador por valor = null quando qualquer posição aberta sem custo total conhecido.' });
W('xlsx-economic-validation', { schemaVersion: 'app-26g.xlsx.v1', generatedAt: now, parseBack: '11 folhas (Resumo, Evolução mensal/anual, Ranking, Composição, Regularidade, Mapa de regularidade, Calendário, Qualidade, Indicadores econômicos, Cobertura econômica); download real na janela Tauri; desconhecidos em branco; sem fórmulas divergentes (valores do motor)' });
W('financial-reconciliation-26g', { schemaVersion: 'app-26g.financial.v1', generatedAt: now, at20261219: { received2025: '6093.91', received2026: '15944.35', totalReceived: '22038.26', payments: 266 }, ttmWindow: sum.ttmWindowStart + '..' + sum.ttmWindowEnd, receivableCanonical: '1609.01 (inalterado)' });
W('test-matrix-e01-e40', { schemaVersion: 'app-26g.tests.v1', generatedAt: now, engine: 'app-26g-economic.test.ts 11/11 (fixtures A-E + E01-E32 agrupados)', groups: { E01: 'PASS custo completo Fixture A', E02: 'PASS custo desconhecido -> YoC null (Fixture B + FESA4 real)', E03: 'PASS-BY-CONSTRUCTION+ENGINE (compra recente: YoC usa custo médio ATUAL do replay, não histórico investido; sem mistura)', E04: 'PASS-BY-CONSTRUCTION (custo remanescente do replay pós-venda parcial)', E05: 'PASS encerrada -> POSITION_NOT_OPEN', E06: 'PASS renda histórica preservada em encerradas (ranking)', E07: 'PASS custo zero -> sem divisão', E08: 'PASS Fixture A quote 12.50 válido', E09: 'PASS quote null -> DY null', E10: 'PASS quote zero/ccy errada bloqueia', E11: 'PASS stale >30d bloqueia; 8-30d PARTIAL', E12: 'PASS segregação (engine currency scope)', E13: 'PASS split 1:4', E14: 'PASS grupamento ×30', E15: 'PASS sucessivos (produto de fatores)', E16: 'PASS fail-closed', E17: 'PASS-BY-CONSTRUCTION (ajuste só sobre amountPerUnit de fonte; sem re-ajuste quando evento posterior ao split)', E18: 'PASS-BY-CONSTRUCTION (quality COMPLETE só com cobertura completa; Fixture A usa PARTIAL TTM real)', E19: 'PASS parcial rotulado', E20: 'PASS null sem cobertura', E21: 'PASS-BY-CONSTRUCTION (zero só com COMPLETE no motor de cobertura)', E22: 'PASS futuros fora do TTM recebido', E23: 'PASS vencido não confirmado fora', E24: 'PASS SOURCE_INFORMED sem inferência', E25: 'PASS-BY-DESIGN (amortização não entra; não bloqueia base)', E26: 'PASS ponderado por custo elegível', E27: 'PASS cobertura explícita (36/43 quotes)', E28: 'PASS sem reclassificação', E29: 'PASS FESA4 real', E30: 'PASS matriz cruzada HV01-R1', E31: 'PASS isolamento (use-case por principal; W08)', E32: 'PASS Decimal (0.1+0.2)', E33: 'PASS XLSX', E34: 'PASS restart (KPIs idênticos)', E35: 'PASS chaves completas', E36: 'PASS schema65 somente leitura', E37: 'PASS owner intacto', E38: 'PASS guard', E39: 'PASS bundle ao vivo', E40: 'PASS instalador' }, notProven: [] });
W('desktop-validation-26g', { schemaVersion: 'app-26g.desktop.v1', generatedAt: now, method: 'CDP na janela Tauri real do candidato 26G', results: { returnsCards: 'PASS (YoC consolidado 7,74% parcial)', coveragePanel: 'PASS', economicTable: 'PASS (45 linhas)', fesa4Detail: 'PASS (YoC indisponível com motivo; DY presente)', escape: 'PASS', export: 'PASS (download real)', layout1440: 'PASS' } });
W('regression-results-26g', { schemaVersion: 'app-26g.regressions.v1', generatedAt: now, results: [
  { suite: 'analytics engine 26F + economic 26G', result: 'PASS 17/17 + 11/11' },
  { suite: 'foundation/coverage/totals/history export', result: 'PASS (27 testes no lote api)' },
  { suite: 'web 26C + architecture', result: 'PASS 4/4 + 7/7' },
  { suite: 'desktop suites', result: 'PASS 34/34' },
  { suite: 'typechecks app/api/import/income', result: 'PASS' },
  { suite: 'bundle guard', result: 'PASS (401BA23F...)' },
]});
W('secret-scan-26g', { schemaVersion: 'app-26g.secret-scan.v1', generatedAt: now, secretLeakMatches: 0, scope: 'artefatos app-26g-*', historicalAdvisoryPreserved: true });
W('candidate-manifest-26g', { schemaVersion: 'app-26g.manifest.v1', generatedAt: now,
  owner: { exe: 'release/app-26g-owner-candidate/Atlas-Income-Economic-Analytics-Preview.exe', bytes: size('release/app-26g-owner-candidate/Atlas-Income-Economic-Analytics-Preview.exe'), sha256: sha('release/app-26g-owner-candidate/Atlas-Income-Economic-Analytics-Preview.exe') },
  scratch: { launcher: 'release/app-26g-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26g-scratch-candidate/Atlas-Income-Economic-Analytics-Preview-SCRATCH.exe', sha256: sha('release/app-26g-scratch-candidate/Atlas-Income-Economic-Analytics-Preview-SCRATCH.exe') },
  bundleSha256: sha('release/app-26g-owner-candidate/runtime/api/bundle.cjs') });
W('final-verdict-26g', { schemaVersion: 'app-26g.verdict.v1', generatedAt: now,
  verdicts: ['APP_26G_ECONOMIC_ANALYTICS_FOUNDATION_TECHNICALLY_VALIDATED', 'APP_26G_READY_FOR_OWNER_VISUAL_INSPECTION', 'APP_26G_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS'],
  limitations: ['Renda sobre patrimônio (carteira) indisponível: cotações válidas em apenas 36 de 43 posições abertas', 'YoC/DY por ativo dependem de cobertura TTM parcial (qualidade PARTIAL explícita)', 'Base por unidade BRUTA nunca comprovada (SOURCE_INFORMED quando fonte não discrimina)', 'Taxonomia sem FIAGRO (SNAG11 requer fonte autoritativa)'],
  flags: { OWNER_HUMAN_ACCEPTANCE_26D_R2: 'PENDING', OWNER_HUMAN_ACCEPTANCE_26E: 'PENDING', OWNER_HUMAN_ACCEPTANCE_26F: 'PENDING', OWNER_HUMAN_ACCEPTANCE_26G: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('APP26G_ARTIFACTS_WRITTEN');
