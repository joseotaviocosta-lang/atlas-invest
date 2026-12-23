# APP-26G — Income Economic Foundations, Yield on Cost & Dividend Yield

## A. Contexto e autorização
Autorização independente somente-leitura registrada (`APP_26G_INDEPENDENT_READ_ONLY_ECONOMIC_ANALYTICS_DEVELOPMENT_AUTHORIZED_BY_OWNER`). Homologações de 26D-R2/26E/26F seguem **PENDING** — nada foi declarado concluído por inferência; H04-A/H07-A preservadas e não consumidas.

## B. Baseline
Owner `atlas_local`@5434 cluster `7705050434893272804`: 193 transactions, 291 income revisions, 65 migrations, 206 observations, 11 sync runs, FESA4 600 — somente leitura, idêntico início/fim (artefatos baseline-before/after). Instalador estável confere.

## C. Autoridades econômicas existentes
Ledger append-only (autoridade de posições/movimentos) · PortfolioReplayEngine (quantidades, custo médio/total, `costBasisStatus`, eventos corporativos auditados — SPLIT qty×factor, REVERSE_SPLIT qty÷factor, BONUS) · projeção canônica de revisões de proventos (amountPerUnit/eligibleQuantity por evento) · cotações persistidas `market_quotes` via `IMarketQuoteRepository.findLatestByAssets` (leitura; nenhum fetch externo) · valuation-engine existente (não integrado à projeção por exigir fetch sob demanda). Matriz completa: `economic-authorities-audit.json`.

## D. Arquitetura selecionada
Motor puro novo `buildPortfolioEconomicSnapshot` (income-engine/economic.ts) consumindo eventos canônicos + insumos montados no use-case (replay do ledger já carregado + cotações persistidas). Endpoints somente-leitura `analytics/economic-*`. Frontend só formata/escala. Sem segundo ledger/motor de custo; sem migration.

## E. Contratos econômicos
`AssetEconomicInput` (quantidade atual, custo médio/total/estado, cotação persistida, eventos corporativos do ledger), `AssetEconomicRow`, `EconomicMetric` (valor/null, numerador, denominador, base, qualidade COMPLETE/PARTIAL/INSUFFICIENT/NOT_APPLICABLE, reasonCode) e `PortfolioEconomicSnapshot` (linhas + consolidados + cobertura com denominadores explícitos).

## F. Replay histórico
Reutilizado `replayPortfolio` sobre o ledger da carteira: quantidades atuais, custo médio/total remanescentes, estado da posição (OPEN se quantidade > 0 no estado agregado; fechada/indeterminada em caso contrário/erro — fail-closed UNKNOWN). Histórico de quantidade por evento **não** é reconstruído por engenharia reversa: a base por unidade usa `amountPerUnit` do próprio evento canônico.

## G. Custo econômico
KNOWN somente com `averageCost` positivo do replay na moeda do escopo; INCOMPLETE (FESA4) bloqueia YoC sem afetar DY/renda-patrimônio por ativo. Cobertura por valor = null quando qualquer posição aberta carece de custo total (nunca 100% sobre subconjunto).

## H. Yield on Cost
§8.2 implementado: proventos **por unidade TTM ajustados à base atual** ÷ custo médio atual/unidade — somente com posição aberta, custo conhecido positivo e base por unidade comprovada. Consolidado §8.3 ponderado por custo elegível (Σnum/Σden), nunca média de percentuais. Ao vivo (ref. 19/12/2026): **consolidado 7,7354% PARTIAL**, 24 ativos elegíveis, 21 excluídos, base elegível R$ 177.773,88, cobertura 82,1010% do custo conhecido. A razão §8.1 (total/custo atual) **não** é apresentada como YoC.

## I. Dividend Yield
Por unidade: Σ proventos/unidade TTM ajustados ÷ cotação persistida válida (frescor ≤7d completa; 8–30d parcial; >30d/zero/moeda errada bloqueia). Base rotulada GROSS somente se todos os eventos discriminam imposto; caso contrário SOURCE_INFORMED. Ao vivo: **28 ativos com DY** (todos PARTIAL — cobertura TTM parcial e/ou cotação com atualidade parcial). Eventos futuros/amortizações fora da renda; sem projeção ×12.

## J. Renda sobre patrimônio
Duas visões exigem denominador completo (todas as posições abertas com cotação válida): **indisponíveis** ao vivo — 36 de 43 posições com cotação válida (`QUOTE_COVERAGE_INCOMPLETE`), sem exclusão silenciosa. Por ativo, a métrica existe quando posição+cotação comprovadas.

## K. Cotações
Leitura de `market_quotes` (52.441 linhas; 53 ativos já cotados; apenas 8 com cotação em Dez/2026 à época da auditoria — o repositório devolve a última por ativo, ex.: BRAPI 29/11/2026 para a maioria das posições BRL). Nenhuma chamada externa executada; nenhuma cotação inventada.

## L. Eventos corporativos
Ajuste por unidade somente SPLIT/REVERSE_SPLIT com fator comprovado posterior ao evento e até a referência; BONUS posterior ou fator ausente ⇒ NOT_PROVEN fail-closed; amortização não altera base acionária (fora do conjunto de eventos de renda). Fixture C (split 1:4: 4,80→1,20; YoC 12%; DY 9,6%), grupamento ×30 e sucessivos provados em teste.

## M. FESA4
Quantidade 600 preservada; custo INCOMPLETE (posição inicial desconhecida + venda + compra posterior; split não incorporado intacto). YoC = null com motivo; DY 8,1644% e renda/patrimônio 13,8665% disponíveis por bases independentes comprovadas (quantidade atual + cotação persistida + amountPerUnit das fontes), todos PARTIAL.

## N. Taxonomia FII/FIAGRO
Sem fonte autoritativa local nova: SNAG11 segue `ASSET_CLASSIFICATION_REQUIRES_AUTHORITATIVE_SOURCE` + `CANONICAL_ASSET_TAXONOMY_REFINEMENT_REQUIRED`; SNEL11 consistente com FII. Nenhuma reclassificação (nem por nome, nem por ticker) aplicada. A dimensão classe permanece a canônica `Asset.type`.

## O. Reconciliação tipo versus classe
Matriz cruzada 2026 (HV01-R1) revalidada: a diferença de R$ 6,26 são 3 créditos B3 tipados FII_INCOME em ativos STOCK (IRBR3 0,55; PETR4 2,55 e 3,16). Dimensões preservadas; totais reconciliam (15944.35).

## P. Cobertura econômica
Ao vivo (ref. 19/12/2026): posições abertas 43 · custo conhecido 32 · cotações válidas 36 · base por unidade comprovada 30 de 30 pagadores TTM · classificação conhecida 35 de 45 ativos em escopo · cobertura de custo por valor **null** (há posição aberta sem custo total). Distinta da cobertura 3/47 do provider.

## Q. API
`GET analytics/economic-summary|economic-assets|economic-assets/:assetId|economic-coverage` + exportação estendida (folhas Indicadores econômicos e Cobertura econômica). Isolamento por principal herdado; 400 para meta/taxa inválidas; somente leitura; provado no bundle executado.

## R. Interface
Seção "Indicadores de rendimento" refeita: cards YoC consolidado, renda/patrimônio (total e mantidos) e DY por unidade com qualidade/motivos; painel de cobertura; tabela econômica por ativo com filtros (busca/classe/posição) e ordenação (YoC/DY/TTM/patrimônio/custo/ticker; indisponíveis por último via chave -1); modal do ativo com base econômica e salto ao Histórico. Megas preservadas com semântica HV01-R1.

## S. Detalhamento por ativo
Modal existente estendido: posição, quantidade, custo médio/total ou desconhecido, cotação/data/provedor, mercado, proventos TTM por unidade (base ajustada e sua natureza), YoC/DY com numerador/denominador/fórmula/motivos, proveniência nas linhas da tabela (title) e nos detalhes técnicos.

## T. Metas
Sem alteração semântica: progresso indicativo sob base registrada; taxa histórica **não** é oferecida como default (DY não vira taxa presumida); simulação patrimonial somente com taxa informada pelo usuário.

## U. Exportação
XLSX analítico estendido com Indicadores econômicos + Cobertura econômica; parse-back validado (11 folhas); desconhecidos em branco; download real na janela Tauri.

## V. Fixtures
Engine: A completa (YoC 12%, DY 9,6%, patrimônio 9,6%), B custo desconhecido (YoC null, DY 9,6%), C split 1:4 preservando economia, D conceitos distintos (recebido histórico × por unidade × posição atual — provado por construção do motor), E carteira parcial (exclusões transparentes, consolidado parcial). Nenhuma fixture inserida na carteira real.

## W. Testes E01–E40
`app-26g-economic.test.ts` 11/11 cobrindo E01–E32 agrupados + E33 export (parse-back) + E34 restart determinístico (relançamentos CDP) + E35 chaves completas + E36 schema 65 + E37 zero escrita + E38 guard + E39 bundle ao vivo + E40 instalador. Matriz detalhada em `test-matrix-e01-e40.json` (3 itens por construção com justificativa explícita, nenhum PASS por mera presença de controle).

## X. Validação real somente leitura
Projeção ao vivo sobre a carteira principal (ref. 19/12/2026): 45 linhas econômicas; YoC disponível 24, DY disponível 28; consolidado YoC 7,7354% PARTIAL (base elegível R$ 177.773,88; cobertura 82,1010% do custo conhecido); renda/patrimônio consolidado indisponível por cotações (36/43). Reconciliação histórica preservada: 2025 R$ 6.093,91 + 2026 R$ 15.944,35 = R$ 22.038,26 (266 pagamentos).

## Y. Validação visual
CDP na janela Tauri real (candidato APP-26G): cards econômicos, cobertura, tabela (45 linhas), detalhe FESA4 (YoC null com motivo), Escape, exportação, 1440×900 sem overflow. Screenshots em `hv-logs/app-26g-screenshots/`.

## Z. Regressões
Analytics 17/17+11/11, foundation/coverage/totals/export/web/arquitetura/desktop verdes; typechecks PASS; bundle guard PASS; `git diff --check` (escopo) PASS. Duas expectativas de labels da R1 atualizadas para as frases vigentes da R2.

## AA. Segurança
Guard positivo intacto (sem alteração); veto Owner provado (`writeEnabled=false`); endpoints somente-leitura; nenhuma chamada externa (cotações só do banco local); scan de segredos = 0.

## AB. Preservação Owner
193/291/65/206/11, hashes idênticos, FESA4 600, zero decisões/migrations/provider calls.

## AC. Preservação scratch
Schema 66; H04-A/H07-A não consumidas; nenhuma escrita scratch nesta fase (demonstrações econômicas sintéticas apenas em fixtures de teste em memória).

## AD. Preservação instalação oficial
Instalador 0.4.0 confere (SHA-256 esperado); nenhum artefato oficial alterado.

## AE. Candidatos
Owner: `release/app-26g-owner-candidate/Atlas-Income-Economic-Analytics-Preview.exe` · Scratch: `release/app-26g-scratch-candidate/Abrir-Atlas-Scratch.cmd`. Bundle `401BA23F…` (runtime/api dos candidatos). Anteriores preservados.

## AF. Limitações
Renda/patrimônio consolidado bloqueada por cobertura de cotações (36/43); YoC/DY sempre PARTIAL enquanto a cobertura TTM for parcial; base por unidade BRUTA não comprovada no conjunto real (SOURCE_INFORMED); taxonomia sem FIAGRO; download XLSX direto para Downloads (sem diálogo no WebView2).

## AG. Classificação final
`APP_26G_ECONOMIC_ANALYTICS_FOUNDATION_TECHNICALLY_VALIDATED` · `APP_26G_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS` · `APP_26G_READY_FOR_OWNER_VISUAL_INSPECTION`. Aceitação humana PENDING em todas as frentes; nenhum HUMAN_VALIDATED declarado.

## AH. Próxima fase recomendada
Inspeção pessoal dos indicadores econômicos. Depois, com prompts próprios e autorizações específicas: **APP-26G-HV01** (homologação da analytics econômica) e, separadamente, integração de cotações frescas autorizada para destravar renda/patrimônio consolidado. Nada iniciado automaticamente.

---

## Respostas obrigatórias (1–48)
1. Sim (ledger canônico reutilizado). 2. Sim (replayPortfolio). 3. Sim (AssetState totalCost/averageCost/costBasisStatus). 4. **32** posições abertas com custo conhecido (de 43). 5. **11** abertas sem custo completo (INCOMPLETE/total null) — demais fora do escopo aberto não contadas como abertas. 6. **36** com cotação válida (≤30d) de 43 abertas. 7. 7 sem cotação válida (ausente/stale/moeda). 8. **30** (todos os pagadores TTM). 9. **30** reconciliados (sem evento bloqueante na janela). 10. **24** ativos. 11. Todos os 24 disponíveis são PARTIAL (nenhum COMPLETE — cobertura TTM parcial). 12. 21 linhas sem YoC (inclui encerradas/indeterminadas e custo desconhecido). 13. **28** ativos. 14. 28 (todos PARTIAL). 15. 17 linhas. 16. **Não** (indisponível por cobertura de cotações 36/43). 17. Base exigida: patrimônio de mercado atual com todas as posições abertas cotadas. 18. Sim (encerradas fora do denominador; renda delas só na visão total, que está bloqueada). 19. Sim (YoC usa custo médio atual do replay; DY usa por-unidade ajustado, não total/qtd atual). 20. Sim (custo remanescente do replay). 21. Sim (ponderado por custo elegível). 22. Não. 23. Não comprovável por valor (null honesto) — contagem 32/43. 24. Sim, 600. 25. Não. 26. Não (nenhum incorporado). 27. Sim. 28. Não. 29. Sim (matriz cruzada). 30. Sim. 31. Não. 32. Sim — nenhuma atualização disparada (leitura de persistidas). 33. Não. 34. Não. 35. Sim intactas. 36. Sim. 37. Sim (parse-back 11 folhas). 38. Sim (CDP Tauri real). 39. Sim (filtros/ordenação/export/Escape exercitados; alternância de ordenação do ranking exercitada na HV01-R1 e mantida). 40. Sim (start-api-pilot/bundle.cjs). 41. Sim (401BA23F ao vivo). 42. Sim. 43. Sim intacto. 44. Não (scan 0). 45. Seção AF. 46. YoC por ativo elegível e consolidado parcial; DY por ativo com cotação válida; renda/patrimônio por ativo com mercado comprovado. 47. Renda/patrimônio consolidado (cotações 36/43); YoC de quem tem custo desconhecido/posição não aberta/base não provada; DY de quem não tem cotação válida/base não provada. 48. Sim, para inspeção visual/funcional (não homologação).

---

## APP-26G-HV01-R1 — Economic Indicators Semantic Audit, Quote Freshness & Analytics UX Refinement

### Achado material corrigido (G01/G02)
O amountPerUnit B3 de JCP é valor BRUTO por unidade, enquanto netAmount é o líquido creditado (razões 1,16–1,22 em 24/24 eventos JCP TTM). A base por unidade canônica foi corrigida para **líquido ÷ quantidade histórica elegível do evento** (presente nos 209 eventos), com ajustes corporativos auditáveis. FESA4: 435,13/1200 = 0,362608…/unidade; DY corrigido de 8,1644% para **6,9332%** (datado, parcial); YoC permanece null (custo INCOMPLETE). YoC consolidado recalculado: numerador 13696.33 (antes 13751.51), valor **7,7044%** PARTIAL, mesmos 24 elegíveis / base R$ 177.773,88.

### F01/F11 — médias e zeros
TTM: média convencional /12 apenas sob cobertura COMPLETE; sob PARTIAL vira média registrada com denominador explícito (2026: 1594.44/10). Calendário/anual: recebido null sob insuficiência (sem "R$ 0,00" comprovado); gráfico mensal analítico com hachura; acumulado com pontos insuficientes sinalizados sem interpolar.

### G04 — frescura de cotações
Validade estrutural separada de atualidade: data em fim de semana (ex.: lote BRAPI de 29/11/2026, domingo) = data efetiva NÃO comprovada (DY datado PARTIAL, nunca "atual"); idade ≤7d atualizada; 8–30d atualidade não comprovada; >30d desatualizada (métrica datada parcial); ausente/inválida bloqueia. Patrimônio consolidado segue indisponível (36/43 com cotação estruturalmente válida; datas heterogêneas qualificadas quando disponível).

### G03/G05/G06/G07
Exclusões do YoC explicitadas por ativo (gapReasons: custo desconhecido, sem cotação, desatualizada, atualidade não comprovada, inconsistente, base não provada, corporativo pendente, classe desconhecida, posição não aberta). Painel de cobertura visual com 6 indicadores clicáveis que filtram a tabela econômica; filtros de qualidade novos; ordenação YoC/DY com direção e nulos por último; quantidades/percentuais pt-BR.

### G08/G09/G10
Navegação interna sticky da subaba Análises (Resumo/Evolução/Pagadores/Composição/Regularidade/Rendimentos/Metas/Calendário) sem novas rotas; gráfico anual adaptativo (1 ano = resumo compacto; ≥2 = barras); literals markdown removidos; card DY por unidade preenchido com contagem de ativos disponíveis + salto à tabela.

### G12 — bases econômicas (auditoria, sem implementar)
Matriz em economic-bases-discovery.json (HV01-R1): YoC REQUIRES_HISTORICAL_REPLAY; renda/patrimônio REQUIRES_MARKET_DATA; DY por unidade REQUIRES_CORPORATE_ACTION_RECONCILIATION. Nenhum indicador novo definitivo além dos já entregues com bases comprovadas.

### Validação
Engine 13/13 (novas semânticas) + export parse-back; CDP na janela Tauri real do candidato HV01-R1 (cards TTM registrados, inspector mensal, acumulado, ranking+busca+classe+ordenação, heatmap+detalhe, metas indicativas, calendário sem zeros falsos, HHI 656,69, exportação, clareza de segmentos, restart com KPIs idênticos R$ 13.696,33). Owner/schema 65 preservados; fixtures intactas; secret scan 0.

### Classificação
APP_26G_HV01_R1_ECONOMIC_SEMANTIC_AUDIT_COMPLETE · APP_26G_HV01_R1_QUOTE_FRESHNESS_CLASSIFICATION_VALIDATED · APP_26G_HV01_R1_ANALYTICS_UX_REFINEMENT_COMPLETE · APP_26G_HV01_R1_READY_FOR_OWNER_INSPECTION (com limitações documentadas: patrimônio consolidado indisponível por cobertura de cotações; DY/YoC sempre PARTIAL sob cobertura TTM parcial). APP-26H não iniciada.

STOP.
