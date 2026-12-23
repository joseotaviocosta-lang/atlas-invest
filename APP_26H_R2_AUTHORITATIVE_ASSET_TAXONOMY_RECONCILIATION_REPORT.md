# APP-26H-R2 — Authoritative Asset Taxonomy Reconciliation

## A. Sumário executivo
Inventário canônico reconciliado (46 ativos analíticos; 69 no catálogo), taxonomia multidimensional implementada como contrato puro + projeção read-only (endpoint `taxonomy/quality`), painel desktop com preview aplicado×simulado e workflow de revisão sinteticamente validado. **Nenhuma reclassificação real aplicada** (Owner read-only, schema 65). SNAG11 e SNFZ11: proposta analítica FIAGRO com evidência oficial B3/administrador. SNID11: FI-Infra confirmado (não FIAGRO). SNEL11: FII autoritativamente confirmado, sem alteração.

## B. Autorizações
`APP_26H_R2_INDEPENDENT_TAXONOMY_DEVELOPMENT_AUTHORIZED_BY_OWNER` + `PUBLIC_AUTHORITATIVE_ASSET_RESEARCH_AUTHORIZATION=GRANTED` (somente documental pública; nenhum dado financeiro pessoal transmitido). Gates preservados: escrita de taxonomia/schema NOT_GRANTED, chamadas autenticadas de mercado NOT_GRANTED, aceitação humana PENDING.

## C. Baseline
Owner `atlas_local`@5434 cluster 7705050434893272804 PG 18.6, migrations 65: 193/291/65/206/11, mercado 52449 quotes (+110 revisões — entidade `market_quote_revisions` identificada materialmente), FESA4 600. HEAD 053f6749efdc.

## D/E. Inventário e AS-IS
46 ativos (replay∪income): 36 BRL abertos + 7 USD abertos + encerrados/com histórico. Classe persistida = `assets.type` (enum TS já inclui FIAGRO desde a APP-26H; sem migration para o valor). Consumidores mapeados em `app-26h-r2-taxonomy-audit-as-is.json`: analytics/economic usam a classe; fiscal ramifica em `assetType==='FII'` (identidade FUND) — por isso a proposta é **dimensão analítica separada**, sem tocar `type`/fiscal.

## F/G. Modelo TO-BE e hierarquia de fontes
Dimensões independentes: ECONOMIC_CLASS, REGULATORY_CATEGORY, LEGAL_NATURE, STRATEGY, FISCAL_CLASSIFICATION (+ mercado/moeda do catálogo; tipo de rendimento já independente). Hierarquia por campo: CVM > B3 > regulamento > administrador > gestor > emissor > comercial > manual. Evidências com URL/data/trecho/limitação em `app-26h-r2-evidence-priority-assets.json`; sem score de IA como autoridade.

## H. Normativa FIAGRO
Lei 14.130/2021 institui os FIAGRO (altera a Lei 8.668/1993); RCVM 175 Anexo VI (RCVM 214/2024) disciplina a categoria por política de investimento. Sem conclusões tributárias derivadas da pesquisa analítica.

## I/J/K. Prioritários
- **SNAG11** (`49c26b0b`): aplicada FII → proposta **FIAGRO** (B3: tipo FIAGRO, nome de pregão FIAGRO SUNO, CNPJ 28.152.777/0001-90; Suno Asset: SUNO AGRO FIAGRO IMOBILIÁRIO, CRAs/LCAs/participações). Vigência da transição: não comprovada (`effectiveFrom=null`).
- **SNFZ11** (`a8be601f`): aplicada FII → proposta **FIAGRO** (nome oficial SUNO FAZENDAS FIAGRO – IMOBILIÁRIO, CNPJ 53.313.475/0001-02; prospecto B3 Tipo ANBIMA FIAGRO FII; estratégia terras/arrendamento). Achado adicional da auditoria integral.
- **SNID11** (`a9c23339`): aplicada FII → **sem mudança econômica**; categoria regulatória **FI-INFRA** (debêntures incentivadas; CNPJ 48.969.881/0001-80). Não é FIAGRO; não forçar igualdade com SNAG11.
- **SNEL11** (`4b9fabf5`): **FII autoritativamente confirmado** (regulamento: FUNDO DE INVESTIMENTO IMOBILIÁRIO, CNPJ 43.741.171/0001-84) — `AUTHORITATIVE_CONFIRMED`, nenhuma alteração.

## L/M/N. Demais ativos
BRL/US: classe econômica legada mantida com qualidade explícita `LEGACY_CLASSIFICATION` (42 sem revisão autoritativa individual — não apresentadas como comprovadas). BRKB: símbolo Yahoo BRK-B preservado; domicílio/mercado distintos registrados conceitualmente sem inferência. Símbolos por provider seguem o resolver canônico existente.

## O/P/Q/R. Qualidade e propostas
46/46 carregadas · 1 autoritativamente confirmada (SNEL11) · 2 reclassificações econômicas propostas (SNAG11, SNFZ11) · 1 dimensão regulatória confirmada com limitações (SNID11) · 42 legadas. Conflitos materiais: nenhum nas fontes prioritárias dos 4 auditados.

## S/T. Temporalidade e workflow
Política atual do preview: classificação **atual aplicada** reagrupa o histórico (rotulado); vigência histórica não comprovada não é inventada (sem retroatividade). Workflow puro DISCOVERED→…→APPLIED/REJECTED com transições fail-closed e idempotência testados; persistência Owner/read-only nesta fase (propostas em memória/artefatos).

## U. Schema
Nenhuma migration necessária para a projeção analítica (enum já contém FIAGRO; `type` é texto). Persistir proveniência completa exigiria tabela nova — plano em `app-26h-r2-controlled-application-plan.json`, somente com autorização específica.

## V/W/X/Y. Impactos e reconciliação R$ 6,26
Preview BRL (histórico total): aplicada FII R$ 14.042,92 → simulada FIAGRO R$ 2.708,58 + FII R$ 11.334,34; patrimônio BRL aplicado R$ 233.620,43 = simulado (FIAGRO R$ 21.747,07 + FII R$ 81.061,45 + STOCK/BDR inalterados). Totais e YoC (7,7044%) invariantes. 2026 por tipo vs por classe: FII_INCOME 11.914,80 vs FII 11.908,54 = **R$ 6,26 preservados e explicados** (IRBR3 0,55; PETR4 2,55+3,16 tipados como FII_INCOME em ações; tipo≠classe, sem correção silenciosa).

## Z. Fiscal
Matriz em `app-26h-r2-fiscal-impact-matrix.json`: nenhuma regra/DARF/IRPF tocado; dependência inadequada identificada = `assets.type` compartilhado entre analítico e identidade fiscal — separação preparada conceitualmente, aplicação real exige autorização própria.

## AA/AB. Interface e XLSX
Painel "Qualidade da classificação" (contagens honestas carregada≠comprovada, propostas, preview) + proposta no modal do ativo, rotulados como simulação. XLSX com 12ª folha "Taxonomia (preview)" (download real + parse-back conferidos). Ctrl+6/filtros/Escape/pt-BR preservados (CDP).

## AC/AD/AE/AF. Matriz, regressões, runtime, segurança
T01-T80: PASS nas frentes de inventário/evidência/workflow sintético/integridade; NOT_PROVEN: vigências históricas de transição, administrador atual SNID11, workflow persistido/aplicação (não autorizados), auditoria autoritativa individual dos demais 42. Regressões: taxonomy+econômica 23/23, ingestão/export 8/8, typechecks PASS, bundle guard PASS, diff-check PASS. Runtime oficial (portas limpas, bundle do candidato conferido). Gates: UPDATE desligado (403 inclusive não testado aqui por escopo — herdado), zero escrita Owner.

## AG/AH. Preservação e candidato
193/291/65/206/11, mercado 52449/110, FESA4 600, 8 cotações preservadas, 35 pendências preservadas, fixtures intactas, instalador confere, segredos 0. Candidato: `release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe` (hash no manifesto).

## AI/AJ/AK. Aplicação futura, limitações, próximas fases
Manifesto nominal em `app-26h-r2-controlled-application-plan.json` (SNAG11/SNFZ11 analítico; sem migration; guard/backup/transação/rollback). Limitações: vigências, 42 legados, SNID11 administrador, persistência de proveniência. Próximas: R2-R1 (aplicação, se autorizada), R3 (cobertura de proventos), 26I-K, 26L — nenhuma iniciada.

## AL. Classificação final
`APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_FOUNDATION_VALIDATED` · `APP_26H_R2_FIAGRO_CLASSIFICATION_RECONCILIATION_COMPLETE` · `APP_26H_R2_TAXONOMY_REVIEW_WORKFLOW_READY` · `APP_26H_R2_ECONOMIC_AND_FISCAL_COMPATIBILITY_VALIDATED` · `APP_26H_R2_READY_FOR_OWNER_INSPECTION` · `APP_26H_R2_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS` · `APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED`. **Nenhuma reclassificação real aplicada.** `OWNER_HUMAN_ACCEPTANCE=PENDING`.

## Required Answers (1-70)
1. 46 analíticos (69 no catálogo). 2. 43. 3. 36. 4. 7. 5. 46/46 carregada. 6. 1 (SNEL11) + SNID11 regulatória c/ limitações. 7. 42 legadas. 8. 42+. 9. 0 materiais nos prioritários. 10. 42 não auditados individualmente. 11-16. SNAG11: FII→FIAGRO proposta; fonte B3/Suno; reg. Anexo VI; estratégia agro CRAs/LCAs; vigência não comprovada. 17-20. SNID11: FII mantido; FI-INFRA; fonte Suno/regulamento. 21-23. SNEL11 FII confirmado; sem alteração. 24. SNFZ11 (FIAGRO). 25. SNAG11, SNFZ11 (econômicas) + SNID11 (regulatória). 26. B3, Suno Asset, regulamentos, CVM (RCVM 175/Anexo VI, Lei 14.130/2021). 27. Não material. 28-32. Sim (dimensões separadas no contrato). 33. Política atual rotulada; histórica sem vigência comprovada. 34. Desconhecida. 35. Mitigado (sem retroatividade inventada). 36. Sim (puro/sintético). 37. Sim. 38. Sintético (transições). 39. Não p/ projeção. 40. Sim 65. 41-44. Ver V/W/X (preview). 45. Sim invariantes. 46. Sim (6,26 tipo≠classe). 47. Sim 7,7044%. 48. Sim fail-closed. 49-51. Sim null/600/INCOMPLETE. 52. Nenhum. 53. Sim, type compartilhado (documentado). 54. Sim (parse-back). 55-57. Não. 58. Sim preservadas. 59-61. Não. 62-64. Preservados. 65. Nenhum FAIL. 66. Vigências/42 legados/aplicação. 67-68. Candidato no manifesto. 69. Autorização nominal R2-R1. 70. Classe A/B acima.

---

## APP-26H-R2-HV01 — Taxonomy Semantic Integrity & Analytical Reconciliation

### HV01/HV02 — Universo 45×46 e estados reconciliados
Conjuntos materiais: catálogo registrado 69 · income 35 · transações 44 · posições abertas 43 · **união analítica open∪income = 46**. O ativo adicional é **UNIP3** (2 dividendos pagos em 2025-12-16, zero transações; fora do TTM da 26G, dentro do universo amplo da taxonomia) — diferença legítima de escopo, não duplicidade. Income-sem-posição: ISAE4/UNIP3/VIVT3; abertos-sem-income: 11; transacionado-encerrado-sem-income: STBP3. Estados exclusivos por ativo agora somam 46: 1 confirmada (SNEL11) + 3 propostas econômicas (SNAG11→FIAGRO, SNFZ11→FIAGRO, SNID11→FI_INFRA) + 0 só-com-limitações + 42 legadas. O 46º faltante da R2 era SNID11 (só regulatória); contagens por dimensão são sobrepostas e rotuladas.

### HV03/HV04 — FI-Infra e evidências
SNID11 ganha proposta **analítica** FI_INFRA (rótulo desktop "FI-Infra — Fundos de Infraestrutura"), com categoria regulatória FI-INFRA separada; `assets.type` e identidade fiscal intocados. SNAG11/SNFZ11 FIAGRO e SNEL11 FII reconfirmados sem repetir a pesquisa integral; vigências permanecem `null` (sem retroatividade inventada).

### HV05/HV11/HV12 — Separação fiscal, resolver e persistência
Mapa de dependências em `app-26h-r2-hv01-fiscal-dependency-map.json` (fiscal ramifica em `type==='FII'`). Novo resolver por viewMode (APPLIED/PROPOSED_PREVIEW/HISTORICAL_AS_OF/CURRENT_CLASSIFICATION_HISTORICAL_GROUPING), determinístico e sem mutação. Arquitetura persistente escolhida: tabela versionada `asset_taxonomy_classifications` (migration 67 futura) — SQL validado **somente em scratch** (duplicado ACTIVE rejeitado, supersessão e readback corretos, fixtures removidas); Owner segue schema 65 sem a tabela e o candidato não a exige. Guard positivo (banco+cluster+autorização+escopo) testado, incluindo recusa do Owner.

### HV06/HV07/HV08/HV09 — Preview por período (reconciliação completa)
| Período | Aplicada BRL | Simulada BRL | FII aplicada→simulada | FIAGRO simulado | FI_INFRA simulado |
|---|---:|---:|---:|---:|---:|
| 2025 | 6.093,91 | 6.093,91 | 2.134,38 → 1.645,62 | 408,16 | 80,60 |
| 2026/TTM | 15.944,35 | 15.944,35 | 11.908,54 → 9.236,12 | 2.300,42 | 372,00 |
| Histórico | 22.038,26 | 22.038,26 | 14.042,92 → 10.881,74 | 2.708,58 | 452,60 |

A divergência condicional de **R$ 2.134,38 está explicada**: é exatamente o FII aplicado de 2025 (o preview da R2 era histórico completo; a referência APP-26F era 2026). Nominais: SNAG11 transfere 368,16 (2025) + 2.070,72 (2026); SNFZ11 40,00 + 229,70; SNID11 80,60 + 372,00. Conservação por período/moeda exata (deltas somam zero), sem duplicidade/perda. Diferença R$ 6,26 (tipo≠classe) preservada e explicada; tipos de rendimento intocados. Patrimônio simulado: FIAGRO R$ 21.747,07, FI_INFRA R$ 3.016,30, FII R$ 78.045,15 — total BRL invariante R$ 233.620,43; YoC 7,7044% invariante.

### HV10/HV13-HV15 — Fundamentos, scratch, interface/XLSX
YoC/DY/coverage intocados (FESA4 DY null, 600, custo INCOMPLETE). Scratch: store em memória (apply/idempotente/conflito/supersessão/rollback) + SQL real em atlas_r2_scratch — fixtures H04-A/H07-A não consumidas. Desktop: distribuição exclusiva reconciliada, seletor de período + toggle aplicada/simulada, modal com proposta. XLSX 12 folhas com seção por período (download real + parse-back conferidos: totais 2025/2026/ALL idênticos nas duas visões).

### Classificação
`APP_26H_R2_HV01_TAXONOMY_SEMANTIC_INTEGRITY_VALIDATED` · `APP_26H_R2_HV01_FI_INFRA_ANALYTICAL_CLASSIFICATION_READY` · `APP_26H_R2_HV01_ASSET_UNIVERSE_AND_STATUS_RECONCILED` · `APP_26H_R2_HV01_INCOME_AND_PORTFOLIO_PREVIEW_RECONCILED` · `APP_26H_R2_HV01_FISCAL_IDENTITY_PRESERVED` · `APP_26H_R2_HV01_CONTROLLED_APPLICATION_MANIFEST_READY` · `APP_26H_R2_HV01_READY_FOR_OWNER_INSPECTION` · `APP_26H_R2_HV01_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS` · `APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED`. Nenhuma aplicação real. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

---

## APP-26H-R2-R1-A — Preoperational Schema Evolution and Controlled Taxonomy Application Readiness

### Auditoria de migrations (gate crítico)
Cadeia real: 66 diretórios; Owner em **65** (última `20261215120000_add_income_provider_observations_and_sync_runs` c389b69c…), scratch em 66. Checksums dos arquivos conferem com `_prisma_migrations` — sem drift. **Migration 66** (`20261218220000_add_income_assisted_candidates`, ffab8f8a…): DDL aditivo puro (3 tabelas do workflow assistido + índices únicos), **zero DML/backfill/triggers** em 67 linhas — disponibilidade de schema ≠ autorização operacional (env do guard continua ausente). **Migration 67** (nova, `20261222120000_add_asset_taxonomy_classifications`): tabela versionada `asset_taxonomy_classifications` com índice único parcial de 1 ACTIVE por (ativo,dimensão), FKs e histórico por supersessão; zero backfill, zero toque em `assets.type`.

### Ensaio de evolução (isolado)
Dump integral do Owner restaurado em DB efêmero `atlas_r1a_rehearsal` (65) → `prisma migrate deploy` aplicou **66 e 67** → hashes financeiros (transactions/income/assets) **idênticos** antes/depois e iguais ao Owner; tabelas assistidas criadas **vazias** (0 candidatos/decisões/aplicações — nenhuma materialização automática); tabela taxonômica vazia. Aplicação sintética das 3 propostas via repositório transacional: 3×APPLIED, reaplicação 3×IDEMPOTENT, ACTIVE relidos em novo processo, `assets.type` preservado FII. DB efêmero dropado. Scratch `atlas_r2_scratch` migrado para 67. Falha entre migrations deixa schema anterior funcional (DDL por arquivo é transacional no PG); recovery = corrigir causa + reexecutar deploy, ou restore integral — runbook em `app-26h-r2-r1-schema-evolution-adr.json`.

### Manifesto nominal (hash vinculante)
SNAG11 (49c26b0b…) FII→FIAGRO · SNFZ11 (a8be601f…) FII→FIAGRO · SNID11 (a9c23339…) FII→FI_INFRA — dimensão ANALYTICAL_CLASSIFICATION, `effectiveFrom=null`, evidências B3/administrador/regulamento. **SHA-256 do manifesto: `e6d0535103960768e6fc25f05fa13b87acb92f5a1c209a1a678226d51bf2cf12`** (forma canônica assetId|dimensão|valor|vigência ordenada). SNEL11 sem escrita. Serviço `ApplyAssetTaxonomyUseCase` com guard positivo (env + banco + cluster + schema + hash do manifesto) **sem rota HTTP** nesta fase; testes de guard/idempotência/conflito/rollback verdes.

### Preservação e candidato
Owner intacto em schema 65 (193/291/206/11, mercado 52449/110, FESA4 600, hashes idênticos); nenhuma aplicação real. Candidato pré-operacional compatível com schema 65 validado na janela Tauri real (painéis intactos).

### Classificação (Gate R1-A)
`APP_26H_R2_R1_A_SCHEMA_EVOLUTION_PREOPERATIONALLY_VALIDATED` · `APP_26H_R2_R1_A_MIGRATION_66_ASSISTED_WORKFLOW_ISOLATION_VALIDATED` · `APP_26H_R2_R1_A_MIGRATION_67_TAXONOMY_PERSISTENCE_VALIDATED` · `APP_26H_R2_R1_A_CONTROLLED_APPLICATION_MANIFEST_READY` · `APP_26H_R2_R1_A_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED` · `APP_26H_R2_R1_A_READY_FOR_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION` · `APP_26H_R2_R1_B_REAL_APPLICATION_NOT_EXECUTED`. Matriz B01–B40 permanece NOT_EXECUTED por desenho.

---

## APP-26H-R2-R1-B — Controlled Authoritative Taxonomy Application Operational Conclusion

### Execução (autorizações individualizadas cumpridas e revogadas)
Pré-operação: identidade do Owner revalidada (atlas_local/cluster/PG 18.6/schema 65, sem 66/67 parcial), backup integral fresco com restore provado em efêmero (hashes idênticos), portas limpas. **Gate B1:** `prisma migrate deploy` 65→66→67 (transparência: a primeira invocação atingiu `atlas_dev` pelo DATABASE_URL do .env, sem tocar o Owner; repetida com URL explícita do Owner). Pós-migração: tabelas assistidas **vazias (0/0/0)**, tabela taxonômica vazia, hashes financeiros/fiscais inalterados, `assets.type` FII preservado — guard assistido segue bloqueado (schema disponível ≠ permissão). **Gate B2:** manifesto `e6d05351…` aplicado pelo serviço canônico em transação única: SNAG11→FIAGRO, SNFZ11→FIAGRO, SNID11→FI_INFRA (3×APPLIED; reaplicação 3×IDEMPOTENT; `effectiveFrom=null`; SNEL11 intocado). Revogação: tentativa sem env de autorização falha antes de escrever; contagens inalteradas.

### Reconciliação
Estados: 4 confirmadas/aplicadas (SNEL11 + 3 aplicadas) + 42 legadas = 46. Applied == Simulated em todos os períodos (2025 R$ 6.093,91; 2026/TMM R$ 15.944,35; histórico R$ 22.038,26) com FIAGRO 2026 R$ 2.300,42 e FI_INFRA R$ 372,00; patrimônio BRL invariante R$ 233.620,43 (FIAGRO R$ 21.747,07, FI_INFRA R$ 3.016,30, FII R$ 78.045,15); YoC 7,7044% invariante; FESA4 DY null/600/INCOMPLETE; fiscal invariante (type preservado); mercado e 35 pendências intactos; fixtures intactas. Desktop/XLSX (12 folhas) reconciliam applied×preview coincidentes; restart preserva ACTIVE.

### Classificação — Classe A
`APP_26H_R2_R1_B_SCHEMA_65_TO_67_CONTROLLED_EVOLUTION_COMPLETE` · `APP_26H_R2_R1_B_AUTHORITATIVE_TAXONOMY_APPLICATION_COMPLETE` · `APP_26H_R2_R1_B_SNAG11_FIAGRO_APPLIED` · `APP_26H_R2_R1_B_SNFZ11_FIAGRO_APPLIED` · `APP_26H_R2_R1_B_SNID11_FI_INFRA_APPLIED` · `APP_26H_R2_R1_B_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED` · `APP_26H_R2_R1_B_OPERATIONAL_AUTHORIZATIONS_REVOKED` · `APP_26H_R2_R1_B_READY_FOR_OWNER_INSPECTION`. `OWNER_HUMAN_ACCEPTANCE=PENDING`.
