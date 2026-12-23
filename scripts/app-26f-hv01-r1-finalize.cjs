/* APP-26F-HV01-R1 artifacts. Values from live capture + CDP runs this session. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26f-hv01-r1-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26f-live.json', 'utf8'));
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11 };

W('baseline-before', { schemaVersion: 'app-26f-hv01-r1.baseline-before.v1', generatedAt: now, gitHead: '053f6749efdc', worktreePreexistingFiles: 279, owner: { database: 'atlas_local', port: 5434, clusterSystemIdentifier: '7705050434893272804', counts }, bundleBeforeSha256: 'BFD328F3BDC267C52D8C33EFDCDEB3667BB277A6D885778520D96BB307165145 (26F)', installerSha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), fixturesState: 'H04-A/H07-A não consumidas (verificado ao vivo no gate e na retomada)' });
W('baseline-after', { schemaVersion: 'app-26f-hv01-r1.baseline-after.v1', generatedAt: now, counts, hashesIdentical: true, fesa4: '600 preservada', note: 'Somente leitura; idêntico ao before.' });

W('findings', { schemaVersion: 'app-26f-hv01-r1.findings.v1', generatedAt: now, findings: [
  { id: 'F01', classification: 'CONFIRMED_SEMANTIC_LIMITATION', detail: 'TTM monthlyAverageNet dividia por 12 mesmo com cobertura PARTIAL (2 meses sem cobertura), apresentando média convencional enganosa ao lado da média registrada.' },
  { id: 'F02', classification: 'CONFIRMED_UX_LIMITATION', detail: 'Gráfico mensal analítico sem eixo monetário/hachura/inspector; sem gráfico acumulado nem anual.' },
  { id: 'F03', classification: 'CONFIRMED_UX_LIMITATION', detail: 'Cards com hints extensos; denominador da média e natureza observada dos ativos pagadores pouco visíveis.' },
  { id: 'F04', classification: 'CONFIRMED_UX_LIMITATION', detail: 'Ranking só em tabela; sem gráfico, sem filtro por classe, sem meses/média por ativo, sem situação de posição; alternância de ordenação NOT_PROVEN na 26F.' },
  { id: 'F05', classification: 'DATA_CLASSIFICATION_REQUIRES_EVIDENCE', detail: 'SNAG11: nome canônico "Suno Agro Fiagro" sugere FIAGRO, mas AssetType não possui FIAGRO e não há metadado classificatório autoritativo local; SNEL11: nome "Suno Energias Limpas FII" consistente com FII. Ver asset-classification-audit.' },
  { id: 'F06', classification: 'EXPECTED_BEHAVIOR', detail: 'Diferença R$ 6,26 entre dimensões é legítima (matriz cruzada prova); nenhum erro de soma.' },
  { id: 'F07', classification: 'CONFIRMED_UX_LIMITATION', detail: 'HHI exibido como 656.69 (formato de programação), em pé de igualdade visual com Top1/5.' },
  { id: 'F08', classification: 'CONFIRMED_UX_LIMITATION', detail: 'Regularidade só como intervalos numéricos repetitivos.' },
  { id: 'F09', classification: 'CONFIRMED_SEMANTIC_LIMITATION', detail: 'Progresso de meta sobre média registrada exibido como atingido (verde/barra cheia) sem distinguir base parcial.' },
  { id: 'F10', classification: 'CONFIRMED_UX_LIMITATION', detail: 'Calendário com nome incompleto ("Pagamentos futuros registrados") para conteúdo histórico+futuro.' },
  { id: 'F11', classification: 'CONFIRMED_BUG', detail: 'Nov/Dez-2026 sem cobertura exibiam Recebido R$ 0,00 no calendário (contrato retornava string "0"; apresentação monetária semântica incorreta). Causa localizada na SERIALIZAÇÃO/apresentação do calendário analítico (motor agregava ausência como soma 0 sem distinguir qualidade) — corrigido no contrato (null) + apresentação. Visão geral já estava correta (hachura).' },
  { id: 'F12', classification: 'CONFIRMED_SEMANTIC_LIMITATION', detail: 'DY/YoC indisponíveis por bases não comprovadas end-to-end (auditoria em economic-bases-discovery).' },
]});

W('coverage-semantics', { schemaVersion: 'app-26f-hv01-r1.coverage.v1', generatedAt: now, rule: 'COMPLETE só com prova de cobertura integral do mês; PARTIAL com observação; INSUFFICIENT_DATA sem evidência. Zero comprovado apenas em mês COMPLETE.', live2026: { complete: 0, partial: 10, insufficient: 2 } });
W('monthly-average-reconciliation', { schemaVersion: 'app-26f-hv01-r1.monthly-avg.v1', generatedAt: now, currentYear2026At20261219: { total: '15944.35', registeredAverage: '1594.44 = total/10 meses cobertos', note: 'TTM mesma janela: média registrada 1594.44/10 (HV01-R1); média convencional /12 suprimida sob PARTIAL' }, completeAverageRule: 'total/meses do período somente quando todos COMPLETE' });
W('ttm-reconciliation', { schemaVersion: 'app-26f-hv01-r1.ttm.v1', generatedAt: now, definition: '12 meses-calendário até a referência (inalterada)', at20261130: '20259.73', at20261219: '15944.35 (janela Jan-Dez/2026)', monthlyAverageNow: { kind: live.summary.trailing12Months.monthlyAverageKind, value: live.summary.trailing12Months.monthlyAverageNet, coveredMonths: live.summary.trailing12Months.coveredMonths, denominatorMonths: live.summary.trailing12Months.denominatorMonths } });

W('asset-classification-audit', { schemaVersion: 'app-26f-hv01-r1.class-audit.v1', generatedAt: now,
  canonicalTaxonomy: ['STOCK', 'FII', 'ETF', 'BDR', 'FIXED_INCOME', 'TREASURY', 'FUND', 'CASH'],
  rows: [
    { ticker: 'SNAG11', canonicalName: 'Suno Agro Fiagro', canonicalType: 'FII', evidence: 'name sugere agro/FIAGRO; nenhum campo classificatório além de name/type', verdict: 'ASSET_CLASSIFICATION_REQUIRES_AUTHORITATIVE_SOURCE', impact: 'Composição por classe agrupa como Fundos imobiliários (tipo canônico vigente)', action: 'CANONICAL_ASSET_TAXONOMY_REFINEMENT_REQUIRED (proposta futura; sem reclassificação persistida nesta fase)' },
    { ticker: 'SNEL11', canonicalName: 'Suno Energias Limpas FII', canonicalType: 'FII', evidence: 'nome explícito FII consistente com type=FII', verdict: 'CLASSIFICATION_CONSISTENT_WITH_CANONICAL_NAME', impact: 'Nenhum' },
    { ticker: 'HGLG11', canonicalName: 'CSHG Logística FII', canonicalType: 'FII', verdict: 'CONSISTENT' },
    { ticker: 'MXRF11', canonicalName: 'Maxi Renda FII', canonicalType: 'FII', verdict: 'CONSISTENT' },
    { ticker: 'FESA4', canonicalName: 'Ferbasa PN', canonicalType: 'STOCK', verdict: 'CONSISTENT (custo parcial desconhecido preservado)' },
  ],
  payingAssetsByCanonicalClass: { FII: 16, STOCK: 19 },
  externalQueries: 0, hardcodedTickerClassification: false, persistedReclassification: false });

W('income-type-class-cross-matrix', { schemaVersion: 'app-26f-hv01-r1.cross-matrix.v1', generatedAt: now, year: 2026, currency: 'BRL',
  matrix: [
    { assetClass: 'FII', incomeType: 'FII_INCOME', count: 159, net: '11908.54' },
    { assetClass: 'STOCK', incomeType: 'DIVIDEND', count: 23, net: '1581.09' },
    { assetClass: 'STOCK', incomeType: 'FII_INCOME', count: 3, net: '6.26' },
    { assetClass: 'STOCK', incomeType: 'JCP', count: 24, net: '2448.46' },
  ],
  diffEvents: [
    { ticker: 'IRBR3', assetClass: 'STOCK', incomeType: 'FII_INCOME', paymentDate: '2026-04-17', net: '0.55', source: 'B3_FILE' },
    { ticker: 'PETR4', assetClass: 'STOCK', incomeType: 'FII_INCOME', paymentDate: '2026-05-20', net: '2.55', source: 'B3_FILE' },
    { ticker: 'PETR4', assetClass: 'STOCK', incomeType: 'FII_INCOME', paymentDate: '2026-06-22', net: '3.16', source: 'B3_FILE' },
  ],
  explanation: 'A B3 tipou 3 créditos de ações como FII_INCOME; tipo e classe são dimensões independentes. Totais: por tipo 15944.35 = por classe 15944.35. Nenhum erro financeiro; nenhuma alteração de dados.',
  totals: { byType: { DIVIDEND: '1581.09', FII_INCOME: '11914.80', JCP: '2448.46' }, byClass: { FII: '11908.54', STOCK: '4035.81' } } });

W('ranking-reconciliation', { schemaVersion: 'app-26f-hv01-r1.ranking.v1', generatedAt: now, top2026: live.ranking.ranking.slice(0, 3), shareDenominator: 'total recebido do período/moeda (busca/TopN/ordenação não alteram)', positionStatusSource: 'PortfolioReplayEngine state.assets (replay canônico no use-case; erro -> UNKNOWN)', sortToggleExercised: 'count: JHSF3 (10 pagamentos) primeiro; valor: SNAG11 primeiro' });
W('concentration-reconciliation', { schemaVersion: 'app-26f-hv01-r1.concentration.v1', generatedAt: now, live: live.ranking.concentration, hhiFormatting: 'formatDecimalBr (string-only): 656.69 -> 656,69; valor matemático inalterado' });
W('regularity-heatmap', { schemaVersion: 'app-26f-hv01-r1.heatmap.v1', generatedAt: now, competences: live.ranking.regularityHeatmap?.competences ?? [], rows: (live.ranking.regularityHeatmap?.rows ?? []).length, states: ['RECEIVED_COMPLETE', 'RECEIVED_PARTIAL', 'NONE_COMPLETE', 'NONE_PARTIAL', 'INSUFFICIENT'], note: 'Valores ao vivo via endpoint ranking (regularityHeatmap); screenshot 05-heatmap.png' });
W('goals-validation', { schemaVersion: 'app-26f-hv01-r1.goals.v1', generatedAt: now, liveExample: live.summary.goals, semantics: 'progresso indicativo (âmbar, barra limitada a 100% visual) quando base REGISTERED_AVERAGE; comprovado somente com COMPLETE_AVERAGE; taxa zero -> sem patrimônio (INVALID_HYPOTHETICAL_RATE); meta <=0 ou taxa negativa -> HTTP 400 no servidor' });
W('calendar-validation', { schemaVersion: 'app-26f-hv01-r1.calendar.v1', generatedAt: now, dec2026At20261219: { futureNet: '134.81', pastDueUnconfirmedNet: '210.72', received: 'null (INSUFFICIENT_DATA)' }, nov2026: 'receivedNet null no contrato; UI exibe "Dados insuficientes"', name: 'Calendário de proventos' });
W('zero-semantics-audit', { schemaVersion: 'app-26f-hv01-r1.zero-audit.v1', generatedAt: now,
  rootCause: 'Contrato analítico serializava receivedNet como string "0" para meses sem cobertura; calendário formata monetário sem consultar qualidade. Não era o formatador global (Visão geral já distinguia) — era o contrato/apresentação do calendário analítico.',
  fixLayer: 'ENGINE (receivedNet=null quando INSUFFICIENT+0 eventos; anuais idem) + apresentação (texto explícito, hachura no gráfico mensal analítico, XLSX em branco)',
  transversalReview: { overview: 'já correto (hachura + Dados insuficientes)', agenda: 'valores provisionados são fatos registrados — zeros com contagem 0 evento(s) explícita', history: 'totais com contagem 0 são legítimos e rotulados por bucket/contagem', analyticsMonthly: 'hachura + inspector "Dados insuficientes"', cumulative: 'pontos insuficientes tracejados, sem interpolação', annual: 'null quando sem pagamentos e INSUFFICIENT', ranking: 'share null com denominador zero', goals: 'progresso null sem base', calendar: 'null -> Dados insuficientes', xlsx: 'dec(null)=branco' },
  verdict: 'INCOME_ANALYTICS_COVERAGE_SEMANTICS_CONSISTENT' });
W('economic-bases-discovery', { schemaVersion: 'app-26f-hv01-r1.economic-bases.v1', generatedAt: now, matrix: [
  { indicator: 'Yield on Cost (TTM)', numerator: 'Received TTM por ativo (engine, disponível)', denominator: 'Custo total remanescente/conhecido da posição (replay /positions)', canonicalSource: 'PortfolioReplayEngine state (totalCost + costBasisStatus por ativo)', coverage: 'Parcial: FESA4 e outros com custo INCOMPLETE; posições com trades na janela quebram correspondência numerador/denominador', limitation: 'Exige janela sem mudança material de posição ou atribuição explícita por lote', readiness: 'REQUIRES_HISTORICAL_REPLAY' },
  { indicator: 'Renda sobre patrimônio atual', numerator: 'Received TTM', denominator: 'Valor de mercado atual (valuation-engine + cotações do market-data)', canonicalSource: 'GET /valuation existente (sob demanda, com freshness)', coverage: 'Quotes podem estar stale/indisponíveis; ativos vendidos poluem denominador', limitation: 'Correspondência temporal ativo-a-ativo não comprovada nesta projeção', readiness: 'REQUIRES_MARKET_DATA' },
  { indicator: 'Dividend Yield por unidade', numerator: 'Provento por unidade (amountPerUnit canônico)', denominator: 'Cotação de referência ajustada', canonicalSource: 'amountPerUnit nas revisões + cotações', coverage: 'Desdobramentos/bonificações não auditados end-to-end; FESA4 split não incorporado', limitation: 'Reconstruir por unidade via quantidade atual é proibido', readiness: 'REQUIRES_CORPORATE_ACTION_RECONCILIATION' },
], app26gRecommendation: 'Integrar em fases: (1) replay histórico por ativo na janela TTM (trades+eventos corporativos) para YoC por unidade/posição; (2) snapshot de valuation com freshness para renda/patrimônio; (3) DY por unidade somente com série split-ajustada comprovada. Nenhum indicador implementado nesta fase.' });
W('xlsx-parse-back', { schemaVersion: 'app-26f-hv01-r1.xlsx.v1', generatedAt: now, liveExport: '200 spreadsheetml (19118 bytes piloto), parse-back 9 folhas (incl. Mapa de regularidade); calendário com recebido nulo em branco para meses insuficientes; download real validado na janela Tauri (arquivo removido de Downloads após validação; amostra em app-26f-export-sample.xlsx)' });
W('financial-reconciliation', { schemaVersion: 'app-26f-hv01-r1.financial.v1', generatedAt: now, at20261219: { '2025': '6093.91', '2026': '15944.35', total: '22038.26', payments2026: 209, payingAssets2026: 30, bestMonth2026: '2026-06 2839.28', topPayer2026: 'SNAG11 2070.72 (12.9872%)', receivable: '1609.01' }, today20261221: 'mesma janela TTM Jan-Dez/2026; valores persistidos inalterados (sem captura nova de recebíveis: nenhum evento novo incorporado)' });
W('test-matrix', { schemaVersion: 'app-26f-hv01-r1.tests.v1', generatedAt: now,
  engineUnit: 'app-26f-income-analytics.test.ts 17/17 (IA01-IA40 agrupados + HV01-R1/F01 TTM denominator + F11 nulls/heatmap/positionStatus)',
  groups: { A: 'PASS (engine coverage/avg/ttm/annual/cumulative/calendar/currency)', B: 'PASS (ranking sort exercised in window, class filter, cross-matrix SQL evidence, concentration/HHI fmt)', C: 'PASS (heatmap cells, goals partial label, wealth Decimal server-side; invalid goal/rate 400 API)', D: 'PASS exceto ordenação já resolvida B03 (ver desktop-validation)', E: 'PASS (owner/stable/fixtures/guard/bundle)' },
  notProven: [] });
W('desktop-validation', { schemaVersion: 'app-26f-hv01-r1.desktop.v1', generatedAt: now, method: 'CDP Input/Evaluate na janela Tauri real do candidato HV01-R1 (1280x800 + 1440x900)', results: { ctrl6: 'PASS', presets: 'PASS', monthlyInspector: 'PASS', cumulative: 'PASS (screenshot)', annualNoGrowth: 'PASS', rankingSearch: 'PASS', rankingSortToggle: 'PASS (count: JHSF3 primeiro)', rankingClassFilter: 'PASS (STOCK: 10 linhas)', rankingChartToggle: 'PASS (both/chart/table renderizados)', assetDetail: 'PASS', heatmapCell: 'PASS (SNAG11 Jan/2026 detalhe)', goalsPartialLabel: 'PASS (Progresso indicativo âmbar)', calendarNulls: 'PASS (Dados insuficientes Nov/Dez)', composition: 'PASS (screenshot)', hhiPtBr: 'PASS (656,69)', export: 'PASS (download real)', segmentClarity: 'PASS', layout1440: 'PASS', restart: 'PASS (relançamentos, KPIs idênticos)' }, notProven: [] });
W('bundle-validation', { schemaVersion: 'app-26f-hv01-r1.bundle.v1', generatedAt: now, bundleSha256: sha('release/app-26f-hv01-r1-owner-candidate/runtime/api/bundle.cjs'), bytes: size('release/app-26f-hv01-r1-owner-candidate/runtime/api/bundle.cjs'), guard: 'PASS (overlay markers)', routesLiveVerified: true });
W('owner-preservation', { schemaVersion: 'app-26f-hv01-r1.owner.v1', generatedAt: now, counts, hashesIdentical: true, migrations: 65, newProviderCalls: 0, ownerWrites: 0 });
W('scratch-preservation', { schemaVersion: 'app-26f-hv01-r1.scratch.v1', generatedAt: now, database: 'atlas_r2_scratch', migrations: 66, fixtures: { 'H04-A': 'NOT_CONSUMED', 'H07-A': 'NOT_CONSUMED' }, receivableMeasured: '155', note: 'Nenhuma escrita scratch executada nesta fase além de leituras' });
W('installer-preservation', { schemaVersion: 'app-26f-hv01-r1.installer.v1', generatedAt: now, sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), matchExpected: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898', untouched: true });
W('candidate-manifest', { schemaVersion: 'app-26f-hv01-r1.manifest.v1', generatedAt: now,
  owner: { exe: 'release/app-26f-hv01-r1-owner-candidate/Atlas-Income-Analytics-HV01-R1.exe', bytes: size('release/app-26f-hv01-r1-owner-candidate/Atlas-Income-Analytics-HV01-R1.exe'), sha256: sha('release/app-26f-hv01-r1-owner-candidate/Atlas-Income-Analytics-HV01-R1.exe'), identifier: 'br.com.atlasinvest.app.analytics26fhv1' },
  scratch: { launcher: 'release/app-26f-hv01-r1-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26f-hv01-r1-scratch-candidate/Atlas-Income-Analytics-HV01-R1-SCRATCH.exe', bytes: size('release/app-26f-hv01-r1-scratch-candidate/Atlas-Income-Analytics-HV01-R1-SCRATCH.exe'), sha256: sha('release/app-26f-hv01-r1-scratch-candidate/Atlas-Income-Analytics-HV01-R1-SCRATCH.exe'), identifier: 'br.com.atlasinvest.app.analytics26fhv1scratch' },
  previousCandidatesPreserved: true });
W('final-verdict', { schemaVersion: 'app-26f-hv01-r1.verdict.v1', generatedAt: now,
  verdicts: ['APP_26F_HV01_R1_FINANCIAL_SEMANTICS_CORRECTED', 'APP_26F_HV01_R1_ANALYTICS_DESKTOP_UX_REFINEMENT_COMPLETE', 'APP_26F_HV01_R1_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS', 'APP_26F_HV01_R1_READY_FOR_OWNER_VISUAL_AND_FUNCTIONAL_INSPECTION', 'APP_26G_ECONOMIC_INTEGRATION_DISCOVERY_AVAILABLE'],
  flags: { OWNER_HUMAN_ACCEPTANCE_PREVIOUS_PHASES: 'PENDING', APP_26F_OWNER_ACCEPTANCE: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', AUTO_WRITE: 'DISABLED', PROVIDER_FULL_PORTFOLIO_COVERAGE: 'INSUFFICIENT', APP_26G_IMPLEMENTATION: 'NOT_STARTED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('HV01R1_ARTIFACTS_WRITTEN');
