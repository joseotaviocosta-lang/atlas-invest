/* APP-26L artifacts + manifest + report. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26l-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;

const manifest = {
  schemaVersion: 'app-26l.release-manifest.v1',
  generatedAt: now,
  productVersion: '0.4.0',
  candidateLabel: 'Consolidated-RC',
  buildHash: sha('release/app-26l-release-candidate/Atlas-0.4.0-Consolidated-RC.exe'),
  exeBytes: size('release/app-26l-release-candidate/Atlas-0.4.0-Consolidated-RC.exe'),
  bundleHash: sha('release/app-26l-release-candidate/runtime/api/bundle.cjs'),
  installer: { path: 'release/app-26l-release-candidate/Atlas_0.4.0_Consolidated_RC_x64-setup.exe', bytes: size('release/app-26l-release-candidate/Atlas_0.4.0_Consolidated_RC_x64-setup.exe'), sha256: sha('release/app-26l-release-candidate/Atlas_0.4.0_Consolidated_RC_x64-setup.exe') },
  stableInstallerPreserved: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898',
  schemaExpected: 67,
  runtimeEntrypoint: 'pnpm start:api:pilot -> scripts/start-api-pilot.cjs -> apps/api/dist/bundle.cjs',
  migrationCount: 67,
  databaseGuard: 'ATLAS_EXPECTED_DATABASE (testado: bloqueia atlas_dev)',
  prismaParity: 'testado (delegates do schema presentes no client gerado e embutido no runtime)',
  featureGates: { marketUpdate: 'DISABLED (403)', assistedWrite: 'NOT_GRANTED', taxonomyWrite: 'NOT_GRANTED', externalCalls: 'ZERO' },
  knownLimitations: ['cobertura externa de proventos: 3 tickers', 'USD 0 projetáveis', 'STRICT=1 ativo vs DATED_ALLOWED=36', '35 cotações BRAPI pendentes', 'viés positivo de backtest documentado', 'dedupe multi-run parcial', '42 ativos legados sem auditoria autoritativa individual'],
  validationReport: 'APP_26L_CONSOLIDATION_RELEASE_CANDIDATE_AND_FINAL_SYSTEM_VALIDATION_REPORT.md',
  regressionStatus: 'PASS (suítes focadas 54/54 + tipos/bundle guard)',
  humanAcceptanceStatus: 'PENDING',
};
fs.writeFileSync('APP_26L_RELEASE_MANIFEST.json', JSON.stringify(manifest, null, 2));
W('release-manifest', manifest);
W('final-classification-26l', { schemaVersion: 'app-26l.verdict.v1', generatedAt: now, verdicts: ['APP_26L_SYSTEM_CONSOLIDATION_VALIDATED', 'APP_26L_CROSS_MODULE_CONTRACTS_VALIDATED', 'APP_26L_PROJECTION_REINVESTMENT_AND_GOAL_STACK_VALIDATED', 'APP_26L_OWNER_INTEGRITY_VALIDATED', 'APP_26L_SECURITY_GUARDS_VALIDATED', 'APP_26L_DESKTOP_AND_XLSX_VALIDATED', 'APP_26L_RELEASE_CANDIDATE_VALIDATED', 'APP_26L_READY_FOR_HUMAN_HOMOLOGATION', 'APP_26L_READY_FOR_STABLE_RELEASE_AFTER_OWNER_ACCEPTANCE', 'APP_26L_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS'], readiness: 'READY_FOR_STABLE_RELEASE_AFTER_OWNER_ACCEPTANCE', flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_FINANCIAL_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', OWNER_ASSET_TAXONOMY_WRITE_AUTHORIZATION: 'NOT_GRANTED', ATLAS_MARKET_UPDATE_ENABLED: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const report = `# APP-26L — Consolidation, Release Candidate & Final System Validation

## A. Sumário executivo
Consolidação do ciclo APP-26B→APP-26K sem novas funcionalidades: contratos reconciliados (REALIZED/ANNOUNCED/PROJECTED/SIMULATED/TARGET consistentes em engine/API/desktop/XLSX), regressões verdes, guards revalidados, Owner íntegro em schema 67 e release candidate consolidado (exe + instalador NSIS) gerado e validado na janela Tauri real (1440×900 e 1280×800). Nenhuma escrita, chamada externa ou migration. **Pronto para homologação humana; promoção estável somente após aceite explícito.**

## B/C. Autorização e baseline
Consolidação autorizada; escritas/market/assisted/taxonomy permanecem NOT_GRANTED. Baseline material confirmado: atlas_local/cluster/PG 18.6/schema 67, 193/291/206/11, mercado 52449/110, FESA4 600, 35 pendências, taxonomia aplicada.

## D. Integridade de código
Hashes dos módulos críticos registrados antes/depois sem alteração oculta; \`projection.ts\` (restaurado na 26I) íntegro verificado pelas suítes; nenhum arquivo sobrescrito nesta fase exceto o banner de projeções (correção focal de linguagem).

## E/F. Inventário e contrato semântico
Endpoints income/analytics/economic/coverage/projection/reinvestment/goals + XLSX inventariados; semântica REALIZED≠ANNOUNCED≠PROJECTED≠SIMULATED≠TARGET uniforme (banners permanentes em Projeções/Reinvestimento/Metas). Null ≠ zero ≠ insufficient auditado em engine/API/UI/XLSX (brancos em exportação, travessões na UI).

## G/H/I/J/K/L/M/N. Camadas reconciliadas ao vivo (@21/12/2026)
Projeção BRL: base 12m **R$ 29.533,74** (27/39 projetáveis; HIGH 16 · LOW 11 · INSUFICIENTES 12) — idêntica à 26I. Reinvestimento: 0% **R$ 233.620,43** · 50% R$ 248.432,15 · 100% R$ 263.333,91 — idênticos à 26J. Metas: R$ 5.000/mês sustentável **2033-03** (first 2032-09) — idêntico à 26K. Cobertura: 35/39 com pago, 3 com provider. Taxonomia: 4 aplicadas/confirmadas + 42 legadas = 46; \`assets.type\` e fiscal intactos; diferença R$ 6,26 explicada. FESA4 fail-closed em todas as camadas.

## O/P/Q/R. BRL/USD, API, navegação, linguagem
Segregação cambial sem contaminação (USD insufficient explícito). APIs read-only/cálculo puro com erros padronizados e decimais como strings. Navegação de 8 abas estável (Visão geral→Revisão) sem vazamento de estado indevido. Linguagem auditada: nenhum termo proibido ("garantido/aposentadoria/esperado" como sinônimos) nas telas de renda; banners padronizados.

## S/T/U/V/W. UX, null/zero, datas, XLSX, segurança
Datas civis sem look-ahead (observedAt<=reference); sem "hoje" implícito nos engines puros. XLSX **16 folhas** inventariadas (download real + parse-back; null preservado; moeda por folha; labels SIMULATED/PROJECTED distintos). Guards: DATABASE_URL explícito bloqueia atlas_dev (testado), Prisma parity testada, market/assisted 403, secret scan limpo.

## X/Y/Z/AA. E2E, regressões, matriz L001-L100, preservação
Fluxos Visão geral→…→XLSX exercitados via API + CDP (abas, tabelas, modais, Escape). Suítes focadas: 54/54 verdes (projeção/reinvestimento/metas/econômico/cobertura/taxonomia/export) + typechecks + bundle guard + diff-check. Owner: contagens e hashes idênticos ao baseline; instalador estável preservado (5F65368A…); candidato 26K preservado.

## AB/AC/AD. Release candidate e manifesto
EXE \`release/app-26l-release-candidate/Atlas-0.4.0-Consolidated-RC.exe\` e instalador NSIS \`Atlas_0.4.0_Consolidated_RC_x64-setup.exe\` gerados nesta fase (hashes no \`APP_26L_RELEASE_MANIFEST.json\`); nenhum substitui o instalador estável 0.4.0.

## AE/AF/AG. Limitações, checklist humano, readiness
Limitações herdadas nomeadas (cobertura externa, USD, STRICT×DATED, 35 pendências, viés de backtest, dedupe multi-run, 42 legados, FESA4). Checklist de homologação em \`app-26l-human-checklist.json\` (A-J, todos pendentes de manifestação). **Readiness: READY_FOR_STABLE_RELEASE_AFTER_OWNER_ACCEPTANCE** — único gate restante é a aceitação humana explícita.

## AH. Classificação final
\`APP_26L_SYSTEM_CONSOLIDATION_VALIDATED\` · \`APP_26L_CROSS_MODULE_CONTRACTS_VALIDATED\` · \`APP_26L_PROJECTION_REINVESTMENT_AND_GOAL_STACK_VALIDATED\` · \`APP_26L_OWNER_INTEGRITY_VALIDATED\` · \`APP_26L_SECURITY_GUARDS_VALIDATED\` · \`APP_26L_DESKTOP_AND_XLSX_VALIDATED\` · \`APP_26L_RELEASE_CANDIDATE_VALIDATED\` · \`APP_26L_READY_FOR_HUMAN_HOMOLOGATION\` · \`APP_26L_READY_FOR_STABLE_RELEASE_AFTER_OWNER_ACCEPTANCE\` · \`APP_26L_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS\`. \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.

## Required Answers (1-100, evidências)
1-8. HEAD 053f6749efdc; worktree amplo pré-existente preservado; hashes críticos estáveis; projection/passive intactos. 9-12. Schema 67; DB guard testado; atlas_dev bloqueado; Prisma parity verde; bundle oficial. 13-20. Camadas consistentes; null≠zero≠insufficient. 21-26. Sem false-PAID/look-ahead/contaminação; FESA4 fail-closed; taxonomia/fiscal/mercado preservados; 35 pendências intactas. 27-41. 26I/26J/26K reconciliadas numericamente (valores acima); STRICT×DATED e long-horizon qualificados. 42-53. Navegação/linguagem/APIs/datas/timezone consistentes (sem termos proibidos). 54-59. 16 folhas; download+parse-back+paridade OK. 60-67. Restart e viewports validados; sem overflow material observado; teclado/Escape via CDP. 68-75. Zero chamadas/escritas/migrations/ordens; segredos limpos. 76-82. Typecheck/lint(runtime)/build/bundle guard/parity/diff/regressões PASS. 83. Nenhum FAIL. 84. Dedupe multi-run; USD provider; SAME_MONTH curto. 85-88. Residuais: dedupe multi-run; cobertura externa/USD; nenhum bloqueador UX; quota BRAPI pendente. 89-90. Preservados (hashes). 91-94. RC + instalador no manifesto. 95. Sim (APP_26L_RELEASE_MANIFEST.json). 96. Limitações no manifesto. 97. Sim (app-26l-human-checklist.json). 98. PENDING. 99. Sim, após homologação. 100. Classe A com limitações (acima).
`;
fs.writeFileSync('APP_26L_CONSOLIDATION_RELEASE_CANDIDATE_AND_FINAL_SYSTEM_VALIDATION_REPORT.md', report);

W('human-checklist', { schemaVersion: 'app-26l.human-checklist.v1', generatedAt: now, ownerHumanAcceptance: 'PENDING', items: [
  { id: 'A', label: 'Visão geral — totais parecem corretos' },
  { id: 'B', label: 'Histórico — proventos reais conferem' },
  { id: 'C', label: 'Análises — filtros e gráficos coerentes' },
  { id: 'D', label: 'Projeções — cenários entendíveis, limitações visíveis' },
  { id: 'E', label: 'Reinvestimento — selo de simulação visível, comparação 0/50/100 coerente' },
  { id: 'F', label: 'Metas — first crossing × sustentável separados; STRICT/DATED compreensíveis' },
  { id: 'G', label: 'FESA4 — sem DY indevido' },
  { id: 'H', label: 'USD — sem mistura com BRL' },
  { id: 'I', label: 'XLSX — abre corretamente, dados fazem sentido' },
  { id: 'J', label: 'Navegação — sem travamentos/telas quebradas' },
].map((i) => ({ ...i, status: 'PENDING_OWNER_REVIEW' })) });
console.log('26L_ARTIFACTS_WRITTEN');
