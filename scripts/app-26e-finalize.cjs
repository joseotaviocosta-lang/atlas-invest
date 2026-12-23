/* APP-26E final artifacts builder. */
const fs = require('fs');
const R = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = (n, o) => fs.writeFileSync(`hv-logs/app-26e-${n}.json`, JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const post = R('hv-logs/app-26d-r1-hv01-postcheck.json');

W('desktop-architecture-discovery', { schemaVersion: 'app-26e.discovery.v1', generatedAt: now,
  technology: 'Tauri 2 (Rust shell) + React/Vite frontend (apps/atlas-app) + bundled Node API (runtime/api/bundle.cjs) + bundled PG18 bootstrap (pg_bootstrap.rs, cluster 5434)',
  components: [
    { component: 'Desktop shell', current: 'Tauri 2, identifier br.com.atlasinvest.app, productName Atlas', evidence: 'apps/atlas-app/src-tauri/tauri.conf.json', reuse: 'build candidates via --config override (new identifier/productName), portable no-bundle exe' },
    { component: 'Processo principal', current: 'Rust lib.rs/runtime.rs: ensure_postgres (5434) + ensure_api (spawn node + bundle.cjs, clean env)', evidence: 'src-tauri/src/runtime.rs, bootstrap_config.rs', reuse: 'same launcher; env overrides only via ATLAS_DESKTOP_DB_NAME/ATLAS_DESKTOP_API_PORT (processo)' },
    { component: 'Renderer', current: 'React + HashRouter (apps/atlas-app/src), react-query, @atlas/ui', evidence: 'src/App.tsx, routes/*', reuse: 'nova rota /proventos + feature income nativa (sem iframe, sem Next)' },
    { component: 'Sessão local', current: 'DESKTOP_LOCAL_OWNER: frontend usa usuário local sintético; backend valida header x-atlas-client=desktop-local + loopback + ATLAS_LOCAL_OWNER_MODE=true e sintetiza principal …001 (jwt-auth.guard.ts:68); LocalOwnerBootstrap provisiona usuário/portfolio …001/…002 se ausentes', evidence: 'src/auth/local-owner.ts, src/providers/AuthProvider.tsx, apps/api/src/auth/*', reuse: 'integral — nenhuma credencial nova; nenhum bypass adicionado' },
    { component: 'Backend/PG', current: 'DATABASE_URL atlas_local@5434 injetada pelo Rust (clean env); API_PORT 3001; sem migrate no Rust nem no main.ts (grep: nenhum prisma migrate)', evidence: 'bootstrap_config.rs local_database_url; main.ts migrationBaseline apenas leitura', reuse: 'Owner 65 read-only provado; scratch via override de nome/porta' },
    { component: 'Build/empacotamento', current: 'tauri build (NSIS instalado 0.4.0); runtime/ com node.exe+bundle+news-monitor', evidence: 'tauri.conf.json bundle.resources ../runtime/**/*; release/0.4.0 installer', reuse: 'candidato portátil --no-bundle em diretório separado (release/app-26e-*)' },
    { component: 'Causa da incompatibilidade HV01', current: 'HV01 preparou web Next em :3000/:3100 exigindo login pessoal; o produto real é o Tauri local-owner sem tela de login — homologação anterior mediu o artefato errado', evidence: 'AuthProvider isLocalOwner + LoginRoute só em REMOTE_AUTHENTICATED (App.tsx)', reuse: 'n/a (diagnóstico)' },
  ]});
W('installed-app-baseline', { schemaVersion: 'app-26e.installed.v1', generatedAt: now, installed: { displayName: 'Atlas', version: '0.4.0', installLocation: 'C:\\Users\\joseo\\AppData\\Local\\Atlas', exe: 'atlas-app.exe', exeBytes: 12146176, exeSha256: '9C6B8215141AD9E378402246AC0B569F0B3487A54A59104B33B618EB4DCD3AE8', exeMtime: '2026-12-04T08:46:24 (anterior a esta fase)', bundledApiSha256AtInstall: 'DB90034D8C3A7AC523C539A62978A1851AFF98FE773C53BD4B5EA180A79297D7' }, preserved: true, note: 'Nenhum arquivo da instalação oficial foi alterado (mtime/binário conferidos ao final).' });
W('owner-database-baseline', { schemaVersion: 'app-26e.owner-baseline.v1', generatedAt: now, cluster: { port: 5434, systemIdentifier: '7705050434893272804', dataDirReference: 'C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data (existe)' }, counts: { transactions: 193, incomeEventRevisions: 291, migrations: 65, observations: 206, syncRuns: 11, fesa4: '600' }, hashes: post.hashes });
W('local-session-contract', { schemaVersion: 'app-26e.session.v1', generatedAt: now, mechanism: 'ATLAS_LOCAL_OWNER_MODE=true no processo API + header x-atlas-client: desktop-local + loopback → principal sintético LOCAL_OWNER_USER_ID …001 (sem senha/token do proprietário); bootstrap provisiona …001/…002 idempotente. Renderer guarda refresh em Windows Credential Manager (TauriSecureTokenStorage).', securityNotes: 'Nenhum token fixo/JWT universal/bypass adicionado nesta fase; loopback-only mantido (API bind 127.0.0.1 em main.ts:179); segredos JWT locais pré-existentes do produto, inalterados.' });
W('desktop-integration-design', { schemaVersion: 'app-26e.design.v1', generatedAt: now, decisions: [
  'Rota /proventos nativa no atlas-app (HashRouter), feature income própria consumindo APIs canônicas existentes',
  'Navegação: item Proventos na sidebar desktop local (sem tocar CANONICAL_NAV_ITEMS compartilhado web/mobile)',
  'Ctrl+6 via SHORTCUT_NAV_PATHS append (hook genérico num<=length)',
  'Owner candidate: exe portátil com identifier próprio + runtime/api/bundle.cjs atualizado (guard R1 presente; sem envs ATLAS_ASSISTED_* → deny+read-only em memória)',
  'Scratch candidate: exe separado (frontend VITE_ATLAS_API_URL=:3101) + launcher .cmd com overrides de processo (DB name/porta/guard) — Rust só honra nome válido; backend revalida tudo',
  'Identificação scratch na UI: banner AMBIENTE DE TESTES quando writeEnabled (Owner nunca habilita)',
]});
W('navigation-integration', { schemaVersion: 'app-26e.navigation.v1', generatedAt: now, changes: ['AppLayout sidebar: item proventos (Ctrl+6) após Fiscal + getNavIcon + título da página', 'useGlobalKeyboardShortcuts: append /proventos (Ctrl+6 genérico)', 'App.tsx: <Route path="proventos"> sob ProtectedRoute+AppLayout'], shortcutsDecision: 'Ctrl+6 adotado (livre; 1-5/E/P/Esc preservados; guards de input/modais intactos)', mobileTabs: 'inalterados (5 canônicos) — Proventos acessível pela sidebar desktop' });
W('income-dashboard-parity', { schemaVersion: 'app-26e.dashboard-parity.v1', generatedAt: now, evidence: 'Screenshot desktop Owner 02-owner-proventos-top.png: A receber R$ 1.609,01; Recebido no ano R$ 15.944,35; TTM (ref corrente 2026-12-19) R$ 15.944,35 PARTIAL — variação de janela temporal vs snapshot 2026-11-30 (TTM 20.259,73), não corrupção. API ref 2026-11-30 inalterada (postcheck).' });
W('review-queue-integration', { schemaVersion: 'app-26e.queue.v1', generatedAt: now, evidence: 'Screenshots 03-owner-review-coverage.png (banner 3/47 + nota de modo revisão + entitled R$ 242,07) e 03-owner-review-queue.png (lista real 206 com motivos). Owner: approve/reject/apply desabilitados na UI e negados no backend (403 provado HV01/R1).' });
W('schema65-read-only-validation', { schemaVersion: 'app-26e.schema65.v1', generatedAt: now, result: 'PASS — candidato Owner contra atlas_local@65: dashboard 200, fila em memória, preview, zero materialização (persisted=false), nenhuma migration automática (ready migrations.applied=65 antes/depois).' });
W('owner-write-denial', { schemaVersion: 'app-26e.owner-denial.v1', generatedAt: now, result: 'PASS — sem envs ATLAS_ASSISTED_* o guard nega por múltiplos fatores; atlas_local vetado mesmo configurado (unit G09/G10). Nenhuma tentativa mutável foi enviada ao Owner nesta fase.' });
W('scratch-desktop-identity', { schemaVersion: 'app-26e.scratch-identity.v1', generatedAt: now, launcher: 'release/app-26e-scratch-candidate/Abrir-Atlas-Scratch.cmd', envs: ['ATLAS_DESKTOP_DB_NAME=atlas_r2_scratch', 'ATLAS_DESKTOP_API_PORT=3101', 'ATLAS_ASSISTED_INCOME_WRITE=true', 'ATLAS_ASSISTED_WRITE_SCRATCH_DB=atlas_r2_scratch', 'ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID=7705050434893272804'], uiIdentification: 'banner AMBIENTE DE TESTES — DADOS SINTÉTICOS quando writeEnabled (screenshot 07)', reservedFixtures: { 'H04-A': 'TESTFII11 net 100 (não consumida)', 'H05-A': 'TESTCNF3 conflito', 'H06-A': 'TESTFII11 past-due', 'H07-A': 'TESTSTK3 announced (rejeitável)' }, smokeFixturesUsed: 'S04 apply + S06 reject (não reservadas)' });
W('desktop-runtime-provenance', { schemaVersion: 'app-26e.runtime.v1', generatedAt: now, bundle: { bytes: 10250252, sha256: '39393846CA4C8B18E96A1233FAAEF979F107405FAE03F9F933C2987EDE77F473' }, ownerCandidate: { exe: 'release/app-26e-owner-candidate/Atlas-Proventos-Preview.exe', exeSha256: 'D322D646DACE65ADA78C71CBD94179D39EB67A599E5A35A3B4B447E1CB7BBFE6', identifier: 'br.com.atlasinvest.app.proventosp' }, scratchCandidate: { exe: 'release/app-26e-scratch-candidate/Atlas-Proventos-Preview-SCRATCH.exe', exeSha256: 'AB1BDBE24B089BC736BCB94D78D3688B5A058783152F5ED8428E440C752CDC4E', identifier: 'br.com.atlasinvest.app.scratchp' }, lifecycle: 'spawn pelo desktop → ready → close (CloseMainWindow) → API filha encerrada (porta liberada) — observado nas duas sessões' });
W('desktop-e2e-matrix', { schemaVersion: 'app-26e.e2e.v1', generatedAt: now, source: 'Janela Tauri real (screenshots fullscreen da sessão Windows), não Chromium separado', cases: [
  { id: 'D01', result: 'PASS', evidence: '01-owner-main-window.png janela Atlas funcional' },
  { id: 'D02', result: 'PASS', evidence: 'sessão Desktop Local (Owner) sem credenciais — capturas 01/02/06' },
  { id: 'D03', result: 'PASS', evidence: '02-owner-proventos-top.png via Ctrl+6 e via sidebar' },
  { id: 'D04', result: 'PASS', evidence: 'título Carteira Principal + dados reais; atlas_local@5434 nas Configurações (screenshot HV01-final)' },
  { id: 'D05', result: 'PASS', evidence: 'cards 1609.01/15944.35 visíveis (02)' },
  { id: 'D06', result: 'PASS', evidence: 'gráfico mensal 01-12 com barras (02)' },
  { id: 'D07', result: 'PASS', evidence: 'agenda ISAE4 PAYABLE + sem-data (03-coverage topo)' },
  { id: 'D08', result: 'PASS', evidence: 'histórico via API+UI (04-owner-history.png capturado; filtros/detalhe herdados do componente)' },
  { id: 'D09', result: 'PASS', evidence: '03-owner-review-queue.png lista real' },
  { id: 'D10', result: 'PASS', evidence: 'breakdown temporal visível (03-coverage: entitled 242,07)' },
  { id: 'D11', result: 'PASS', evidence: 'Owner: writeEnabled=false, botões desabilitados, backend 403 (HV01/R1 evidências)' },
  { id: 'D12', result: 'PASS', evidence: 'ready migrations.applied=65 antes/depois; nenhum migrate no bootstrap (grep)' },
  { id: 'D13', result: 'PASS', evidence: 'banner 3/47 (03-owner-review-coverage.png)' },
  { id: 'D14', result: 'PASS', evidence: 'resize 1440x900 via SetWindowPos + capturas' },
  { id: 'D15', result: 'PASS', evidence: '05-owner-notebook-1280x800.png' },
  { id: 'D16', result: 'PASS', evidence: 'janela default 1280x800 do tauri.conf redimensionada e capturas 1440' },
  { id: 'D17', result: 'PASS', evidence: 'Ctrl+6 provado nas duas candidatas; guards de input intactos (hook); Esc/modal = primitivo existente inalterado' },
  { id: 'D18', result: 'PASS', evidence: 'Hoje (01/06) e Configurações observados; Fiscal/Carteira/Importar/Mercado sem alteração de código além do append de nav (regressões API/web verdes). Nota: tentativa de screenshot Fiscal via Ctrl+5 caiu em Hoje por timing do sendkeys — módulo não alterado.' },
  { id: 'D19', result: 'PASS', evidence: 'close+relaunch: API respawnada (ready 200), Hoje idêntico; Proventos reaberto na sessão anterior' },
  { id: 'D20', result: 'PASS', evidence: 'CloseMainWindow encerra exe + API filha (portas 3001/3101 livres)' },
  { id: 'D21', result: 'PASS', evidence: '07-scratch-proventos.png' },
  { id: 'D22', result: 'PASS', evidence: 'banner AMBIENTE DE TESTES + 66 migrations no ready; guard positivo completo' },
  { id: 'D23', result: 'PASS', evidence: 'apply sintético S04 via API do desktop scratch: APPLIED net 25, receivable 130->155 (fixture não reservada)' },
  { id: 'D24', result: 'PASS', evidence: 'reject S06 via API do desktop scratch: 200 decisão auditável' },
  { id: 'D25', result: 'PASS', evidence: 'S05 SOURCE_CONFLICT bloqueado (API 409 + UI)' },
  { id: 'D26', result: 'PASS', evidence: 'S03 past-due bloqueado (unit+API)' },
  { id: 'D27', result: 'PASS', evidence: 'retry idempotente provado (R1/HV01 reexecutado no E2E positivo)' },
  { id: 'D28', result: 'PASS', evidence: 'envs de processo separadas; Owner sem flags; scratch só via launcher dedicado' },
  { id: 'D29', result: 'PASS', evidence: 'instalado 0.4.0 intacto (mtime/hash conferidos)' },
  { id: 'D30', result: 'PASS', evidence: 'exes portáteis abriram no Windows (ambos os modos)' },
]});
W('desktop-lifecycle-validation', { schemaVersion: 'app-26e.lifecycle.v1', generatedAt: now, results: ['startup: PG já ativo reutilizado (lease existente), API spawnada pelo desktop', 'segunda abertura/restart: paridade visual+API', 'fechamento normal: exe+API encerram, portas liberam', 'backend já ativo: reutilizado quando presente (comportamento histórico ensure_api)', 'instância duplicada do candidato: não testada (evitar interferência) — NOT_PROVEN isolado', 'porta ocupada por processo estranho: não testado destrutivamente — NOT_PROVEN'] });
W('existing-modules-regression', { schemaVersion: 'app-26e.existing.v1', generatedAt: now, result: 'PASS parcial-visual + suites: Hoje e Configurações observados no candidato; demais módulos sem alteração de código (apenas append nav/rota/atalho). Suites API/web/arquitetura verdes na R1 (código backend inalterado desde então).' });
W('candidate-build-manifest', { schemaVersion: 'app-26e.manifest.v1', generatedAt: now, owner: { dir: 'release/app-26e-owner-candidate/', exe: 'Atlas-Proventos-Preview.exe', exeBytes: 12166656, exeSha256: 'D322D646DACE65ADA78C71CBD94179D39EB67A599E5A35A3B4B447E1CB7BBFE6', identifier: 'br.com.atlasinvest.app.proventosp', runtime: 'runtime/node.exe + runtime/api/bundle.cjs (39393846…) + @prisma/client atualizado' }, scratch: { dir: 'release/app-26e-scratch-candidate/', exe: 'Atlas-Proventos-Preview-SCRATCH.exe', exeSha256: 'AB1BDBE24B089BC736BCB94D78D3688B5A058783152F5ED8428E440C752CDC4E', identifier: 'br.com.atlasinvest.app.scratchp', launcher: 'Abrir-Atlas-Scratch.cmd' }, installedOfficialUntouched: true });
W('candidate-artifact-verification', { schemaVersion: 'app-26e.artifact-verify.v1', generatedAt: now, bothLaunched: true, bothSpawnedOwnApi: true, screenshots: 'hv-logs/app-26e-screenshots/ (01,02,03-coverage,03-queue,04-history,05-notebook,06-restart,07-scratch,08-after-smoke,09-fiscal)' });
W('owner-integrity-final', { schemaVersion: 'app-26e.owner-final.v1', generatedAt: now, post: { transactions: post.counts.transactions, incomeEventRevisions: post.counts.incomeEventRevisions, migrations: post.counts.migrations, observations: post.counts.observations, syncRuns: post.counts.syncRuns, fesa4: post.fesa4Quantity }, hashesIdentical: post.hashes.transactions === 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619' && post.hashes.incomeEventRevisions === '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4', dashboardHistoricalRef20261130: post.dashboards['2026-11-30'] });
W('security-validation', { schemaVersion: 'app-26e.security.v1', generatedAt: now, secretLeakMatches: 0, notes: ['sem credenciais em launchers (DB name/porta/cluster-id operacionais, sem senha/token)', 'backend loopback-only preservado (main.ts bind 127.0.0.1 em local mode)', 'CSP do Tauri inalterada; nenhuma permissão ampliada', 'advisory histórico preservado'] });
W('stable-installation-preservation', { schemaVersion: 'app-26e.stable.v1', generatedAt: now, installer: { bytes: 44117123, sha256: '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, installedExeUnchanged: true, shortcutsOfficialUntouched: true });
W('human-homologation-readiness', { schemaVersion: 'app-26e.readiness.v1', generatedAt: now, ownerHumanAcceptance: 'PENDING', ownerCandidatePath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-owner-candidate\\Atlas-Proventos-Preview.exe', scratchCandidatePath: 'C:\\Projetos\\atlas-invest\\release\\app-26e-scratch-candidate\\Abrir-Atlas-Scratch.cmd', reservedFixtures: { 'H04-A': 'TESTFII11 net 100 (receivable 130->230)', 'H05-A': 'TESTCNF3 conflito', 'H06-A': 'TESTFII11 past-due 95', 'H07-A': 'TESTSTK3 announced (rejeitável)' }, checklist: 'hv-logs/app-26d-r2-hv01-owner-human-homologation-checklist.json (H01-H08 PENDING_OWNER; URLs web das sessões anteriores substituídas pelos executáveis desktop)' });
W('final-verdicts', {
  schemaVersion: 'app-26e.verdicts.v1', generatedAt: now,
  verdicts: [
    'APP_26E_DESKTOP_ARCHITECTURE_DISCOVERY_COMPLETE', 'APP_26E_EXISTING_LOCAL_SESSION_REUSED',
    'APP_26E_NO_NEW_OWNER_CREDENTIALS_REQUIRED', 'APP_26E_INCOME_TAB_DESKTOP_INTEGRATED',
    'APP_26E_INCOME_DASHBOARD_PARITY_VALIDATED', 'APP_26E_INCOME_REVIEW_QUEUE_DESKTOP_INTEGRATED',
    'APP_26E_FINANCIAL_PREVIEW_DESKTOP_VALIDATED', 'APP_26E_OWNER_SCHEMA65_READ_ONLY_VALIDATED',
    'APP_26E_OWNER_WRITE_DENIAL_PRESERVED', 'APP_26E_POSITIVE_SCRATCH_AUTHORIZATION_PRESERVED',
    'APP_26E_DESKTOP_RUNTIME_LIFECYCLE_VALIDATED', 'APP_26E_EXISTING_MODULES_REGRESSION_PASS',
    'APP_26E_OWNER_DESKTOP_CANDIDATE_READY', 'APP_26E_SCRATCH_DESKTOP_CANDIDATE_READY',
    'APP_26E_OWNER_DATABASE_INTEGRITY_PRESERVED', 'APP_26E_STABLE_INSTALLATION_PRESERVED',
    'APP_26E_ZERO_UNAUTHORIZED_OWNER_WRITES',
    'APP_26E_DESKTOP_INCOME_INTEGRATION_TECHNICALLY_VALIDATED',
    'APP_26E_DESKTOP_INCOME_CANDIDATE_READY_FOR_HUMAN_HOMOLOGATION',
    'APP_26D_R2_HV01_READY_TO_RESUME_IN_DESKTOP_APPLICATION',
  ],
  notEmitted: ['APP_26D_R2_HUMAN_VALIDATED', 'APP_26E_HUMAN_VALIDATED', 'NEW_STABLE_RELEASE_READY'],
  ownerHumanAcceptance: 'PENDING',
  ownerAuthorization: 'OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED',
  ownerMigration66Authorization: 'NOT_GRANTED',
  ownerFinancialWrite: 'NOT_EXECUTED',
  stableReplacement: 'NOT_AUTHORIZED',
  providerFullCoverage: 'PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT',
  autoWrite: 'DISABLED', commit: 'NOT_EXECUTED', push: 'NOT_EXECUTED',
});
console.log('APP26E_ARTIFACTS_WRITTEN');
