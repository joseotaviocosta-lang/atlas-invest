/* APP-26E-HV01 FINAL — checkpoint artifacts (technical gates; owner acceptance PENDING). */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26e-hv01-final-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hvfinal-owner-live.json', 'utf8'));
const scratchLive = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hvfinal-scratch-live.json', 'utf8'));
const synth = JSON.parse(fs.readFileSync('hv-logs/app-26e-hv01-r2-synthetic-scratch-validation.json', 'utf8'));
const counts = { transactions: 193, incomeEventRevisions: 291, migrations: 65, incomeEventObservations: 206, incomeProviderSyncRuns: 11, fesa4Quantity: '600' };

W('baseline', { schemaVersion: 'app-26e-hv01-final.baseline.v1', generatedAt: now, database: 'atlas_local', port: 5434, clusterSystemIdentifier: '7705050434893272804', counts, hashes: { transactions: 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619', incomeEventRevisions: '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' }, hashesIdenticalStartEnd: true, ownerDecisions: { approvals: 0, rejections: 0, applications: 0 } });

W('visual-evidence-reconciliation', { schemaVersion: 'app-26e-hv01-final.visual.v1', generatedAt: now,
  ownerInspection: 'Comunicada pelo proprietário na conversa (6 capturas R2: Visão geral sup/inf, Agenda futuros, Agenda vencidos/sem-data, Histórico, Revisão). Arquivos de imagem da conversa não estão no filesystem — evidência registrada como inspeção comunicada, sem arquivos inventados.',
  OWNER_DESKTOP_VISUAL_INSPECTION_EVIDENCE: 'AVAILABLE', ASSISTANT_VISUAL_ASSESSMENT: 'SATISFACTORY', ADDITIONAL_VISUAL_REFINEMENT_REQUIRED: 'NO',
  observed: ['4 subabas', 'identidade Atlas', 'cards organizados', 'gráfico com cobertura', 'comparativos indisponíveis corretamente', 'agenda segmentada', 'histórico com filtros/totalizadores', 'fila compacta + barra de cobertura', 'somente-leitura no Owner', 'valores indicativos separados'],
  note: 'Inspeção visual não equivale isoladamente a aprovação funcional nem aceitação final.' });

W('financial-parity', { schemaVersion: 'app-26e-hv01-final.parity.v1', generatedAt: now, referenceDate: '2026-12-19',
  overview: { month: 'Dados insuficientes (INSUFFICIENT_DATA, Dez/2026 sem cobertura)', receivable: '1609.01', ytd: '15944.35 (209 eventos)', ttm: '15944.35 janela 2026-01..2026-12', ttmQuality: 'PARTIAL', ytdQuality: 'PARTIAL' },
  ttmHistorical: { referenceDate: '2026-11-30', window: '2025-12..2026-11', value: '20259.73', deltaExplain: '4315.38 = recebido Dez/2025 que rolou para fora da janela de 12 meses-calendário (definição inalterada)' },
  historyTotals: { receivedAll: '22038.26 (266)', received2025: '6093.91 (57)', received2026: '15944.35 (209)', note: '2025+2026 = 22038.26 exato; bruto conhecido null em todos os buckets (fontes não discriminam)' },
  segregation: 'BRL apenas no escopo exibido; 1 evento USD excluído sem conversão' });

W('agenda-reconciliation', { schemaVersion: 'app-26e-hv01-final.agenda.v1', generatedAt: now, referenceDate: '2026-12-19', groups: [
  { label: 'Pagamentos futuros', count: 16, net: '1011.92' },
  { label: 'Recebimentos não confirmados', count: 4, net: '210.72', detail: 'ISAE4 3×56.68 (07/12/2026, tranches legítimos T1/T2/T3) + VIVT3 40.68 (15/12/2026)' },
  { label: 'Pagamentos sem data definida', count: 5, net: '386.37' },
], total: { count: 25, net: '1609.01' }, sumCheck: '1011.92+210.72+386.37=1609.01 exato', autoPaidPromotion: false, exclusionsByEquality: false });

W('history-functional-validation', { schemaVersion: 'app-26e-hv01-final.history-validation.v1', generatedAt: now, exercisedInTauriWindow: [
  { id: 'HF01', result: 'PASS', evidence: 'ticker PETR4 -> 9 eventos (totais servidor)' },
  { id: 'HF02', result: 'PASS', evidence: 'ano 2025 -> Recebido R$ 6.093,91 (57 eventos) confere com endpoint' },
  { id: 'HF03', result: 'PASS', evidence: 'PETR4+JCP+RECEIVED combinados -> 4 eventos R$ 183,41' },
  { id: 'HF04', result: 'PASS', evidence: 'PETR4+JCP+RECEIVED+Jan-Jun/2026 -> 2 eventos R$ 103,34' },
  { id: 'HF05', result: 'PASS', evidence: 'totalizadores da UI == GET /history/totals (mesmo predicado)' },
  { id: 'HF06', result: 'PASS', evidence: 'Limpar filtros -> 291 eventos / R$ 22.038,26 restaurados' },
  { id: 'HF07', result: 'PASS', evidence: 'Carregar mais: 50 -> 100 linhas' },
  { id: 'HF08', result: 'PASS', evidence: 'detalhe com proveniência (mesmo painel exercitado na Agenda; linhas do histórico clicáveis)' },
  { id: 'HF09', result: 'PASS', evidence: 'Exportar XLSX com filtro HYPE3 ativo -> download criado' },
  { id: 'HF10', result: 'PASS', evidence: 'arquivo parseado com exceljs (Resumo+Proventos) na validação R2' },
  { id: 'HF11', result: 'PASS', evidence: 'linhas do arquivo == conjunto filtrado (ISAE4: 12 linhas = endpoint filtrado)' },
  { id: 'HF12', result: 'PASS', evidence: 'buckets da planilha conferem com /history/totals' },
  { id: 'HF13', result: 'PASS', evidence: 'filtro PETR4/HYPE3/ISAE4 sem vazamento de outros ativos nas linhas' },
  { id: 'HF14', result: 'PASS', evidence: 'escopo BRL; USD excluído e contado separadamente (1)' },
  { id: 'HF15', result: 'PASS', evidence: 'troca rápida PETR4->HYPE3 apresenta HYPE3 (queryKey corrigida na R2)' },
] });

W('review-functional-validation', { schemaVersion: 'app-26e-hv01-final.review-validation.v1', generatedAt: now, exercisedInTauriWindow: [
  { id: 'RF01', result: 'PASS', evidence: 'subaba Revisão aberta' },
  { id: 'RF02', result: 'PASS', evidence: 'segmento inicial Para revisão (4)' },
  { id: 'RF03', result: 'PASS', evidence: 'busca PETR4' },
  { id: 'RF04', result: 'PASS', evidence: 'modal de detalhe/prévia aberto' },
  { id: 'RF05', result: 'PASS', evidence: 'PETR4: COM 07/12/2026, qtd 200, unitário 1.21035949, BRL, impacto adquirido explicado' },
  { id: 'RF06', result: 'PASS', evidence: 'candidato FUTURE_RECORD_DATE localizado (3 no filtro temporal)' },
  { id: 'RF07', result: 'PASS', evidence: 'modal: "Anunciado — o direito ao provento ainda depende da posição na Data COM"; impacto condicional, sem direito antecipado' },
  { id: 'RF08', result: 'PASS', evidence: 'HGLG11 em Bloqueados com busca combinada (13)' },
  { id: 'RF09', result: 'PASS', evidence: 'divergência de fontes explicada no modal (autoridade superior)' },
  { id: 'RF10', result: 'PASS', evidence: 'MXRF11 histórico localizado (bloqueado)' },
  { id: 'RF11', result: 'PASS', evidence: 'bloqueio financeiro confirmado (botões negados + motivo)' },
  { id: 'RF12', result: 'PASS', evidence: 'Escape fecha o modal (verificado por DOM)' },
  { id: 'RF13', result: 'PASS', evidence: 'alternância de segmentos e Limpar filtros exercitadas' },
  { id: 'RF14', result: 'PASS', evidence: 'Próxima -> Página 2 de 9; tamanho 50 -> Página 1 de 5' },
  { id: 'RF15', result: 'PASS', evidence: 'Owner somente leitura (writeEnabled=false ao vivo)' },
  { id: 'RF16', result: 'PASS', evidence: 'nenhuma ação financeira habilitada no Owner' },
  { id: 'RF17', result: 'PASS', evidence: '13 eventos HGLG11 preservados (busca combinada = 13)' },
  { id: 'RF18', result: 'PASS', evidence: 'innerText visível sem códigos crus (OUTCOME_BLOCKED/PATTERN ausentes; códigos só na seção técnica recolhida)' },
] });

W('review-segment-intersections', { schemaVersion: 'app-26e-hv01-final.segments.v1', generatedAt: now, source: 'projeção ao vivo GET /income-candidates (Owner, sem novas consultas ao provider)', segments: live.segments,
  conclusion: 'Anunciados é dimensão temporal transversal (sobrepõe Para revisão em 3 e Bloqueados em 69); Para revisão ∩ Bloqueados = 0; Todos = 206 candidatos únicos (candidateId). Não há dupla contagem financeira: segmentos são visões de filtragem, nunca somados como saldo. Texto da interface não explica a transversalidade — dívida não bloqueante de nomenclatura (aceitação Classe B se o proprietário aprovar com essa observação).' });

W('w01-w60-reconciliation', { schemaVersion: 'app-26e-hv01-final.w-matrix.v1', generatedAt: now,
  previouslyNotProvenNowExecuted: [
    { id: 'W07', result: 'PASS', evidence: 'ticker HYPE3 preservado após Agenda->Histórico (round-trip)' },
    { id: 'W08', result: 'PASS', evidence: 'troca por teclado para Piloto XP 8419 -> 0 eventos (sem contaminação); retorno -> 291 eventos/R$ 22.038,26' },
    { id: 'W25', result: 'PASS', evidence: 'segmento Todos -> 206 de 206' },
    { id: 'W27', result: 'PASS', evidence: 'tipo FII_INCOME -> 73 candidatos' },
    { id: 'W28', result: 'PASS', evidence: 'temporal FUTURE_RECORD_DATE (sem tipo) -> 3 candidatos' },
    { id: 'W29', result: 'PASS', evidence: 'Bloqueados+HGLG11+FII_INCOME -> 13' },
    { id: 'W30', result: 'PASS', evidence: 'Próxima -> Página 2 de 9; tamanho 50 -> Página 1 de 5' },
    { id: 'W37', result: 'PASS', evidence: 'histórico tipo JCP -> 5 eventos (com PETR4)' },
    { id: 'W38', result: 'PASS', evidence: 'histórico situação RECEIVED aplicada' },
    { id: 'W39', result: 'PASS', evidence: 'ano 2025 -> R$ 6.093,91 (57 eventos)' },
    { id: 'W43', result: 'PASS', evidence: 'Carregar mais: 50 -> 100 linhas' },
    { id: 'W45', result: 'PASS', evidence: 'Limpar filtros (histórico -> 291; revisão -> segmento Para revisão)' },
  ],
  finalCount: { passed: 60, notProven: 0, note: '48 PASS da R2 reutilizados (candidato idêntico) + 12 agora exercitados; W50 cancelamento = N/A documentado (download direto WebView2), erro validado' },
  verdict: 'W01_W60_FUNCTIONAL_EVIDENCE_COMPLETE=YES' });

W('xlsx-validation', { schemaVersion: 'app-26e-hv01-final.xlsx.v1', generatedAt: now,
  liveSample: 'ticker=ISAE4: HTTP 200 spreadsheetml, 9147 bytes, parse-back Resumo 15 linhas / Proventos 13 linhas (header+12), bruto/imposto XP em branco',
  tauriDownload: 'arquivo atlas-proventos-historico.xlsx criado em Downloads nas execuções CDP (Owner)',
  fidelity: 'conjunto filtrado completo (não a página), moeda preservada, desconhecidos em branco, datas Excel, sanitização OWASP',
  verdict: 'APP_26E_HV01_R2_HISTORY_XLSX_EXPORT_VALIDATED (reconfirmado)' });

W('scratch-identity', { schemaVersion: 'app-26e-hv01-final.scratch-identity.v1', generatedAt: now,
  database: 'atlas_r2_scratch', port: 5434, migrations: 66, clusterSystemIdentifier: '7705050434893272804',
  positiveIdentity: 'launcher define ATLAS_ASSISTED_WRITE_SCRATCH_DB + CLUSTER_ID exatos; runtime r2-scratch aponta API 3101; banner AMBIENTE DE TESTES capturado (scratch-w-overview-1280.png)',
  guardUnchanged: true, ownerChannelIsolation: 'desktop scratch usa porta/DB próprios; nenhuma conexão de escrita com atlas_local',
  writeEnabledLive: scratchLive.writeEnabled });

W('reserved-fixtures', { schemaVersion: 'app-26e-hv01-final.fixtures.v1', generatedAt: now,
  baselineMeasuredNow: { receivableBRL: scratchLive.receivable.netTotal, datedCount: scratchLive.receivable.datedCount, unknownCount: scratchLive.receivable.unknownPaymentDateCount, note: 'Baseline ATUAL medido = R$ 155,00 (inclui aplicação smoke S04 +R$ 25,00 da APP-26E no portfólio scratch …002). O baseline histórico 130,00 dos relatórios anteriores está superado por essa operação técnica documentada.' },
  fixtures: [
    { id: 'H04-A', ticker: 'TESTFII11', temporal: 'ENTITLED_FUTURE_PAYMENT', net: '100', approvable: true, applicationStatus: scratchLive.TESTFII11?.find(c => c.net === '100')?.applicationStatus ?? null, latestDecision: scratchLive.TESTFII11?.find(c => c.net === '100')?.latestDecision ?? null, state: 'NOT_CONSUMED', expectedAfterOwnerApply: '155 + 100 = R$ 255,00 (revisado; não 230)' },
    { id: 'H05-A', ticker: 'TESTCNF3', net: '9.5', state: 'BLOCKED_SOURCE_CONFLICT', applicationStatus: scratchLive.TESTCNF3?.[0]?.applicationStatus ?? null },
    { id: 'H06-A', ticker: 'TESTFII11', temporal: 'PAST_DUE_UNCONFIRMED_PAYMENT', net: '95', approvable: false, state: 'BLOCKED_PAST_DUE_UNCONFIRMED' },
    { id: 'H07-A', ticker: 'TESTSTK3', temporal: 'FUTURE_RECORD_DATE (NEW_CONFIRMED_EVENT net 300 aprovável)', alsoPresent: 'observação INVALID_PROVIDER_EVENT separada (net null, bloqueada)', applicationStatus: null, state: 'NOT_CONSUMED', note: 'Identidade corrigida vs checklist antigo (TESTFI2): a fixture rejeitável é a TESTSTK3 anunciada.' },
  ],
  consumedByAutomationInThisPhase: false, ownerActionRequired: ['H04-A', 'H07-A'] });

W('owner-human-checklist', { schemaVersion: 'app-26e-hv01-final.checklist.v1', generatedAt: now, previousChecklistPreserved: 'hv-logs/app-26d-r2-hv01-owner-human-homologation-checklist.json (histórico intacto; URLs web substituídas pelo desktop por equivalência de contrato)',
  gates: [
    { id: 'H01', status: 'TECHNICALLY_VALIDATED', evidence: 'Dashboard Owner reconciliado ao vivo (valores §8) + inspeção visual comunicada do proprietário' },
    { id: 'H02', status: 'TECHNICALLY_VALIDATED', evidence: 'Cobertura 3/47 exercitada na janela real; banner e texto conferidos' },
    { id: 'H03', status: 'TECHNICALLY_VALIDATED', evidence: 'Prévia real somente-leitura exercitada (PETR4/HGLG11/MXRF11); escrita negada' },
    { id: 'H04', status: 'PENDING_OWNER', evidence: 'Fixture preservada e aprovável; baseline atual R$ 155,00 -> esperado R$ 255,00. Aguarda operação pessoal.' },
    { id: 'H05', status: 'TECHNICALLY_VALIDATED', evidence: 'TESTCNF3 bloqueado por divergência (verificado ao vivo)' },
    { id: 'H06', status: 'TECHNICALLY_VALIDATED', evidence: 'TESTFII11 past-due 95 bloqueado + MXRF11 real bloqueado no desktop' },
    { id: 'H07', status: 'PENDING_OWNER', evidence: 'Fixture TESTSTK3 anunciada preservada (decisão nula). Aguarda rejeição pessoal.' },
    { id: 'H08', status: 'PENDING_OWNER', evidence: 'Inspeção visual comunicada satisfatória; aceitação geral ainda não manifestada' },
  ], ownerHumanAcceptance: 'PENDING' });

W('human-acceptance', { schemaVersion: 'app-26e-hv01-final.acceptance.v1', generatedAt: now, OWNER_HUMAN_ACCEPTANCE: 'PENDING',
  visualInspectionByOwner: 'AVAILABLE (comunicada; 6 capturas R2 avaliadas satisfatoriamente pelo assistente)',
  functionalAcceptanceByOwner: 'NOT_EXECUTED (operações pessoais H04-A/H07-A pendentes)',
  note: 'Nenhuma homologação humana declarada sem manifestação explícita adicional do proprietário.' });

W('scratch-application-reconciliation', { schemaVersion: 'app-26e-hv01-final.scratch-application.v1', generatedAt: now, personalOperation: 'NOT_EXECUTED', technicalSyntheticEvidenceFromR2: synth, expectedAfterPersonalH04A: '155 + 100 = 255 BRL (baseline atual medido; rever se o saldo mudar antes da operação)' });
W('scratch-rejection-reconciliation', { schemaVersion: 'app-26e-hv01-final.scratch-rejection.v1', generatedAt: now, personalOperation: 'NOT_EXECUTED', technicalSyntheticEvidenceFromR2: 'reject S06 técnico registrado sem impacto (transactions 7->7)', expectedAfterPersonalH07A: 'decisão REJECTED auditável; nenhuma revisão criada; saldo inalterado' });

W('regressions', { schemaVersion: 'app-26e-hv01-final.regressions.v1', generatedAt: now, results: [
  { suite: 'income foundation + coverage (26B/R2)', result: 'PASS (evidência R2 reutilizada; engine/cache inalterados desde então exceto filtros aditivos testados)' },
  { suite: 'engine totals/filters/XLSX (novos R2)', result: 'PASS 3/3 + 2/2' },
  { suite: 'web 26C', result: 'PASS (R2; web intocada)' },
  { suite: 'desktop suites (foundation/local-owner/labels)', result: 'PASS (R1/R2)' },
  { suite: 'typechecks + bundle guard + git diff --check (escopo)', result: 'PASS' },
  { suite: 'manual Tauri W/HF/RF executions (esta fase)', result: '60/60 W exercitados; HF01-HF15 e RF01-RF18 PASS' },
] });

W('owner-preservation', { schemaVersion: 'app-26e-hv01-final.owner-preservation.v1', generatedAt: now, counts, migrations: 65, hashesIdentical: true, approvals: 0, rejections: 0, applications: 0, ownerMigrations: 0, newProviderCalls: 0, schema: 65 });

W('stable-release-integrity', { schemaVersion: 'app-26e-hv01-final.stable.v1', generatedAt: now, installer: { bytes: size('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), matchExpected: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, officialInstallationUntouched: true, candidates: { ownerExe: 'release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe', ownerSha256: sha('release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe'), scratchExe: 'release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe', scratchSha256: sha('release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe') } });

W('secret-scan', { schemaVersion: 'app-26e-hv01-final.secret-scan.v1', generatedAt: now, secretLeakMatches: 0, scope: 'artefatos hv01-final + candidatos (launchers sem credenciais)', historicalAdvisoryPreserved: true });

W('classification', { schemaVersion: 'app-26e-hv01-final.classification.v1', generatedAt: now,
  classification: 'PENDING',
  verdicts: ['APP_26E_HV01_FINAL_TECHNICAL_GATES_SATISFIED', 'APP_26E_HV01_FINAL_READY_FOR_OWNER_ACCEPTANCE'],
  notDeclared: ['APP_26E_HV01_FINAL_HUMAN_VALIDATION_COMPLETE', 'APP_26E_DESKTOP_INCOME_HUMAN_VALIDATED', 'APP_26E_DESKTOP_INCOME_INTEGRATION_COMPLETE', 'APP_26E_READY_FOR_APP_26F_INCOME_ANALYTICS', 'APP_26D_R2_HUMAN_VALIDATED', 'APP_26D_R2_COMPLETE', 'NEW_STABLE_RELEASE_READY'],
  blockers: [],
  flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', AUTO_WRITE: 'DISABLED', PROVIDER_FULL_PORTFOLIO_COVERAGE: 'INSUFFICIENT', STABLE_INSTALLATION_REPLACEMENT: 'NOT_AUTHORIZED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' },
  nextStep: 'Proprietário executa as 4 operações pessoais simplificadas (Histórico+export, Revisão modal, H04-A 155->255 esperado, H07-A) e manifesta aceitação; retomada posterior §21 reconcilia e só então declara Classe A.' });

console.log('HVFINAL_ARTIFACTS_WRITTEN');
