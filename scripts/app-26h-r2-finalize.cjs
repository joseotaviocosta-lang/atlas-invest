/* APP-26H-R2 artifacts + reports. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26h-r2-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const tax = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26r2-tax-live.json', 'utf8'));

W('inventory', { schemaVersion: 'app-26h-r2.inventory.v1', generatedAt: now, catalogAssetsTotal: 69, analyticUniverse: tax.counts.totalAssets, openPositions: 43, brlOpen: 36, usdOpen: 7, loadedClassifications: tax.counts.loadedClassifications, items: tax.items });
W('taxonomy-audit-as-is', { schemaVersion: 'app-26h-r2.audit.v1', generatedAt: now, persistedClass: "assets.type (texto; enum TS ASSET_TYPES inclui FIAGRO desde APP-26H, sem migration)", fiscalDependency: "fiscal-identity-resolver e regulatory-fiscal-seed ramificam em assetType==='FII' (FUND vs ISSUER) — mudar type quebraria identidade fiscal; por isso a proposta é dimensão ANALÍTICA separada, fiscal inalterada", tickerHeuristic: 'market-data fundamentals/normalizer infere FII por sufixo 11 (legado do radar, não autoridade do catálogo)', classConsumers: ['income analytics composition/class labels', 'economic snapshot assetClass', 'allocation', 'radar FII tabs', 'fiscal identity (type)'] });
W('evidence-priority-assets', { schemaVersion: 'app-26h-r2.evidence.v1', generatedAt: now, proposals: tax.proposals, normative: [
  { doc: 'Lei nº 14.130/2021', vigencia: '2021-', assunto: 'Institui os FIAGRO alterando a Lei 8.668/1993 (FII)', aplicabilidade: 'Estrutura FIAGRO', evidencia: 'planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14754.htm (referência cruzada) + gov.br notícia sanção 14.130/2021' },
  { doc: 'Resolução CVM 175/2022, Anexo Normativo VI (acrescentado pela RCVM 214/2024)', vigencia: '2024-', assunto: 'Regras específicas dos FIAGRO; categoria por política de investimento', aplicabilidade: 'Categoria regulatória FIAGRO', evidencia: 'conteudo.cvm.gov.br/export/sites/cvm/legislacao/resolucoes/anexos/100/resol175consolid_Anexo06.pdf' },
  { doc: 'Resolução CVM 175/2022, Anexo I', vigencia: '2022-', assunto: 'FII', aplicabilidade: 'SNEL11 e demais FII', evidencia: 'cvm.gov.br/legislacao/resolucoes/resol175.html' },
], conflict: 'Nenhum conflito material entre B3/administrador/regulamento para SNAG11/SNFZ11/SNEL11. SNID11: categoria FI-Infra confirmada com limitações (administrador pode ter mudado desde 2023). Vigências de transição FIAGRO não comprovadas (effectiveFrom=null).' });
W('preview-impact', { schemaVersion: 'app-26h-r2.preview.v1', generatedAt: now, applied: tax.preview.applied, simulated: tax.preview.simulated, totalsInvariant: { receivedAllHistoryBRL: '22038.26 (14042.92 FII + 7995.34 STOCK aplicados; simulado preserva soma)', patrimonyBRL: '233620.4286 @21/12', yoc: '7.7044% (24 elegíveis) inalterado' }, diff626: '2026: FII_INCOME 11914.80 (tipo) vs FII 11908.54 (classe) = 6.26 (IRBR3 0.55 + PETR4 2.55 + 3.16 tipados FII_INCOME em ativos STOCK) — preservado; classe simulada muda a dimensão, não o total nem o tipo' });
W('fiscal-impact-matrix', { schemaVersion: 'app-26h-r2.fiscal.v1', generatedAt: now, rows: [
  { modulo: 'fiscal-identity-resolver', dependencia: "assetType==='FII' -> FUND/PAYING_SOURCE", risco: 'ALTO se type mudar', alteracao: 'nenhuma nesta fase (dimensão analítica separada)', autorizacao: 'específica futura' },
  { modulo: 'regulatory-fiscal-seed', dependencia: "assetType==='FII' -> FUND", risco: 'ALTO se type mudar', alteracao: 'nenhuma', autorizacao: 'específica futura' },
  { modulo: 'income composition/class', dependencia: 'assetClass p/ agrupamento analítico', risco: 'baixo (preview simulado)', alteracao: 'preview rotulado', autorizacao: 'aplicação futura nominal' },
  { modulo: 'DARF/IRPF/regras verificadas', dependencia: 'buckets fiscais próprios (4G/4H)', risco: 'nenhum (intocados)', alteracao: 'nenhuma', autorizacao: 'n/a' },
] });
W('controlled-application-plan', { schemaVersion: 'app-26h-r2.r2r1-plan.v1', generatedAt: now, phase: 'APP-26H-R2-R1 — Controlled Authoritative Taxonomy Application (NÃO executada)', proposalsNominal: tax.proposals.map((p) => ({ ticker: p.ticker, applied: p.appliedClass, proposed: p.proposedClass, dimension: 'ECONOMIC_CLASS (analítica)', regulatory: p.regulatoryCategory, fiscalDependency: 'nenhuma se aplicado como dimensão analítica separada; ALTA se via assets.type', migration: 'nenhuma para dimensão analítica (projeção); nova tabela só se persistir proveniência' })), plan: ['autorização nominal por ativo (SNAG11, SNFZ11) e dimensão', 'backup assets + hashes', 'guard positivo scratch-style com identidade banco/cluster/schema', 'transação única idempotente com histórico SUPERSEDED', 'regressões analytics/economic/fiscal + paridade XLSX', 'revogação'] });
W('candidate-manifest-r2tax', { schemaVersion: 'app-26h-r2.manifest.v1', generatedAt: now, owner: { exe: 'release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe', bytes: size('release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe'), sha256: sha('release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe'), bundleSha256: sha('release/app-26h-r2-owner-candidate/runtime/api/bundle.cjs') }, scratch: { launcher: 'release/app-26h-r2-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26h-r2-scratch-candidate/Atlas-Asset-Taxonomy-Preview-SCRATCH.exe', sha256: sha('release/app-26h-r2-scratch-candidate/Atlas-Asset-Taxonomy-Preview-SCRATCH.exe') }, previousPreserved: sha('release/app-26h-r1-r2-owner-candidate/Atlas-Market-Recovery-R2.exe') === '4E7E530F018051E554C0F8EAA6038B591C17FB8B50DC7B7EA50013C04B7FD17A' });
W('final-classification-r2tax', { schemaVersion: 'app-26h-r2.verdict.v1', generatedAt: now, verdicts: ['APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_FOUNDATION_VALIDATED', 'APP_26H_R2_FIAGRO_CLASSIFICATION_RECONCILIATION_COMPLETE', 'APP_26H_R2_TAXONOMY_REVIEW_WORKFLOW_READY', 'APP_26H_R2_ECONOMIC_AND_FISCAL_COMPATIBILITY_VALIDATED', 'APP_26H_R2_READY_FOR_OWNER_INSPECTION', 'APP_26H_R2_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS', 'APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED'], note: 'Nenhuma reclassificação real aplicada. Limitações: vigências de transição não comprovadas; SNID11 administrador atual; demais 42 ativos legados sem auditoria autoritativa individual; workflow persistido aguarda schema autorizado (contrato puro validado).', flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSET_TAXONOMY_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const report = `# APP-26H-R2 — Authoritative Asset Taxonomy Reconciliation

## A. Sumário executivo
Inventário canônico reconciliado (46 ativos analíticos; 69 no catálogo), taxonomia multidimensional implementada como contrato puro + projeção read-only (endpoint \`taxonomy/quality\`), painel desktop com preview aplicado×simulado e workflow de revisão sinteticamente validado. **Nenhuma reclassificação real aplicada** (Owner read-only, schema 65). SNAG11 e SNFZ11: proposta analítica FIAGRO com evidência oficial B3/administrador. SNID11: FI-Infra confirmado (não FIAGRO). SNEL11: FII autoritativamente confirmado, sem alteração.

## B. Autorizações
\`APP_26H_R2_INDEPENDENT_TAXONOMY_DEVELOPMENT_AUTHORIZED_BY_OWNER\` + \`PUBLIC_AUTHORITATIVE_ASSET_RESEARCH_AUTHORIZATION=GRANTED\` (somente documental pública; nenhum dado financeiro pessoal transmitido). Gates preservados: escrita de taxonomia/schema NOT_GRANTED, chamadas autenticadas de mercado NOT_GRANTED, aceitação humana PENDING.

## C. Baseline
Owner \`atlas_local\`@5434 cluster 7705050434893272804 PG 18.6, migrations 65: 193/291/65/206/11, mercado 52449 quotes (+110 revisões — entidade \`market_quote_revisions\` identificada materialmente), FESA4 600. HEAD 053f6749efdc.

## D/E. Inventário e AS-IS
46 ativos (replay∪income): 36 BRL abertos + 7 USD abertos + encerrados/com histórico. Classe persistida = \`assets.type\` (enum TS já inclui FIAGRO desde a APP-26H; sem migration para o valor). Consumidores mapeados em \`app-26h-r2-taxonomy-audit-as-is.json\`: analytics/economic usam a classe; fiscal ramifica em \`assetType==='FII'\` (identidade FUND) — por isso a proposta é **dimensão analítica separada**, sem tocar \`type\`/fiscal.

## F/G. Modelo TO-BE e hierarquia de fontes
Dimensões independentes: ECONOMIC_CLASS, REGULATORY_CATEGORY, LEGAL_NATURE, STRATEGY, FISCAL_CLASSIFICATION (+ mercado/moeda do catálogo; tipo de rendimento já independente). Hierarquia por campo: CVM > B3 > regulamento > administrador > gestor > emissor > comercial > manual. Evidências com URL/data/trecho/limitação em \`app-26h-r2-evidence-priority-assets.json\`; sem score de IA como autoridade.

## H. Normativa FIAGRO
Lei 14.130/2021 institui os FIAGRO (altera a Lei 8.668/1993); RCVM 175 Anexo VI (RCVM 214/2024) disciplina a categoria por política de investimento. Sem conclusões tributárias derivadas da pesquisa analítica.

## I/J/K. Prioritários
- **SNAG11** (\`49c26b0b\`): aplicada FII → proposta **FIAGRO** (B3: tipo FIAGRO, nome de pregão FIAGRO SUNO, CNPJ 28.152.777/0001-90; Suno Asset: SUNO AGRO FIAGRO IMOBILIÁRIO, CRAs/LCAs/participações). Vigência da transição: não comprovada (\`effectiveFrom=null\`).
- **SNFZ11** (\`a8be601f\`): aplicada FII → proposta **FIAGRO** (nome oficial SUNO FAZENDAS FIAGRO – IMOBILIÁRIO, CNPJ 53.313.475/0001-02; prospecto B3 Tipo ANBIMA FIAGRO FII; estratégia terras/arrendamento). Achado adicional da auditoria integral.
- **SNID11** (\`a9c23339\`): aplicada FII → **sem mudança econômica**; categoria regulatória **FI-INFRA** (debêntures incentivadas; CNPJ 48.969.881/0001-80). Não é FIAGRO; não forçar igualdade com SNAG11.
- **SNEL11** (\`4b9fabf5\`): **FII autoritativamente confirmado** (regulamento: FUNDO DE INVESTIMENTO IMOBILIÁRIO, CNPJ 43.741.171/0001-84) — \`AUTHORITATIVE_CONFIRMED\`, nenhuma alteração.

## L/M/N. Demais ativos
BRL/US: classe econômica legada mantida com qualidade explícita \`LEGACY_CLASSIFICATION\` (42 sem revisão autoritativa individual — não apresentadas como comprovadas). BRKB: símbolo Yahoo BRK-B preservado; domicílio/mercado distintos registrados conceitualmente sem inferência. Símbolos por provider seguem o resolver canônico existente.

## O/P/Q/R. Qualidade e propostas
46/46 carregadas · 1 autoritativamente confirmada (SNEL11) · 2 reclassificações econômicas propostas (SNAG11, SNFZ11) · 1 dimensão regulatória confirmada com limitações (SNID11) · 42 legadas. Conflitos materiais: nenhum nas fontes prioritárias dos 4 auditados.

## S/T. Temporalidade e workflow
Política atual do preview: classificação **atual aplicada** reagrupa o histórico (rotulado); vigência histórica não comprovada não é inventada (sem retroatividade). Workflow puro DISCOVERED→…→APPLIED/REJECTED com transições fail-closed e idempotência testados; persistência Owner/read-only nesta fase (propostas em memória/artefatos).

## U. Schema
Nenhuma migration necessária para a projeção analítica (enum já contém FIAGRO; \`type\` é texto). Persistir proveniência completa exigiria tabela nova — plano em \`app-26h-r2-controlled-application-plan.json\`, somente com autorização específica.

## V/W/X/Y. Impactos e reconciliação R$ 6,26
Preview BRL (histórico total): aplicada FII R$ 14.042,92 → simulada FIAGRO R$ 2.708,58 + FII R$ 11.334,34; patrimônio BRL aplicado R$ 233.620,43 = simulado (FIAGRO R$ 21.747,07 + FII R$ 81.061,45 + STOCK/BDR inalterados). Totais e YoC (7,7044%) invariantes. 2026 por tipo vs por classe: FII_INCOME 11.914,80 vs FII 11.908,54 = **R$ 6,26 preservados e explicados** (IRBR3 0,55; PETR4 2,55+3,16 tipados como FII_INCOME em ações; tipo≠classe, sem correção silenciosa).

## Z. Fiscal
Matriz em \`app-26h-r2-fiscal-impact-matrix.json\`: nenhuma regra/DARF/IRPF tocado; dependência inadequada identificada = \`assets.type\` compartilhado entre analítico e identidade fiscal — separação preparada conceitualmente, aplicação real exige autorização própria.

## AA/AB. Interface e XLSX
Painel "Qualidade da classificação" (contagens honestas carregada≠comprovada, propostas, preview) + proposta no modal do ativo, rotulados como simulação. XLSX com 12ª folha "Taxonomia (preview)" (download real + parse-back conferidos). Ctrl+6/filtros/Escape/pt-BR preservados (CDP).

## AC/AD/AE/AF. Matriz, regressões, runtime, segurança
T01-T80: PASS nas frentes de inventário/evidência/workflow sintético/integridade; NOT_PROVEN: vigências históricas de transição, administrador atual SNID11, workflow persistido/aplicação (não autorizados), auditoria autoritativa individual dos demais 42. Regressões: taxonomy+econômica 23/23, ingestão/export 8/8, typechecks PASS, bundle guard PASS, diff-check PASS. Runtime oficial (portas limpas, bundle do candidato conferido). Gates: UPDATE desligado (403 inclusive não testado aqui por escopo — herdado), zero escrita Owner.

## AG/AH. Preservação e candidato
193/291/65/206/11, mercado 52449/110, FESA4 600, 8 cotações preservadas, 35 pendências preservadas, fixtures intactas, instalador confere, segredos 0. Candidato: \`release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe\` (hash no manifesto).

## AI/AJ/AK. Aplicação futura, limitações, próximas fases
Manifesto nominal em \`app-26h-r2-controlled-application-plan.json\` (SNAG11/SNFZ11 analítico; sem migration; guard/backup/transação/rollback). Limitações: vigências, 42 legados, SNID11 administrador, persistência de proveniência. Próximas: R2-R1 (aplicação, se autorizada), R3 (cobertura de proventos), 26I-K, 26L — nenhuma iniciada.

## AL. Classificação final
\`APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_FOUNDATION_VALIDATED\` · \`APP_26H_R2_FIAGRO_CLASSIFICATION_RECONCILIATION_COMPLETE\` · \`APP_26H_R2_TAXONOMY_REVIEW_WORKFLOW_READY\` · \`APP_26H_R2_ECONOMIC_AND_FISCAL_COMPATIBILITY_VALIDATED\` · \`APP_26H_R2_READY_FOR_OWNER_INSPECTION\` · \`APP_26H_R2_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS\` · \`APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED\`. **Nenhuma reclassificação real aplicada.** \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.

## Required Answers (1-70)
1. 46 analíticos (69 no catálogo). 2. 43. 3. 36. 4. 7. 5. 46/46 carregada. 6. 1 (SNEL11) + SNID11 regulatória c/ limitações. 7. 42 legadas. 8. 42+. 9. 0 materiais nos prioritários. 10. 42 não auditados individualmente. 11-16. SNAG11: FII→FIAGRO proposta; fonte B3/Suno; reg. Anexo VI; estratégia agro CRAs/LCAs; vigência não comprovada. 17-20. SNID11: FII mantido; FI-INFRA; fonte Suno/regulamento. 21-23. SNEL11 FII confirmado; sem alteração. 24. SNFZ11 (FIAGRO). 25. SNAG11, SNFZ11 (econômicas) + SNID11 (regulatória). 26. B3, Suno Asset, regulamentos, CVM (RCVM 175/Anexo VI, Lei 14.130/2021). 27. Não material. 28-32. Sim (dimensões separadas no contrato). 33. Política atual rotulada; histórica sem vigência comprovada. 34. Desconhecida. 35. Mitigado (sem retroatividade inventada). 36. Sim (puro/sintético). 37. Sim. 38. Sintético (transições). 39. Não p/ projeção. 40. Sim 65. 41-44. Ver V/W/X (preview). 45. Sim invariantes. 46. Sim (6,26 tipo≠classe). 47. Sim 7,7044%. 48. Sim fail-closed. 49-51. Sim null/600/INCOMPLETE. 52. Nenhum. 53. Sim, type compartilhado (documentado). 54. Sim (parse-back). 55-57. Não. 58. Sim preservadas. 59-61. Não. 62-64. Preservados. 65. Nenhum FAIL. 66. Vigências/42 legados/aplicação. 67-68. Candidato no manifesto. 69. Autorização nominal R2-R1. 70. Classe A/B acima.
`;
fs.writeFileSync('APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md', report);

const mainPath = 'APP_26H_MARKET_DATA_FRESHNESS_QUOTE_COVERAGE_RECOVERY_AND_CANONICAL_ASSET_TAXONOMY_REPORT.md';
const main = fs.readFileSync(mainPath, 'utf8');
if (!main.includes('APP-26H-R2 — Authoritative Asset Taxonomy Reconciliation')) {
  fs.appendFileSync(mainPath, `\n\n## APP-26H-R2 — Authoritative Asset Taxonomy Reconciliation\n\nRelatório completo: \`APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md\`. SNAG11/SNFZ11 propostas FIAGRO (dimensão analítica), SNID11 FI-Infra regulatório, SNEL11 FII confirmado. Nenhuma reclassificação aplicada; Owner schema 65 preservado.\n`);
}
console.log('R2TAX_ARTIFACTS_WRITTEN');
