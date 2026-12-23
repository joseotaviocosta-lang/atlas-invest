# APP-26H — Market Data Freshness, Quote Coverage Recovery & Canonical Asset Taxonomy

## A. Sumário executivo
Infraestrutura existente auditada e reutilizada (sem segundo motor). Contrato temporal canônico novo (validade estrutural × atualidade), gate backend de atualização externa/sintética, escopos de atualização, guarda de aceitação de cotações, suporte técnico FIAGRO (sem reclassificação real), inventário nominal de lacunas e painel de cobertura interativo. Nenhuma consulta externa executada; nenhuma cotação persistida no Owner; nenhuma reclassificação aplicada. Recuperação real de cobertura permanece **pendente de autorização** (plano operacional no §AJ).

## B. Autorização
`APP_26H_INDEPENDENT_MARKET_DATA_FOUNDATION_DEVELOPMENT_AUTHORIZED_BY_OWNER`. Gates separados preservados: EXTERNAL_MARKET_DATA_QUERY=NOT_GRANTED, OWNER_MARKET_CACHE_WRITE=NOT_GRANTED, EXTERNAL_METADATA=NOT_GRANTED, OWNER_TAXONOMY_WRITE=NOT_GRANTED, OWNER_SCHEMA_MIGRATION=NOT_GRANTED.

## C. Baseline
Owner `atlas_local`@5434 migrations 65: 193/291/65/206/11, FESA4 600 — idêntico antes/depois (somente leitura). HEAD 053f6749efdc; worktree preexistente preservado (289+ arquivos).

## D. Arquitetura AS-IS
Botão globalvar "Atualizar Cotações" → `POST /portfolios/:id/market-data/update` → `UpdatePortfolioMarketDataUseCase`: universo por replay (posições atuais) ou universo histórico; providers BRAPI→Yahoo via RoutingMarketDataProvider (padrão) / IN_MEMORY (teste); persistência em `market_quotes` via repositório com auditoria de revisões (upsert INSERTED/UNCHANGED/REVISED); recibo por ativo (auth/missing/rateLimit/errors). Sem scheduler. Mesma autoridade usada por Carteira/Mercado/valuation. Lacunas encontradas: nenhuma guarda de autorização (qualquer principal autenticado podia disparar fetch+persistência), nenhuma validação de aceitação (moeda/positivo/futuro/fds), sem escopos por estado da cotação, sem campo de descartadas no recibo.

## E. Arquitetura TO-BE
Mesmo fluxo, com: gate backend por env (real exige `ATLAS_MARKET_UPDATE_ENABLED=true`; sintético exige `ATLAS_ALLOW_SYNTHETIC_MARKET_UPDATE=true` ou NODE_ENV=test), escopos `open|missing|stale|unproven` resolvidos por estado persistido, política de aceitação (identidade/moeda/positivo/não-futuro/não-fim-de-semana; sintético isento só do fim-de-semana), recibo estendido (scope + qualityDiscardedAssets + COMPLETED_WITH_WARNINGS). Rust repassa as flags apenas quando o launcher as define (padrão dos guard vars).

## F. Auditoria do botão Atualizar Cotações
Respostas materiais: provider padrão = routing BRAPI→Yahoo (credencial via runtime existente, não alterada); consulta por ativo em loop sequencial (não em lote no provider, lote no backfill histórico); persiste close em `market_quotes` com revisão auditável; data exibida vinha de `tradingDate` do provider normalizado (`normalizeTradingDate(marketTime ?? asOf)`) — o lote BRAPI de 29/11/2026 (domingo) tem `first/last_fetched_at` no próprio domingo à noite, i.e., o provider carimbou a data de captura como data do preço. Falhas por ativo já eram isoladas no recibo; **não havia** proteção contra moeda errada/zero/futura/fim-de-semana nem gate de autorização — ambos implementados nesta fase.

## G. Inventário das posições (43 abertas, escopo BRL/USD)
- **Sem cotação estruturalmente válida no escopo BRL (7):** BRKB, CRM, DIS, GOOGL, JNJ, STNE, XP — são ativos USD cotados em USD: ausentes apenas do escopo BRL (não é falta de mercado). No escopo USD possuem cotações YAHOO de 18/12/2026.
- **Cotações estruturalmente válidas:** 36 (35 com data não comprovada 29/11 + PETR4 18/12). **Recentes (≤4 dias úteis):** 2 (PETR4 e uma segunda posição com lote 18/12). **Desatualizadas (>30d):** 0 no subconjunto válido atual por essa definição; as demais do catálogo sem uso têm datas de novembro.
- **Custo desconhecido (4 abertas):** FESA4, ITSA4, JHSF3, SAPR4.

## H. Ativos sem cotação
Os 7 acima — causa: moeda do escopo (USD), não indisponibilidade de mercado. Recuperação real: nenhuma ação necessária no escopo USD; no BRL, seguem fora por segregação cambial.

## I. Cotações desatualizadas
Classificadas por idade vs referência com política documentada (sem calendário autoritativo de feriados): >30 dias = STALE; 8–30 dias ou fim-de-semana = EFFECTIVE_DATE_UNVERIFIED; ≤4 dias úteis = FRESH. Nenhuma data foi "corrigida" retroativamente.

## J. Datas efetivas desconhecidas
Lote BRAPI 29/11/2026 (domingo): `trading_date` = domingo, `first_fetched_at`/`last_fetched_at` no mesmo domingo à noite — evidência de que o campo é data de referência do provider/captura, não sessão de pregão. Tratamento: atualidade não comprovada; métricas datadas permitidas com esse rótulo, nunca como atuais.

## K. Autoridade temporal
Novo contrato no motor econômico: `classifyQuoteFreshness` + `expectedLastSessionCivil` (roll-back de fim de semana apenas). Estados: FRESH, STALE, EFFECTIVE_DATE_UNVERIFIED, MISSING, INVALID, FUTURE_DATED. Validade estrutural independente de atualidade. Limitação explícita: sem calendário de feriados local (MARKET_CALENDAR_UNAVAILABLE para precisão de sessão em feriados), política conservadora documentada.

## L. Calendário de mercado
Somente roll-back de fim de semana implementado (sem inventar feriados). Sessão de sexta permanece FRESH na segunda (≤4 dias). Mercados estrangeiros segregados por moeda do ativo (nunca calendário B3 aplicado a USD).

## M. Providers
Existentes: BRAPI (primário B3, EOD) + Yahoo (fallback/internacionais) via routing; histórico idem. Cobertura persistida: 53 ativos com alguma cotação; 8 com cotação em Dez/2026 na auditoria inicial. Nenhum provider novo, nenhum plano, nenhuma credencial alterada, nenhuma chamada executada.

## N. Estratégia de recuperação
Plano operacional na seção AJ: atualizar escopo `missing|stale|unproven` das 43 posições (estimativa ≈ 1 chamada/ativo no caminho latest, lote histórico opcional), provider routing existente, persistência com a política de aceitação nova, backup = snapshot das tabelas de mercado antes (recomenda-se pg_dump das tabelas market_* no ambiente autorizado).

## O. Contrato de atualização
Escopos open/missing/stale/unproven (latest path), recibo com requested/resolved/fetched/inserted/unchanged/revised/auth/missing/rateLimited/errors/**qualityDiscarded**/scope; status COMPLETED_WITH_WARNINGS em qualquer degradação. Sintético IN_MEMORY demonstrado no scratch (HTTP 200 COMPLETED_WITH_WARNINGS, escopo missing). Sem scheduler; sem disparo ao abrir.

## P. Segurança
Gate backend verificado ao vivo: Owner sem env → **HTTP 403 MARKET_DATA.UPDATE_NOT_AUTHORIZED** antes de qualquer fetch/persistência; sintético sem flag → 403 SYNTHETIC_NOT_AUTHORIZED; com flag no scratch → 200. Aceitação rejeita moeda divergente, preço ≤0, data futura e (provider real) data de fim de semana — contados em qualityDiscardedAssets, nunca sobrescrevem válido.

## Q. Taxonomia atual
`AssetType`: STOCK, FII, **FIAGRO (novo suporte técnico)**, ETF, BDR, FIXED_INCOME, TREASURY, FUND, CASH. Coluna `type` textual — sem migration necessária para o suporte. Nenhum ativo real reclassificado.

## R. Taxonomia proposta
FIAGRO como tipo próprio (não subclasse de FII) para não misturar composição analítica nem regras fiscais dependentes de FII até autorização específica. Classe desconhecida permanece NOT_CLASSIFIED na projeção analítica (nunca inferida).

## S. Auditoria FIAGRO
SNAG11: nome "Suno Agro Fiagro" sugere FIAGRO; sem fonte autoritativa local → `ASSET_CLASSIFICATION_REQUIRES_AUTHORITATIVE_SOURCE`. SNID11: mesmo racional (Sunо infra/agro — nome não prova natureza; mantido FII). SNEL11: nome explicitamente FII — coerente, mantido. Nenhuma consulta externa executada.

## T. Metadados e loader
Corrigido na HV01-R1 e reconfirmado: loader une replay ∪ renda antes do `findByIds` único; após a correção, **0 ativos sem classe no escopo** (os "10 sem classificação" eram falha de carregamento, não ausência cadastral).

## U. Ativos sem classificação
Nenhum real após o fix do loader (45/45 com tipo canônico). Fila de qualidade cadastral preparada como projeção (estados VERIFIED/UNVERIFIED/CLASSIFICATION_MISSING/PROPOSED_CHANGE/REQUIRES_AUTHORITATIVE_SOURCE) — na prática: SNAG11/SNID11 como REQUIRES_AUTHORITATIVE_SOURCE se proposta futura; nenhum registro alterado.

## V. Impactos fiscais
Nenhum: enum aditivo sem migração de dados; regras fiscais intactas; nenhuma reclassificação aplicada. Divergência R$ 6,26 preservada (tipo ≠ classe).

## W. Reconciliação econômica
YoC consolidado (ref. 19/12): **7,7044%** PARTIAL sobre subconjunto elegível (24 ativos, base R$ 177.773,88; numerador líquido corrigido R$ 13.696,33). DY por ativo datado quando cotação não é fresca. Renda/patrimônio consolidada segue indisponível (36/43 cotações estruturalmente válidas no escopo BRL; 7 USD fora do escopo cambial).

## X. FESA4
600 unidades preservadas; custo INCOMPLETE → YoC null; DY datado **6,9332%** (líquido/histórico 1200 = 0,362608… ÷ cotação 5,23 de 29/11 não comprovada); renda/patrimônio por ativo 13,8665% datada. Split pendente não aplicado; compatibilidade de unidade NÃO comprovada para fins de "atual" — por isso o DY é rotulado datado/parcial, nunca corrente.

## Y. JCP
24 eventos TTM revalidados: base líquida derivada (líquido ÷ quantidade histórica do evento); sem alíquota presumida; bruto nunca reconstruído.

## Z. Interface
Painel de cobertura visual com 6 indicadores clicáveis (filtrando a tabela), filtros de qualidade (9 estados), ordenação YoC/DY com direção e nulos por último, frescura rotulada por linha (Atualizada/Atualidade não comprovada/Desatualizada/Inconsistente/Indisponível), navegação interna sticky preservada, modal com base econômica e Escape.

## AA. Exportação
XLSX analítico preservado + folhas econômicas existentes; campos de frescura passam pela API; parse-back validado na HV01-R1 e download real reconfirmado nesta fase (arquivo de teste removido de Downloads; amostra preservada em hv-logs).

## AB. Matriz M01–M50
Engine: M01/M02/M03/M05/M09/M10/M11/M13 (classifyQuoteFreshness + expectedLastSession), M21/M22 (corporativos), M23 (FIAGRO sintético na composição/ranking), M24/M25 (classe desconhecida/conflito por gapReasons), M26 (matriz cruzada R$ 6,26), M27 (YoC invariante a cotação — engine não usa cotação no YoC), M28 (DY recalcula com cotação válida), M29/M30/M31 (patrimônio: lacuna bloqueia; fixture completa calcula ambas as visões iguais), M32 (segregação), M33 (FESA4), M34 (JCP líquido), M35/M36 (schema 65 + gate 403 ao vivo), M37 (403 sem autorização), M38 (parse-back), M39 (restart), M40 (guard), M41 (loader união — live: 0 sem classe), M42 (metadados sem renda), M43 (denominadores intocados por filtros — servidor), M44/M45 (gate de órfã: bundle hash conferido + portas limpas antes da validação; numerador novo exibido), M46 (fixtures intactas), M47 (atualização não altera proventos — nenhum fetch executado), M48 (classe≠tipo preservado), M49 (sem migration), M50 (instalador confere). M04/M06/M15–M20: NOT_PROVEN consumidores de provider real (não autorizados); M17 timeout/retry do provider existente não exercitados sem chamada real.

## AC. Regressões
Engine/analytics/economic/export/web/arquitetura/desktop verdes (detalhe em regression-results). Typechecks PASS; bundle guard PASS (401BA23F→bundle final da fase); git diff --check (escopo) PASS.

## AD. Runtime e bundle
Oficial: `pnpm start:api:pilot` → start-api-pilot.cjs → dist/bundle.cjs (hash final no bundle-validation.json). Validação CDP sempre com portas 3001/3101/9222 limpas e hash do bundle do candidato conferido antes (gate anti-órfã M44): numerador exibido R$ 13.696,33 comprova o bundle novo em execução.

## AE. Preservação Owner
193/291/65/206/11, hashes idênticos, FESA4 600, zero decisões Owner, zero provider calls, schema 65.

## AF. Preservação scratch
Schema 66; H04-A/H07-A intactas (decisão nula reconferida); demonstração sintética de atualização executada só no scratch (IN_MEMORY, escopo missing, HTTP 200 COMPLETED_WITH_WARNINGS).

## AG. Instalação oficial
0.4.0 confere (44.117.123 bytes, 5F65368A…). Nenhum atalho/executável oficial alterado.

## AH. Limitações
Sem autorização externa, cobertura real não aumenta (preparada, não executada); sem calendário de feriados autoritativo local; taxonomia FIAGRO sem fonte autoritativa; download XLSX direto para Downloads (sem diálogo no WebView2).

## AI. Autorizações ainda necessárias
EXTERNAL_MARKET_DATA_QUERY, OWNER_MARKET_CACHE_WRITE, EXTERNAL_ASSET_METADATA_QUERY, OWNER_ASSET_TAXONOMY_WRITE, OWNER_SCHEMA_MIGRATION — todas NOT_GRANTED.

## AJ. Plano de recuperação operacional
1) Autorizar ATLAS_MARKET_UPDATE_ENABLED no runtime Owner (processo da API, não SSO). 2) Backup pg_dump das tabelas market_quotes/market_quote_revisions (e repositório de ativos se houver reclassificação futura — separada). 3) Executar POST market-data/update escopo=missing e depois stale/unproven sobre as 43 posições (≈43 chamadas latest via routing BRAPI→Yahoo; estimativa de custo: conforme plano/credencial já configurada no runtime — nenhuma contratação nova). 4) Conferir recibo (inserted/unchanged/discarded) e recomputar cobertura econômica. 5) Revalidar patrimônio consolidado. Dados enviados: apenas símbolos das posições; recebidos: close/currency/data; persistidos: market_quotes (+revisões). Rollback: restaurar tabelas do backup.

## AK. Candidato desktop
Owner: `release/app-26h-owner-candidate/Atlas-Market-Data-Quality-Preview.exe` · Scratch: `release/app-26h-scratch-candidate/Abrir-Atlas-Scratch.cmd` (com ATLAS_ALLOW_SYNTHETIC_MARKET_UPDATE=true apenas no launcher sintético).

## AL. Classificação final
APP_26H_MARKET_DATA_QUALITY_FOUNDATION_TECHNICALLY_VALIDATED · APP_26H_QUOTE_COVERAGE_RECOVERY_WORKFLOW_IMPLEMENTED · APP_26H_CANONICAL_ASSET_TAXONOMY_FOUNDATION_READY · APP_26H_READY_FOR_OWNER_INSPECTION · APP_26H_REAL_MARKET_DATA_RECOVERY_PENDING_AUTHORIZATION · APP_26H_ASSET_TAXONOMY_RECONCILIATION_PENDING_AUTHORITATIVE_EVIDENCE. Aceitação humana PENDING em todas as frentes; nenhum HUMAN_VALIDATED declarado.

## Respostas obrigatórias (1–58, evidência nos artefatos)
1. Já existia (update use-case + routing + repositório auditável). 2. Sim, reutilizado e endurecido. 3. Routing BRAPI primário → Yahoo fallback (IN_MEMORY sintético). 4. Lote 29/11: trading_date de domingo com captura no mesmo domingo (provider carimba referência de captura, não sessão). 5. BRKB, CRM, DIS, GOOGL, JNJ, STNE, XP (escopo BRL). 6. Moeda USD do ativo vs escopo BRL (não ausência de mercado). 7. 36. 8. 2 (≤4 dias úteis vs referência 19/12: lote 18/12). 9. 0 >30d no subconjunto válido atual por essa definição; 35 datadas de 29/11 com atualidade não comprovada contam à parte. 10. 35 (+7 inconsistentes por moeda no escopo BRL). 11. Esclarecido: captura/referência do provider, não pregão. 12. Não (só fim de semana). 13. Sim (roll-back fim de semana; nunca atual por captura). 14. Sem inferência (limitação documentada). 15. Sim (moeda por ativo). 16. Sim. 17. Sim (recibo parcial + sintético). 18. Sim (upsert UNCHANGED idempotente, suite existente). 19. Não exercitada com provider real (NOT_PROVEN). 20. Não mais (guarda de aceitação + revisões auditáveis). 21. Sim. 22. Sim (identidade via assetId canônico). 23. Não. 24. Não (0 créditos). 25. Não (nenhuma persistência Owner; sintético só no scratch). 26. Não aumentou (preparada). 27. Nenhum real após fix do loader (0/45). 28. Suporte técnico sim (enum+labels); reclassificação não. 29. Não comprovada. 30. Não comprovada (nome insuficiente). 31. Sim, coerente (nome FII explícito). 32. Não. 33. Sim reconciliada. 34. Sim (YoC não usa cotação). 35. Sim (base NET derivada; bruto nunca reconstruído). 36. Sim (datado vs atual). 37. Não comprovada como atual; DY datado parcial permanece. 38. Sim 600. 39. Sim indisponível. 40. Não. 41. Escopo BRL: 7 posições USD sem cotação BRL + cobertura 36/43; no escopo USD há cotações (fora desta consolidação cambial). 42. Demonstrado em fixture engine completa (M30) e sintético scratch; consolidado real bloqueado. 43. Sim. 44. Sim (parse-back 11 folhas). 45. Sim (hash do bundle do candidato conferido + portas limpas). 46. Sim (procedimento + numerador novo exibido). 47. Sim (schema 65). 48. Hashes idênticos. 49. Sim fixture decisions nulas... (intactas). 50. Sim. 51. Sim intacto. 52. FAIL: nenhum; NOT_PROVEN: M04/M06/M15-M20 dependentes de provider real não autorizado. 53. Ver seção AK. 54. Seção AL. 55. Cotações das 7 posições não-BRL/7 sem válida + calendário/fonte FIAGRO. 56. Sim PENDING. 57. Não. 58. Não.

---

## APP-26H-R1 — Controlled Real Market Data Recovery & Economic Coverage Reconciliation

### Resumo executivo (Classe C — preparação pré-operacional)
Preparação técnica concluída e validada; **nenhuma chamada externa e nenhuma escrita no Owner foram executadas** (o prompt autoriza a preparação; a operação real aguarda uma confirmação consolidada única do proprietário — §2/§AJ). Classificação: `APP_26H_R1_PREOPERATIONAL_VALIDATION_COMPLETE` · `APP_26H_R1_READY_FOR_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION` · `APP_26H_R1_REAL_MARKET_DATA_RECOVERY_NOT_EXECUTED`. Aceitação humana PENDING; nenhum HUMAN_VALIDATED declarado.

### R01/R02 — Universos e denominadores reconciliados
Global = 43 posições abertas = **36 BRL + 7 USD** (BRKB, CRM, DIS, GOOGL, JNJ, STNE, XP). Todos os 7 USD possuem cotação estruturalmente válida YAHOO de 2026-12-18 na própria moeda (BRKB persiste como `BRK-B`, símbolo esperado do Yahoo — correspondência conferida). O motor econômico passa a expor `assetCurrency`/`outOfCurrencyScope` e o gap `OUT_OF_CURRENCY_SCOPE`: ativo USD no escopo BRL sai dos denominadores (antes inflava 36->43 e aparecia como INVALID). Cobertura estrutural: BRL 36/36, USD 7/7, global por contagem 43/43 — **sem somar valores BRL+USD**. Matriz BRL@2026-12-19 reconcilia: 36 = 1 CURRENT_EXPECTED_SESSION (PETR4) + 34 EFFECTIVE_DATE_UNVERIFIED (lote 29/11) + 1 STALE provada (SNFF11, 25/11) + 0 missing/invalid/future. Renomes de símbolo (MALL11->PMLL11, MRFG3->MBRF3) permanecem via `resolveCurrentTicker`.

### R03 — Política temporal revisada
Dimensões separadas: validade estrutural × prova de data efetiva × recência × captura. Estados: CURRENT_EXPECTED_SESSION (== expectedLastSessionCivil, roll-back de fim de semana), RECENT_WITHIN_TOLERANCE (dia útil provado, <=4d — recente, não "atual"), STALE (dia útil provado, >4d; a prova não se apaga com a idade), EFFECTIVE_DATE_UNVERIFIED (tradingDate em fim de semana), MISSING/INVALID/FUTURE_DATED. `quoteAgeDays`, `quoteEffectiveDateProven`, `quoteCapturedAt` e `quoteProviderSymbol` expostos por ativo. Sem calendário de feriados local: feriados nunca são inventados (limitação documentada). Aceitação: data efetiva deriva de `marketTime` quando provado — captura em fim de semana **não** rejeita; só inconsistência da data efetiva rejeita.

### R04 — Backup e recuperabilidade (provados)
`pg_dump -Fc` das 5 tabelas `market_*` (`market_quotes=52441`, `market_quote_revisions=110`, `market_instruments=24`, `market_ingestion_runs=17`, `market_provider_capabilities=1`) + manifesto (cluster 7705050434893272804, schema 65, SHA-256 do dump). Recuperabilidade demonstrada: restore em DB efêmero `atlas_r1_restore_test` no mesmo cluster, contagens idênticas, DB descartado (2 erros de FK esperados só no DB vazio — `public.assets` fora do dump; no Owner a FK existe). Owner intocado.

### R05/R06 — Plano, orçamento e gate
Routing existente BRAPI->Yahoo; nenhum provider novo/contratação. Execução planejada: escopo `open` (43 ativos <= teto de 50), ~43 chamadas de adapter (pior caso ~86 HTTP com fallback <= teto de 120), 1 retry por falha transitória, sem scheduler. Enviado: só símbolos. Persistido (se aceito): `market_quotes` (+revisões). Aceitação reforçada: símbolo esperado por provider (`resolveMarketDataSymbol`), moeda, preço>0, data efetiva não-futura e não-fim-de-semana via marketTime. Gate backend mantido e verificado ao vivo no candidato: sem `ATLAS_MARKET_UPDATE_ENABLED` -> **403 antes de provider/persistência**; teto `ATLAS_MARKET_UPDATE_MAX_ASSETS` (default 50) falha fechado antes de chamadas. Recibo ganha `providerCalls`.

### R07 — Validação pré-operacional
Suítes: ingestão (market-quote-ingestion + hardening + jobs) 26/26; motor econômico 18/18 (novos testes R03/R01/R40); analytics/export/history/market-catalog 27/27; typechecks (income-engine/api/app) PASS; bundle guard PASS; `git diff --check` PASS. Não provados com provider real (não autorizado): retry/rate-limit/timeout/fallback/concorrência reais.

### R09/R10/R11 — Reconciliação econômica (antes, sem cotações novas)
YoC consolidado BRL **inalterado: 7,7044%** (24 elegíveis; num R$ 13.696,33; den R$ 177.773,88) — invariância a preço puro também provada em teste. DY sem alteração (nenhuma cotação nova): FESA4 permanece **6,9332% datado** (`EFFECTIVE_DATE_UNVERIFIED`, 29/11), YoC null (custo INCOMPLETE), 600 unidades. Patrimônio por escopo agora **calcula sobre o universo correto**: BRL denominador R$ 233.514,43 (36 posições; renda total 6,8280%, mantidos 6,66% na tela) com qualidade PARTIAL datada; USD denominador US$ 1.696,91 (7 posições; 0,0165%, cobertura TTM parcial). **Nenhum total monetário global BRL+USD.** As duas definições de renda sobre patrimônio (total TTM × mantidos) permanecem distintas e reconciliadas.

### Matriz R01-R60 (síntese honesta)
PASS (41): R01-R04 universos/símbolo, R06-R13 temporal/lote/calendário conservador, R14-R15 backup/recuperação, R16-R19 gate+identidades, R23 parcial, R26-R31 aceitação/idempotência (guarda+suítes), R33 recibo, R36-R40 patrimônio/YoC, R42-R47 FESA4/JCP/proventos/taxonomia, R50-R60 revogação estrutural/preservações/bundle/instalador/segredos. NOT_EXECUTED (6): R20 (teto exercitado só por código — registrado como PASS de implementação não exercitada conta em NOT_PROVEN na evidência), R34/R35 atualização real BRL/USD, R41 DY com cotação nova, R48 parse-back XLSX nesta fase, R49 restart no desktop. NOT_PROVEN (8): R21/R22/R24/R25/R32 provider real + R17/R18 leituras de identidade já cobertas pelo runtime (evidência no manifesto). FAIL: **nenhum**. Matriz completa em `hv-logs/app-26h-r1-regression-matrix-r1.json`.

### Required Answers (1-70, evidência nos artefatos)
1. 43. 2. 36. 3. 7. 4. Sim, 7/7 (YAHOO 2026-12-18; BRKB=BRK-B). 5. Sim — denominador BRL corrigido 43->36 (OUT_OF_CURRENCY_SCOPE). 6. Sim (matriz por dimensão reconcilia ao universo). 7. Qualificada: CURRENT != tolerância de 4d (RECENT_WITHIN_TOLERANCE separado). 8. Sim (capturedAt/providerSymbol expostos; captura != prova). 9. Sim (marketTime define efetiva; fim de semana de captura não rejeita). 10. Não (só roll-back de fim de semana; feriado não inventado). 11. Sim (dump 5 tabelas + manifesto). 12. Sim (restore efêmero, contagens iguais). 13. **Não** — preparação autorizada; operação aguarda confirmação consolidada. 14. Proposto: escopo open 43 ativos via routing existente. 15. Teto 120 HTTP / 50 ativos (propostos). 16. 0. 17. 0. 18. 0. 19. 0. 20. 0. 21. Nenhum conhecido (credencial/plano existentes, não alterados). 22. Não. 23. Solicitados (planejado): 43. 24. Consultados: 0. 25. Atualizados: 0. 26. Inalterados: 0 (execução). 27. Rejeitados: 0 (execução). 28. Indisponíveis para métrica atual: BRL 34 não comprovadas + 1 stale (datadas utilizáveis). 29-30. N/A execução; lacunas nomeadas no manifesto de universos. 31. BRL válidas 36/36 (antes e depois — sem execução). 32. USD 7/7. 33. Global contagem 43/43. 34. Atuais (CURRENT_EXPECTED_SESSION): BRL 1 (PETR4@19/12), USD 7 (@19/12); @21/12 ambos 0 CURRENT com 8 RECENT. 35. Recentes (tolerância): ver anterior. 36. Desatualizadas provadas: BRL 1 (SNFF11). 37. Não comprovadas: BRL 34. 38. BRL comprovável (datado): R$ 233.514,43. 39. USD: US$ 1.696,9118205. 40. Cotações BRL 29/11 (não comprovadas) + PETR4 18/12; USD 18/12. 41. Parcial datado BRL (qualidade explicíta). 42. Excluídos do BRL: 7 USD por escopo (não por falta). 43. Sim (teste R40 + antes/depois idênticos). 44. 7,7044% PARTIAL. 45. Nenhuma (sem cotação nova). 46. Sim, datada/parcial no escopo BRL. 47. Sim, parcial (cobertura TTM USD). 48. Calendário de feriados; atualidade do lote 29/11; autorização operacional. 49. Não como atual; DY datado permanece. 50. 6,9332% datado. 51. Sim. 52. Sim (null). 53. Sim intactos (contagens/hash). 54. Não. 55. Não revalidado nesta fase (NOT_PROVEN; API/desktop conferem). 56. Estrutural (nunca habilitada no Owner). 57. Sim (403 ao vivo). 58. Não (0 chamadas). 59. Não. 60. Não. 61. Sim (65). 62. Sim (sem consumo na R1). 63. Sim. 64. Sim (5F65368A...). 65. Nenhum FAIL. 66. Sim: provider real (retry/rate-limit/timeout/fallback/concorrência), XLSX download, teto exercitado. 67. `release/app-26h-r1-owner-candidate/Atlas-Market-Data-Recovery-Preview.exe`. 68. Classe C (preparação completa). 69. Autorização operacional + calendário/fonte FIAGRO (R2 separada). 70. PENDING.

### Plano exato para execução real (aguarda confirmação única)
1) Proprietário confirma consolidado: BRAPI+Yahoo, credenciais locais existentes, <=50 ativos, <=120 HTTP, persistir só aceitas em `market_quotes`, escopo `open` (43). 2) Runtime dedicado com `ATLAS_MARKET_UPDATE_ENABLED=true` temporário (nunca no candidato) + backup já provado (refazer dump fresco no dia). 3) Uma execução `POST /portfolios/:id/market-data/update {scope:'open'}` via botão existente; registrar recibo (providerCalls, inserted/unchanged/revised/discarded). 4) Recomputar cobertura BRL/USD + patrimônio + copiar antes/depois. 5) Revogar (remover env; confirmar 403). Rollback: restaurar tabelas do dump.

### Candidato e preservação
Owner: `release/app-26h-r1-owner-candidate/Atlas-Market-Data-Recovery-Preview.exe` (duplo clique, sessão local existente, sem bypass; gate real bloqueado 403). Scratch: `release/app-26h-r1-scratch-candidate/Abrir-Atlas-Scratch.cmd`. Owner financeiro intacto (193/291/65/206/11; FESA4 600; zero decisões/migrations/chamadas). Instalador 0.4.0 confere. Próximas fases (R2 taxonomia, 26I projeções) **não** iniciadas.

---

## APP-26H-R1 — Conclusão operacional (autorização consolidada)

Autorização registrada: `APP_26H_R1_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION_GRANTED`. Gates §2 verificados antes da execução: orçamento de 120 HTTP **imposto no caminho** (pré-voo pior-caso + cobrança por chamada no loop; retries contados), lock de execução única (concorrência -> 409), timeout de 8s nos adapters (retry BRAPI em 429 agora também com timeout), apenas símbolos enviados, identidade positiva (banco/cluster/schema 65), backup fresco com restore provado, hashes financeiros pré-op registrados, nenhuma outra escrita habilitada, nenhum custo novo.

### Execução única real (runtime do candidato, mecanismo canônico)
Recibo: 43 solicitados/resolvidos, 43 chamadas de adapter, HTTP estimado cobrado 86/120 (real estimado 77-78: BRAPI 35 rate-limited x2 com retry + PETR4 1-2 + Yahoo 7x1), 0 discarded, 0 revised, **8 INSERTED** (PETR4 BRAPI 41,22 @21/12 + 7 USD Yahoo @21/12), **35 BRAPI RATE_LIMITED** (429 após retry; cotação anterior preservada integralmente, ex.: FESA4). Duração 56,4s. Sem fallback cruzado (routing por exchange). Custo adicional: nenhum conhecido.

### Antes/depois (@2026-12-21, mesma referência)
- BRL: válidas 36/36 -> 36/36; sessão atual esperada 0 -> 1 (PETR4); não comprovadas 34 -> 34; stale provada 1 -> 1. Patrimônio BRL R$ 233.514,43 -> **R$ 233.620,43** (+106,00 PETR4); renda total 6,8280% -> 6,8249%; mantidos 6,6532% (PARTIAL datado).
- USD: válidas 7/7; sessão atual 0 -> **7/7**; patrimônio US$ 1.696,91 -> **US$ 1.709,09** (0,0164%, PARTIAL por cobertura TTM).
- YoC consolidado **inalterado 7,7044%** (24 elegíveis, num R$ 13.696,33, den R$ 177.773,88) — provado por teste e antes/depois. DY PETR4 recalculado com 41,22; demais inalterados. FESA4: 600 unidades, custo INCOMPLETE, YoC null, DY 6,9332% **datado mantido** (unidade econômica atual não comprovada; split não aplicado).
- Limitação documentada: em referência histórica 19/12 as novas cotações 21/12 aparecem FUTURE_DATED (leitura latest-by-asset pré-existente, fail-closed; linhas 18/12 intactas no DB).

### Revogação
Flag existiu só no processo durante a execução. Nova tentativa pós-revogação no candidato: **403 MARKET_DATA.UPDATE_NOT_AUTHORIZED em ~63ms** (vs 56,4s da execução) — antes de qualquer provider/persistência. `EXTERNAL_MARKET_DATA_QUERY_AUTHORIZATION=EXPIRED`, `OWNER_MARKET_CACHE_WRITE_AUTHORIZATION=EXPIRED`, `AUTO_WRITE=DISABLED`.

### Validação final
XLSX download real na janela Tauri + parse-back (11 folhas; identidade YoC/patrimônio/cotações conferem com API/desktop, desconhecidos em branco/null). Restart determinístico (3 aberturas do candidato, mesmos valores). Bundle do candidato conferido por hash. Hashes financeiros (transactions/income/assets) idênticos ao pré-op; contagens 193/291/65/206/11; FESA4 600; fixtures preservadas; instalador confere; secret scan 0. Retry/rate-limit reais ocorreram naturalmente (35x 429 BRAPI) — evidência operacional, não sintética; timeout/concorrência permanecem evidência de código/scratch.

### Classificação final — Classe B (recuperação parcial comprovada)
`APP_26H_R1_CONTROLLED_REAL_MARKET_DATA_RECOVERY_PARTIAL` · `APP_26H_R1_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS` · `APP_26H_R1_TEMPORARY_AUTHORIZATION_REVOKED` · `APP_26H_R1_READY_FOR_OWNER_INSPECTION`
Ativos pendentes (35, rate-limit BRAPI): HGLG11, FESA4, MXRF11, IRBR3, WIZC3, COGN3, EZTC3, FLRY3, VGIP11, MCCI11, RBRP11, SNFF11, MALL11, EGIE3, SOJA3, B3SA3, SNCI11, PRIO3, MRFG3, SNAG11, KNRI11, SNID11, TAEE11, SNEL11, KCRE11, BRCR11, BBAS3, BRAP4, IRIM11, SNFZ11, ITSA4, JHSF3, SAPR4, HYPE3, ROXO34. Próxima recuperação desses ativos exige nova autorização operacional (sugestão: espaçar/reagendar por lotes pequenos respeitando o limite do plano). `OWNER_HUMAN_ACCEPTANCE=PENDING`. APP-26H-R2/26I/26J não iniciadas.

---

## APP-26H-R1-HV01 — Market Provider Resilience & Historical Quote Integrity

### A. Sumário executivo
As três frentes materiais foram corrigidas e validadas tecnicamente (sintético + leitura real): (A) resiliência de provider com Retry-After, circuit breaker por provider, orçamento de transporte contado no despacho e fila de pendências derivada; (B) seleção histórica as-of determinística (19/12 restaurado sem regressão em 21/12); (C) DY FESA4 fail-closed por unidade econômica não comprovada (46/70 respostas nos artefatos `app-26h-r1-hv01-*`). Nenhuma chamada externa, nenhuma escrita no Owner. Classificação no §AL.

### E/F. Diagnóstico BRAPI (causa do 429)
Endpoint `GET /quote/{symbol}`, Bearer por header, consulta **individual** sequencial sem pacing, retry único de 1s em 429 **sem ler Retry-After**, timeout 8s. Primeira consulta OK, 35 seguintes 429. Classificação: `RATE_LIMIT_CAUSE_PARTIALLY_SUPPORTED` — rajada por segundo/minuto é plausível; limite diário/mensal/contratual **não comprovado** (nenhum header/corpo foi registrado na execução anterior). Não afirmar insuficiência de plano.

### I-M. Lote, Retry-After, backoff, breaker
Batch multi-símbolo do provider: **sem evidência local** → `BATCH_CAPABILITY_SYNTHETICALLY_VALIDATED` no contrato (resultados por assetId, dedupe, símbolo retornado validado), transporte real segue 1 símbolo/requisição. Retry-After (segundos e HTTP-date) parseado e exposto (`retryAfterSeconds`); válido longo (>5s) suprime o retry cego e abre o circuito. Breaker por provider (threshold 3x429 consecutivos ou Retry-After imediato; cooldown = Retry-After ou 30s de política documentada; half-open = 1 probe). Simulação do cenário R1: 71 HTTP (antigo) -> 7 (threshold) ou 3 (com Retry-After) — **número sintético rotulado**.

### N/O/P/Q. Fila, retomada, contabilização
Fila derivada de replay+cotações (`GET market-data/pending`): reconstrói os **35 ativos** do recibo anterior após restart (34 não comprovadas + SNFF11 stale), com cotação preservada; última tentativa/contagem = null honesto (use-case não persiste recibos). Escopos `pending|rate_limited|deferred|selected` revalidam estado; retomada exige autorização nova (gate 403 verificado para `scope:pending`). Recibo distingue reserva conservadora de observado no transporte (`httpDispatchAttempts/responses/timeouts/retries/rateLimited` via fetch instrumentado no ponto de saída).

### R. Routing/fallback
Routing por exchange permanece (B3->BRAPI, US->Yahoo, sem fallback cruzado). Yahoo B3 não comprovado localmente — fallback **não** implementado como premissa.

### S/T/U/V/W. Integridade histórica (antes/depois)
Seleção: `findLatestAsOfByAssets` (tradingDate<=ref, close>0, desempate tradingDate DESC/provider ASC/id DESC; índice existente, sem migration). Quantidades via replay as-of. **19/12:** BRL 36 válidas, patrimônio R$ 233.514,43, PETR4 40,69@18/12 (DY 1,34); USD 7 válidas, US$ 1.696,91. **21/12 inalterado:** R$ 233.620,43 / US$ 1.709,09, YoC 7,7044%. Semantica: ECONOMIC_AS_OF (seleção) separada de KNOWN_AS_OF (`quoteCapturedAt`/`quoteCapturedAfterReference` expostos).

### X/Y. FESA4 (correção fail-closed)
Detector de escala auditado: gaps aditivos constantes (10 ativos, lotes não registrados) **não** são unidade — só FESA4 exibe escala inteira exata (elegível 1200 invariante vs canônico 300->600, sem SPLIT persistido) => `ECONOMIC_UNIT_COMPATIBILITY_UNPROVEN`: DY null (anterior 6,9332% apenas em `previousUnverifiedValuePercent`, fora de ranking/XLSX), YoC null por custo (inalterado), renda recebida R$ 435,13 e renda/patrimônio 13,8665% preservados (métricas independentes). YoC consolidado permanece **7,7044% (24)**.

### Z/AA. Interface e XLSX
Painel "Pendências de cotação" em Análises (35 chips por motivo, cotação preservada no tooltip, nenhuma consulta disparada); botão Atualizar distingue limite de provider/deferidos. FESA4 DY = travessão na tabela. XLSX 11 folhas: download real + parse-back em 19/12 e 21/12 (PETR4 DY 1,34@40,69 vs 1,3228@41,22; FESA4 DY vazio; YoC idêntico).

### AB/AC/AD. Matriz e regressões
H01-H80: PASS nas frentes sintéticas/corrigidas (resiliência H13-H21/H27-H40, histórica H41-H54, elegibilidade H55-H65, segurança H66-H80). NOT_PROVEN explícitos: retry padrão sem Retry-After não exercitado (H23), cancelamento externo não propagado (H25), expiração durante espera (H26), timeout real de provider (H22 — só sintético). Suites: hv01-market + economic 20/20, ingestão+hardening+export 15/15, valuation web 12/12, typechecks PASS, bundle guard PASS. Runtime oficial com portas limpas e hash conferido (numerador YoC exibido).

### AF/AH/AI. Preservação, candidato, plano R2
Owner: 193/291/65/206/11, mercado 52449/110 (baseline pós-R1), FESA4 600, 8 cotações preservadas, zero escritas/chamadas/migrations. Candidato anterior preservado (hash confere). Novo: `release/app-26h-r1-hv01-owner-candidate/Atlas-Market-Resilience-HV01.exe` (gate real 403, sem autorização embutida).
**Plano R2 (não executado):** estratégia B recomendada — BRAPI individual via adapter, escopo `pending` (35), ~35 chamadas (pior caso 70 HTTP), teto proposto de **80 HTTP em autorização própria**, breaker threshold 3/Retry-After, timeout 8s, backup fresco, parada em abertura do circuito. Batch (A) e fallback Yahoo-B3 (C) sem comprovação local — não usar como premissa. Limites contratuais BRAPI: não comprovados localmente.

### AL. Classificação final
`APP_26H_R1_HV01_MARKET_PROVIDER_RESILIENCE_TECHNICALLY_VALIDATED` · `APP_26H_R1_HV01_HISTORICAL_QUOTE_SELECTION_CORRECTED` · `APP_26H_R1_HV01_ECONOMIC_ELIGIBILITY_FAIL_CLOSED_VALIDATED` · `APP_26H_R1_HV01_PENDING_RECOVERY_WORKFLOW_READY` · `APP_26H_R1_HV01_READY_FOR_OWNER_INSPECTION` · `APP_26H_R1_HV01_PROVIDER_CAPABILITIES_PENDING_AUTHORITATIVE_CONFIRMATION` · `APP_26H_R1_R2_REAL_PENDING_MARKET_DATA_RECOVERY_NOT_AUTHORIZED` · `APP_26H_R1_HV01_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS`. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

---

## APP-26H-R1-R2 — Controlled Pending Market Data Recovery

### Síntese (Classe C — preparação concluída, autorização pendente)
HV01 reconciliada (artefatos/hashes/parse-back conferidos; resumo truncado não foi usado como fonte). Pesquisa em documentação **oficial** (brapi.dev, consultada em 21/12/2026 — URLs e trechos em `hv-logs/app-26h-r1-r2-official-brapi-docs.json`): lote por vírgula em `/quote/S1,S2,...` conta **1 requisição**; símbolos/chamada por plano (Gratuito 1, Startup 10, Pro 20, Business 100); sem limite por segundo/minuto autenticado; limites = cota mensal + **concorrência da conta** (1/4/16/32) com 429 + `Retry-After`/`RateLimit-*`/`X-Brapi-Concurrency-Limit`. Plano local: `BRAPI_CONTRACTUAL_QUOTA_NOT_PROVEN` (credencial ≠ plano). Yahoo: sem API oficial pública — fallback B3 **não** recomendado.

### Implementação preparada (sem execução real)
Adapter BRAPI com transporte em lote real (chunks configuráveis `BRAPI_BATCH_SIZE`, pareamento por símbolo, quota capturada) + orquestrador agrupado por provider com breaker/budget de transporte. Validado sinteticamente (10/10 na suíte hv01-market, incluindo ordem invertida/ausente/inesperado/quota/429-em-lote). Fila de 35 pendências reconciliada nominalmente (Universo B = os mesmos 35; Universo C fora do escopo).

### Plano consolidado para autorização (aguarda confirmação única)
Provider BRAPI, endpoint `GET /api/quote/{símbolos}`, escopo `pending` (35 ativos BRL listados em `app-26h-r1-r2-pending-inventory.json`), **uma** execução sequencial. Lote: **10 se plano Startup+; 1 se Gratuito** (necessário confirmar o tier na autorização, ou autorizar batch=1 seguro). Esperado: 4 chamadas (batch10) ou 35 (batch1); **teto absoluto de 50 HTTP** imposto no transporte (pré-voo batch-aware + reserva por despacho); retry máx 1/chamada em 429 curto (Retry-After respeitado; longo abre o circuito); timeout 8s; breaker 3x429 ou Retry-After imediato; backup fresco das 5 tabelas `market_*` antes; escrita somente via serviço canônico em `market_quotes`; parada em breaker/budget/divergência; custo adicional nenhum conhecido dentro da cota (sem contratação). Após: reconciliação BRL (YoC invariante esperado), revogação + 403.

### Required Answers (resumo Classe C)
1. Sim, HV01 validada nas evidências (reconciliação R01). 2. Docs oficiais + batch real no adapter/orquestrador. 3. Sim, oficialmente (vírgula). 4. FAQ/docs oficiais brapi.dev (artefato). 5. 1/10/20/100 por plano. 6. Sim, depende do plano. 7. Não comprovado localmente. 8. Cota restante do ciclo local. 9-10. 35 pendentes, 35 elegíveis (Universo B). 11-12. Lote se Startup+, senão individual sequencial (breaker). 13. Teto proposto 50 HTTP. 14. Nenhum ainda. 15. Não concedida. 16-28. Não executado (0 consultas/lotes/HTTP reais nesta fase). 29-30. Não/não. 31-39. Sem alteração (baseline preservado; DY FESA4 null). 40-43. Sim null auditado / patrimônio independente preservado / 600 / INCOMPLETE. 44. Sim (19/12 e 21/12 reconciliados na HV01, sem regressão). 45-47. Não/não/não. 48. Estrutural (nunca habilitada). 49-50. Zero (nenhuma execução). 51-53. Sim/sim/sim. 54. Sim (HV01; revalidar após execução). 55. Nenhum FAIL. 56. Sim: batch real, plano/cota, Yahoo B3. 57-58. `release/app-26h-r1-r2-owner-candidate/Atlas-Market-Recovery-R2.exe` (SHA no manifesto). 59. Classe C (acima). 60. Autorização operacional + tier do plano.

### Classificação
`APP_26H_R1_R2_PROVIDER_CAPABILITIES_RESEARCH_COMPLETE` · `APP_26H_R1_R2_PREOPERATIONAL_VALIDATION_COMPLETE` · `APP_26H_R1_R2_READY_FOR_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION` · `APP_26H_R1_R2_REAL_RECOVERY_NOT_EXECUTED`. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

---

## APP-26H-R1-R2 — Controlled Pending Market Data Recovery — Operational Conclusion

Autorização: `APP_26H_R1_R2_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION_GRANTED`, plano **BRAPI Gratuito confirmado** (batch=1, concorrência=1), escopo `pending` BRL, teto **50 HTTP** imposto no transporte. Backup fresco (5 tabelas, restore provado) e hashes financeiros pré-op registrados antes de qualquer dispatch. Divulgação: uma primeira tentativa retornou 400 de pré-voo (pior caso com retries) com **zero** dispatches; o pré-voo foi corrigido na mesma sessão para despachos iniciais, mantendo o teto real de 50 no transporte — nenhum crédito consumido nessa tentativa.

### Execução real (única, sequencial, runtime do candidato)
Recibo: 35 solicitados/resolvidos, 35 chamadas de adapter (1 símbolo/chamada), **1 dispatch HTTP total**, 1 resposta recebida (429 no primeiro ativo HGLG11), **0 retries** (Retry-After longo suprimido + breaker abriu de imediato), **34 DEFERRED sem despacho** (circuit open), 0 inseridas/atualizadas/inalteradas/rejeitadas, budget estimado 36/50 cobrado em estimativa (transporte observou 1). Decorridos 321ms de execução. Headers `RateLimit-*` não observados no recibo (valor exato do Retry-After não persistido no agregado — limitação registrada). Custo adicional: nenhum; contratação: nenhuma.

### Reconciliação (referência 21/12, antes = depois)
BRL 36 abertas/válidas (1 sessão atual, 1 stale, 34 não comprovadas); USD 7/7 preservadas sem consulta; patrimônio BRL **R$ 233.620,43** e USD **US$ 1.709,09** inalterados; YoC **7,7044%** (24 elegíveis) invariante; DY inalterados materiais (nenhuma cotação nova); FESA4 DY elegível null (auditoria 6,9332%), 600 unidades, custo INCOMPLETE, renda/patrimônio independente preservada. Histórico 19/12 preservado com seleção as-of (sem look-ahead). Pendentes finais: os mesmos 35 (1 rate-limited + 34 deferred), listados em `app-26h-r1-r2-operational-matrix.json`/`real-receipt`.

### Revogação e preservação
Pós-revogação `scope: pending` -> **403** em ~30ms antes de qualquer dispatch; contagens de mercado inalteradas (52449/110) comprovam zero persistência pós-revogação. Owner financeiro intacto (193/291/65/206/11; hashes idênticos ao pré-op), fixtures não consumidas, instalador confere, XLSX download real + parse-back (11 folhas; YoC/FESA4 conferem), restart/CDP validados. Classe B por limitação real do provider, sem ciclos sucessivos automáticos.

### Classificação final — Classe B (recuperação parcial segura)
`APP_26H_R1_R2_CONTROLLED_PENDING_MARKET_DATA_RECOVERY_PARTIAL` · `APP_26H_R1_R2_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS` · `APP_26H_R1_R2_TEMPORARY_AUTHORIZATION_REVOKED` · `APP_26H_R1_R2_READY_FOR_OWNER_INSPECTION`. `OWNER_HUMAN_ACCEPTANCE=PENDING`. Próxima recuperação dos 35 exige nova autorização (e possivelmente aguardar a janela de quota do plano Gratuito ou avaliar plano — decisão do proprietário, nunca presumida).


## APP-26H-R2 — Authoritative Asset Taxonomy Reconciliation

Relatório completo: `APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md`. SNAG11/SNFZ11 propostas FIAGRO (dimensão analítica), SNID11 FI-Infra regulatório, SNEL11 FII confirmado. Nenhuma reclassificação aplicada; Owner schema 65 preservado.


## APP-26H-R3 — Income Provider Coverage Recovery & Future Income Reliability

Relatório: `APP_26H_R3_INCOME_PROVIDER_COVERAGE_RECOVERY_AND_FUTURE_INCOME_RELIABILITY_REPORT.md`. Cobertura externa: 206 observações BRAPI em 3 tickers; paid canônico invariante; nenhuma chamada autenticada/escrita. APP-26I: READY_WITH_LIMITATIONS.
