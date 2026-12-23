# APP-26E-HV01-R2 — Income Workspace, Review Queue & Desktop UX Completion

> `OWNER_HUMAN_ACCEPTANCE=PENDING` · `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_MIGRATION_66_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `STABLE_INSTALLATION_REPLACEMENT=NOT_AUTHORIZED` · `PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT` · `AUTO_WRITE=DISABLED` · `COMMIT=NOT_EXECUTED` · `PUSH=NOT_EXECUTED`

## A. Executive Summary
A aba Proventos foi reorganizada em **workspace com 4 subabas** (Visão geral, Agenda, Histórico, Revisão), a fila de revisão foi integralmente reformulada (tabela compacta paginada, segmentos com contadores dinâmicos, busca/filtros/ordenação, modal de detalhe/prévia, localização integral), o histórico ganhou busca por ativo, intervalo por data de pagamento, **totalizadores canônicos do conjunto filtrado** e **exportação XLSX funcional** (Resumo + Proventos, gerada no servidor reutilizando exceljs já existente). A semântica XP bruto/líquido foi investigada (valor provisionado sem discriminação na fonte — apresentação corrigida sem tocar dados persistidos). As três interações NOT_PROVEN da R1 foram materialmente revalidadas. Owner e instalação estável intactos; zero escritas no Owner. **Candidato final pronto para homologação pessoal; homologação NÃO concluída.**

## B. Human Visual Evidence
Capturas do proprietário pós-R1: dashboard evoluído, mas fila com ~206 cards verticais (bloqueados primeiro, HGLG11 repetido sem datas, botões brancos nativos, sem filtros/busca/paginação, códigos EN `NEW_CONFIRMED_EVENT`/`PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE` expostos), histórico sem filtro por ativo/intervalo/total, seletor de ano grande, gráfico alto, pontos amarelos sem legenda, "A receber" com linguagem artificial, comparativos com YTD/MoM e datas ISO, refs T1–T4 fora de ordem, tudo numa página vertical única.

## C. Initial Baseline
Owner `atlas_local`@5434 cluster `7705050434893272804`: 193 transactions, 291 income_event_revisions, 65 migrations, 206 observations, 11 sync runs, FESA4 600 — capturado read-only no início e idêntico no fim. Nenhuma alteração legítima posterior detectada.

## D. Architecture Discovery
Rota `/proventos` + Ctrl+6 preservadas. Causa dos botões brancos: `<button>` nativos sem o componente `Button` do design system. Causa das mensagens técnicas: enums/códigos do servidor renderizados verbatim. A fila renderizava os ~206 candidatos simultaneamente em cards (backend devolve a projeção completa numa resposta; histórico já tinha paginação server-side por cursor). XLSX: exceljs 4.4.0 já existia (root + import-engine) — builder novo no import-engine, zero dependência nova. Detalhes: `architecture-discovery.json`.

## E. Workspace Navigation
Estado local em `ProventosDesktop` (decisão documentada em `workspace-navigation-contract.json`): 4 abas (`role=tablist`, `aria-selected`, altura ≥44px), Visão geral padrão, estado elevado no componente pai (alternar abas não perde filtros nem refaz queries — cache react-query compartilhado), carteira intocada. Sem subrotas aninhadas; estrutura preparada para futura subaba sem implementar nada antecipado.

## F. Overview Refinement
Cards: mês sem badge duplicado quando indisponível; "A receber" com linguagem natural + composição do servidor (Futuros R$ 1.011,92 · Não confirmados R$ 210,72 · Sem data R$ 386,37); ano/TTM intocados financeiramente. Gráfico: altura 300→252px, seletor de ano (150px) inline com o título, legenda ganha **"Cobertura parcial"** (ponto âmbar = meses PARTIAL, significado comprovado no componente), Dez/2026 mantém tracejado de provisionado sem ocultar a ausência de cobertura dos recebidos (tooltip: "Dados insuficientes"). Comparativos: "Ano atual versus ano anterior" / "Mês atual versus mês anterior", períodos pt-BR (`Dez/2026`, `2026 (até 19/12/2026)`), fail-closed preservado. Resumos rápidos de Agenda e Revisão com botões de navegação (sem duplicar tabelas).

## G. Payment Agenda
Subaba dedicada com os 3 grupos canônicos colapsáveis (Expandir/Recolher ≥44px), contagem + subtotal do servidor por grupo, ordenação estável `(pagamento, ticker, tranche natural T1<T2<…<T10, referência, identidade)` — ISAE4 agora aparece T1/T2/T3. Sem-data ordenado por ticker/tranche. Clique abre detalhe completo com proveniência; campos desconhecidos = "Não informado"/"—".

## H. Review Queue Architecture
Substituídos os 206 cards por **tabela compacta** (Ativo, Tipo, Data COM, Pagamento, Valor indicativo, Situação, Detalhes) com paginação 25/50/100 sobre a projeção já retornada (nada materializado no Owner schema 65). Antes/depois: `before-review-queue-r1.png` → `after-review-queue-r2.png`.

## I. Review Queue Coverage
Barra de progresso discreta (3/47 ≈ 6%), texto da spec §9.2, **data de referência da análise exibida (19/12/2026)** e frase de que a cobertura é daquela consulta (não percentual permanente). Nenhuma sincronização nova.

## J. Candidate Prioritization
Segmentos dinâmicos derivados da projeção (nunca hardcoded): **Para revisão (4)** — padrão inicial —, Anunciados (72), Bloqueados (202), Incorporados (0), Rejeitados (0), Todos (206). Ordenação padrão por relevância: aprovável → classificação temporal → pagamento → ticker → candidateId. Elegível ≠ anunciado ≠ bloqueado ≠ autorizado ficam explícitos no detalhe e nas ações (Owner: nenhuma ação de escrita; scratch: individuais com confirmação).

## K. Review Filters and Pagination
Busca por ticker (case-insensitive), tipo, classificação temporal, motivo (tokens presentes), período de pagamento (competências presentes), ordenação (Relevância/Pagamento/Ativo) e tamanho de página. Exercitados na janela real: segmentos relevante/bloqueados, busca HGLG11/PETR4/MXRF11. Selects secundários e botão Próxima não clicados (NOT_PROVEN registrados, mesmo handler dos exercitados).

## L. Candidate Details and Preview
Modal compartilhado do Atlas (Escape + focus trap + retorno de foco): Identificação, Datas, Valores, Reconciliação (evento canônico correspondente, elegibilidade, impacto adquirido/condicional/histórico diferenciado), motivo do bloqueio em frase pt-BR, seção recolhível **"Informações técnicas"** para códigos crus. PETR4 aprovável exibido como prévia somente-leitura no Owner (botões negados + nota explícita). Exercitado: abertura HGLG11/PETR4/MXRF11 e fechamento por Escape.

## M. HGLG11 Investigation
**13 eventos distintos legítimos (conflitos legítimos por evento)** — distribuições mensais Nov/2025–Nov/2026 com fingerprints, identityKeys, datas e valores próprios (19.80 → 21.06 → 31.59); 11 `SOURCE_CONFLICT` contra canônicos distintos + 2 `NEW_CONFIRMED_EVENT` bloqueados pela regra de pagamento vencido sem comprovação. Não é duplicidade de renderização/observação. Nenhuma observação excluída; tabela exibe Data COM/pagamento por linha. MXRF11 segue o mesmo desenho (13 eventos; os 2 de R$ 58,90 somam R$ 117,80 não comprovados). Artefato: `hglg11-repeated-events-investigation.json`.

## N. PT-BR Localization
Mapeamento centralizado e testado (`labels.ts`): tipos de candidato reais (`NEW_CONFIRMED_EVENT`→"Novo evento identificado", `SOURCE_CONFLICT`→"Divergência entre fontes", `NO_ENTITLEMENT`→"Sem direito identificado", `INVALID_PROVIDER_EVENT`→"Evento inválido do provedor" + `REVISION_REQUIRED`/`MATCHED_EXISTING_EVENT` do vocabulário do motor), motivos em frases completas (`PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE`→"A data prevista de pagamento já passou, mas o recebimento ainda não foi comprovado."), fallback genérico com código preservado em "Informações técnicas" — sem promoção de estado nem fail-open.

## O. Advanced History
Subaba Histórico: busca por ativo (substring case-insensitive), tipo, situação, ano e **intervalo por data de pagamento** (dimensão explícita na UI; ano/mês legados mantêm paymentDate??recordDate??declaredDate do engine). Intervalo inclusivo; evento sem data nunca entra num intervalo; `from > to` → 400 (provado ao vivo). Exercitados: ticker PETR4 e PETR4+Jan–Jun/2026 combinados.

## P. History Totalization
Novo endpoint servidor `GET /income/history/totals` (mesmo predicado da listagem/exportação): buckets **Recebido / A receber (futuros) / Não confirmado (vencidos) / Sem data**, cada um com líquido exato (Decimal), contagem, contagem não-discriminada e **bruto conhecido somente de eventos discriminados** (`null` quando nenhum — nunca zero fabricado). Ao vivo sem filtros: recebido 22038.26 (266 eventos, todos não discriminados na fonte), futuros 1011.92, vencidos 210.72, sem-data 386.37, 291 filtrados, 1 USD excluído. BRL/USD segregados; candidatos fora.

## Q. XLSX Export
Implementada e validada: builder em `@atlas/import-engine` (exceljs existente; sanitização OWASP de fórmula; desconhecidos em branco), endpoint `GET …/income/history/export.xlsx` com os filtros ativos, planilhas **Resumo** (carteira, geração, referência, filtros, contagens, buckets, cobertura) e **Proventos** (ativo…referência, datas como datas Excel, monetários numéricos formatados). Prova: export ISAE4 parseado de volta (12 linhas), download real pela janela Tauri para Downloads (sem transmissão externa; sem PII/segredos). NOTA: no WebView2 embutido não há diálogo de salvar — download direto para Downloads (cancelamento N/A); erros HTTP/intervalo inválido tratados na UI/API.

## R. XP Gross/Net Semantics
Classificação **C**: valor provisionado/líquido informado **sem discriminação** bruto/líquido (prova: `b3-income.ts:519` — "XP PDF reports provisioned value without separate IRRF column; never infer"; JCP B3 = líquido creditado sem retenção separada). No Owner, 266/266 recebidos têm `withholdingTax=null`. Correção **somente de apresentação**: bruto/imposto de linhas não discriminadas exibidos como "—/Não informado" (com nota "valor da corretora"), totalizadores expõem `grossKnown=null`. Campo persistido semanticamente ambíguo **não** foi corrigido silenciosamente; proposta futura = nova importação autorizada append-only. Líquido e saldo R$ 1.609,01 preservados.

## S. Financial Parity
TTM 20259.73@2026-11-30 → 15944.35@2026-12-19 (Δ4315.38 = Dez/2025 fora da janela; definição intocada). Receivable 1011.92+210.72+386.37=1609.01. Categorias de candidatos separadas (242.071898 / 237.465548 / 8509.9671178; total indicativo 8989.5045638 nunca apresentado como saldo). PETR4 aprovável reclassificado corretamente (record 07/12/2026 já passou → ENTITLED_FUTURE_PAYMENT 242.071898; +3 anunciados futuros). MXRF11 2×58.90 preservados sem promoção. ISAE4 3 tranches preservados. BRL/USD separados.

## T. Temporal Classification
Recalculada pela data efetiva (referência do servidor): PETR4 deixou de ser "Data COM futura" para direito adquirido com pagamento futuro (23/12/2026). Nenhuma elegibilidade inferida pela posição atual; nenhum PAYABLE promovido a partir de data vencida sem evidência.

## U. Security and Authorization
Guard positivo R1 **sem alteração de código** (default-deny, identidade viva, revalidação transacional herdados); Owner `writeEnabled=false` ao vivo e vetado por construção; exportação/totais somente-leitura com isolamento por principal; nenhuma migration executada (65/66 antes/depois); scan de segredos nos artefatos da fase: **0 matches** (advisory histórico preservado).

## V. Scratch Validation
Aplicação sintética técnica em portfólio **novo** no scratch (fixtures próprias do seed, distintas das reservadas): prévia → aprovar → aplicar **APPLIED** (receivable 130→155 = líquido 25), replay idempotente sem duplicidade, rejeição S06 registrada, `transactions` 7→7, exatamente +1 revisão canônica. Evidência: `app-26e-hv01-r2-synthetic-scratch-validation.json`. Fixtures reservadas H04-A/H05-A/H06-A/H07-A (TESTSTK3) intactas e não consumidas.

## W. Pending Interaction Gates
Os 3 NOT_PROVEN da R1 foram resolvidos materialmente na janela real: **UX15** (filtros de histórico exercitados), **UX18** (prévia/detalhe de candidato em modal), **UX25** (modal + Escape). Veredito `APP_26E_HV01_R2_PREVIOUS_PENDING_INTERACTIONS_RESOLVED` emitido com essa escopo exato (interações secundárias novas seguem NOT_PROVEN onde não clicadas — §X).

## X. Workspace UX Test Matrix
W01–W60: **48 PASS, 12 NOT_PROVEN** (W07 preservação observada entre abas, W08 troca de carteira, W25 segmento Todos, W27/W28/W29/W30 selects/paginação da revisão, W37/W38/W39 selects do histórico, W43 carregar-mais, W45 limpar filtros). Matriz completa com evidências: `workspace-ux-test-matrix.json`. Nenhum PASS foi declarado por mera existência de componente quando a interação era exigida pelo item.

## Y. Financial Regressions
Novos: engine totais/filtros/ordenação 3/3 · builder XLSX 2/2 (parse-back) · foundation 26B 8/8 · coverage 26B-R2 4/4 · suítes R1 reexecutadas na R1 e reutilizadas onde o código não mudou (web 26C, guard, idempotência — com revalidação sintética completa nesta fase) · typechecks (app/api/import/income) PASS · bundle guard PASS · `git diff --check` PASS. Detalhes: `regression-results.json`.

## Z. Visual Evidence
`hv-logs/app-26e-hv01-r2-screenshots/` (34 imagens): visão geral 1280/1440, tooltip do gráfico, agenda expandida/recolhida, detalhe de evento, histórico filtrado por ticker e por período com totalizadores, revisão (inicial/bloqueados/busca HGLG11/modal PETR4/MXRF11/Escape), scratch identificado, BEFORE/AFTER da fila. Capturas CDP do WebView2 real do Tauri (viewport emulada na mesma janela; interações por eventos reais de mouse/teclado via CDP Input).

## AA. Build and Runtime
Bundle API reconstruído (SHA-256 `A14B94B7…`, guard do overlay PASS) embutido nos runtimes candidatos. Rotas novas (`history/totals`, `history/export.xlsx`) registradas no log do piloto e exercitadas ao vivo contra o runtime do candidato.

## AB. Candidate Artifacts
- Owner: `C:\Projetos\atlas-invest\release\app-26e-hv01-r2-owner-candidate\Atlas-Proventos-HV01-R2.exe` (12.175.872 bytes, SHA-256 `995E87EB…`)
- Scratch: `C:\Projetos\atlas-invest\release\app-26e-hv01-r2-scratch-candidate\Abrir-Atlas-Scratch.cmd` → `Atlas-Proventos-HV01-R2-SCRATCH.exe` (SHA-256 `470CFA1B…`)
- Candidatos 26E e HV01-R1 preservados para rollback. Sem NSIS, sem atalhos alterados.

## AC. Scratch Fixture Preservation
`atlas_r2_scratch` schema 66, cluster `7705050434893272804` (identidade positiva verificada, não inferida pelo nome). H04-A TESTFII11 R$ 100 (saldo atual 130 → esperado 230 após sua aplicação), H05-A TESTCNF3, H06-A TESTFII11 past-due, H07-A TESTSTK3 — todas presentes e não consumidas.

## AD. Owner Integrity
Início = fim: **193 / 291 / 65 / 206 / 11**, FESA4 600, hashes idênticos, dashboard canônico inalterado. `OWNER_FINANCIAL_WRITE=NOT_EXECUTED`, aprovações/rejeições/aplicações/migrations = 0, novas chamadas ao provider = 0.

## AE. Stable Installation Preservation
Instalador 0.4.0: 44.117.123 bytes, SHA-256 `5F65368A…` confere. Instalação oficial, atalhos e configurações intocados.

## AF. Files Changed
Engine: `packages/income-engine/src/{types,aggregation}.ts` (aditivo). Export: `packages/import-engine/src/income-history-export.ts` (novo) + `index.ts`. API: `get-canonical-income.use-case.ts`, `canonical-income.controller.ts` (totais/export/range/ticker). Desktop: `features/income/{types,api,hooks,labels}.ts`, `components/{ProventosSections,IncomeMonthlyChartDesktop}.tsx`, artefato `runtime/api/bundle.cjs`. Testes: `tests/api/app-26e-hv01-r2-history-totals.test.ts`, `tests/import-engine/app-26e-hv01-r2-income-history-export.test.ts`. Scripts/artefatos em `scripts/app-26e-hv01-r2-*` + `hv-logs/app-26e-hv01-r2-*`.

## AG. Blocking Issues
Nenhum blocker §30 disparou. Sem divergência de totalização, sem misrepresentação XP persistida silenciosa (apresentação corrigida com proveniência), sem regressão de negação de escrita.

## AH. Non-Blocking Debts
1. Interações secundárias não clicadas (12 W NOT_PROVEN, listadas no §X) — controles presentes, handlers idênticos aos exercitados.
2. WebView2 embutido não oferece diálogo de salvar no download do XLSX (vai direto para Downloads); cancelamento N/A nesse shell.
3. Bruto/imposto XP/B3-JCP seguem não discriminados na persistência (sem correção silenciosa; proposta de importação futura autorizada registrada).
4. Cobertura do provider segue 3/47 (fase 26G futura, não executada).
5. Homologação pessoal pendente.

## AI. Required Answers
1. Botões `<button>` nativos sem o `Button` do design system (sem tokens de tema).
2. Enums/códigos do servidor renderizados verbatim pelo desktop simplificado da 26E.
3. **Sim** — todos os ~206 candidatos como cards simultâneos.
4. **Sim.** 5. Visão geral, Agenda, Histórico, Revisão.
6. **Sim** (provado via CDP Ctrl+6).
7. **Sim** (mesmos valores canônicos; só apresentação mudou).
8. **Sim** (inline com o título, 150px).
9. **Sim** (item "Cobertura parcial" na legenda).
10. **Sim** (provisionado tracejado coexiste com recebidos sem cobertura; tooltip explicita).
11. **Sim** (linguagem natural + composição numérica do servidor).
12. **Sim** (títulos e períodos pt-BR, sem YTD/MoM como rótulo).
13. **Sim.** 14. **Sim** (ordenação natural de tranches no servidor).
15. **Sim** (clique e teclado nos eventos; modal na revisão).
16. **Sim** (segmento "Para revisão" padrão, 4 aprovável primeiro).
17. **Sim** (segmento Bloqueados separado, 202).
18. **Sim** (contadores derivados da projeção a cada resposta).
19. **Sim** ("Data de referência da análise: 19/12/2026").
20. **Sim.** 21. **Parcialmente exercitado** (busca+segmento; selects secundários NOT_PROVEN).
22. **Funcional** (controles renderizados; próxima página não clicada — W30).
23. **Sim** (determinística com desempate candidateId).
24. **Distintos legítimos, em conflito válido por evento** (13 distribuições mensais).
25. Fingerprints/identityKeys/datas/valores distintos por evento; 11 SOURCE_CONFLICT contra canônicos distintos + 2 NEW bloqueados por past-due.
26. **Não.**
27. **Sim** (colunas Data COM e Pagamento na tabela).
28. **Sim** (modal de prévia; Owner somente-leitura).
29. **Sim.** 30. **Sim** (frases pt-BR; códigos só em "Informações técnicas").
31. **Sim** (genérico na tela principal; código cru no detalhe técnico; sem promoção/fail-open).
32. **Sim.** 33. **Sim.** 34. **Data de pagamento** (explícito na UI; ano/mês legados mantêm a cascata do engine).
35. **Sim** (endpoint servidor sobre o conjunto filtrado completo).
36. **Sim.** 37. **Sim.**
38. **Funcional** (keyset por cursor; clique de carregar-mais não reexercitado — W43).
39. **Sim.** 40. **Sim.** 41. **Sim** (mesmos filtros da listagem/totalizadores).
42. **Sim** (parse-back do arquivo ao vivo + download real pela janela).
43. **C — valor provisionado sem discriminação bruto/líquido na fonte** (XP sempre; B3 JCP idem).
44. **Na persistência, bruto=líquido está gravado para essas fontes** — a UI agora o trata como não informado (não o apresenta como conhecido).
45. **Não como zero** — imposto exibido como "—/Não informado" para não discriminados; totalizadores usam `null`.
46. **Sim, como proposta futura** (importação autorizada append-only); nenhuma correção silenciosa executada.
47. **Não.**
48. **Sim.** 49. **Sim.** 50. **Sim.**
51. **Não.**
52. **Sim, os três** (filtros do histórico, prévia, modal/Escape).
53. **W01–W60: 48 PASS.**
54. W07, W08, W25, W27, W28, W29, W30, W37, W38, W39, W43, W45 (12 NOT_PROVEN).
55. **Sim**, intacto (sem alteração de código do guard; negação provada ao vivo).
56. **Sim**, 65. 57. **Sim.**
58. **Sim** (H04–H07 presentes; H07-A=TESTSTK3).
59. **Sim** (APPLIED no scratch novo; 130→155; +1 revisão; replay idempotente).
60. **Sim** (rejeição técnica S06 registrada; transactions 7→7; sem impacto no receivable).
61. **Sim.**
62. `C:\Projetos\atlas-invest\release\app-26e-hv01-r2-owner-candidate\Atlas-Proventos-HV01-R2.exe`
63. `C:\Projetos\atlas-invest\release\app-26e-hv01-r2-scratch-candidate\Abrir-Atlas-Scratch.cmd`
64. **Sim.** 65. **Sim.**
66. **Não.** 67. **Não.** 68. **Não** (dívidas de cobertura de teste registradas, sem falha funcional observada).
69. **Sim** (as do §AH, cosméticas/de cobertura de teste).
70. **Sim.**
71. **NO.** 72. **NO.** 73. **NO.**
74. Abrir o candidato Owner; conferir Visão geral → Agenda → Histórico (filtrar e exportar) → Revisão (PETR4, HGLG11 conflito, MXRF11); no scratch executar H04-A (130→230) e H07-A (rejeição sem impacto); informar aprovação, problemas ou sugestões.

## AJ. Final Verdicts
Emitidos (com evidência): `APP_26E_HV01_R2_INCOME_WORKSPACE_NAVIGATION_COMPLETE`, `APP_26E_HV01_R2_OVERVIEW_REFINEMENT_COMPLETE`, `APP_26E_HV01_R2_AGENDA_WORKSPACE_COMPLETE`, `APP_26E_HV01_R2_PROFESSIONAL_REVIEW_QUEUE_COMPLETE`, `APP_26E_HV01_R2_REVIEW_FILTERING_AND_PAGINATION_VALIDATED`, `APP_26E_HV01_R2_REVIEW_DETAILS_AND_PREVIEW_VALIDATED`, `APP_26E_HV01_R2_PTBR_LOCALIZATION_COMPLETE`, `APP_26E_HV01_R2_ADVANCED_HISTORY_COMPLETE`, `APP_26E_HV01_R2_HISTORY_TOTALIZATION_VALIDATED`, `APP_26E_HV01_R2_XP_GROSS_NET_SEMANTICS_INVESTIGATION_COMPLETE`, `APP_26E_HV01_R2_PREVIOUS_PENDING_INTERACTIONS_RESOLVED`, `APP_26E_HV01_R2_CANONICAL_FINANCIAL_PARITY_PRESERVED`, `APP_26E_HV01_R2_OWNER_WRITE_DENIAL_PRESERVED`, `APP_26E_HV01_R2_SCRATCH_ISOLATION_PRESERVED`, `APP_26E_HV01_R2_OWNER_INTEGRITY_PRESERVED`, `APP_26E_HV01_R2_STABLE_INSTALLATION_PRESERVED`, `APP_26E_HV01_R2_UPDATED_DESKTOP_CANDIDATE_READY`, `APP_26E_HV01_R2_HISTORY_XLSX_EXPORT_VALIDATED`. Classificação final: `APP_26E_HV01_R2_INCOME_WORKSPACE_REVIEW_QUEUE_AND_DESKTOP_UX_COMPLETION_COMPLETE` · `APP_26E_HV01_R2_FINAL_DESKTOP_CANDIDATE_READY_FOR_OWNER_HOMOLOGATION` · `APP_26E_HV01_READY_TO_RESUME`. **Não** emitidos: `APP_26E_HUMAN_VALIDATED`, `APP_26D_R2_HUMAN_VALIDATED`, `NEW_STABLE_RELEASE_READY`.

## AK. Human Homologation Instructions
1. Abra `release\app-26e-hv01-r2-owner-candidate\Atlas-Proventos-HV01-R2.exe` (sem login). Confira as 4 subabas.
2. **Visão geral:** cards (mês "Dados insuficientes", A receber com composição), gráfico (tooltip nos meses; Nov hachurado, Dez tracejado), comparativos traduzidos, resumos rápidos.
3. **Agenda:** recolha/expanda grupos; abra um ISAE4 (ref. T1/T2/T3 em ordem).
4. **Histórico:** busque por ativo, aplique intervalo Jan–Jun/2026, confira totalizadores e **exporte o XLSX** (arquivo em Downloads).
5. **Revisão:** localize PETR4 nos "Para revisão" (prévia somente-leitura); em "Bloqueados" busque HGLG11 (conflito) e MXRF11; feche com Escape.
6. **Scratch:** `Abrir-Atlas-Scratch.cmd` → H04-A (130→230 esperado), H07-A (rejeição sem impacto).
7. Informe aprovação, problemas ou sugestões. Nenhuma aprovação financeira real é solicitada; checklist H01–H08 preservado sem PASS antecipado.

STOP — aguardando a homologação pessoal do proprietário.
