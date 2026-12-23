# APP-26E-HV01-R1 — Desktop Income Financial Parity & UX Refinement

> `OWNER_HUMAN_ACCEPTANCE=PENDING` · `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_MIGRATION_66_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `STABLE_INSTALLATION_REPLACEMENT=NOT_AUTHORIZED` · `PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT` · `AUTO_WRITE=DISABLED` · `COMMIT=NOT_EXECUTED` · `PUSH=NOT_EXECUTED`

## A. Executive Summary
A aba Proventos desktop da APP-26E era uma **implementação paralela simplificada** (não reutilizava integralmente a APP-26C), mas consumia o mesmo motor/API canônicos. Os valores financeiros estavam corretos nas camadas canônicas; as divergências observadas eram (1) **janela temporal do TTM rolada legitimamente** entre 30/11/2026 e 19/12/2026 e (2) **regressões de apresentação desktop** (qualidade de dados omitida virando "R$ 0,00", gráfico mínimo sem escala/legenda, agenda sem separação temporal, enums/datas em inglês/ISO). Corrigidas a camada desktop e adicionada partição temporal aditiva no `income-engine` (sem alterar nenhum valor, sem segundo motor, sem escrita no Owner). Dois novos candidatos desktop gerados e executados na janela Tauri real. **Pronto para nova inspeção pessoal; homologação NÃO concluída.**

## B. Human Visual Evidence
Captura do proprietário (26E): mês R$ 0,00 · a receber R$ 1.609,01 · ano R$ 15.944,35 · TTM R$ 15.944,35 PARTIAL · gráfico barras azuis 01–12 sem escala/legenda · datas ISO · estados EN · vencidos em "Próximos pagamentos" · 3× ISAE4 idênticos · scrollbar branca. Classificação inicial `APP_26E_HV01_FINANCIAL_PARITY_AND_UX_REFINEMENT_REQUIRED` confirmada como ponto de partida.

## C. Previous Baseline
26B motor/291 revisões · 26B-R2 qualidade fail-closed · 26C dashboard web · 26D-R1 provider · R2 fila/preview guardado · R2-R1 identidade positiva scratch · 26E integração desktop. Baseline Owner no início desta fase (read-only): `atlas_local`@5434 cluster `7705050434893272804`, migrations 65, transactions 193, income_event_revisions 291, observations 206, sync_runs 11, FESA4 600 — idêntico ao histórico.

## D. Desktop Architecture Discovery
Cadeia real: `ProventosDesktop (apps/atlas-app/src/features/income/components/ProventosSections.tsx)` → sessão `DESKTOP_LOCAL_OWNER` (principal sintético …001, loopback, sem credenciais) → `apiClient http://127.0.0.1:3001` → `CanonicalIncomeController` → `GetCanonicalIncomeUseCase` → `@atlas/income-engine` → `income_event_revisions` + ledger. Matriz completa em `hv-logs/app-26e-hv01-r1-desktop-architecture-reconciliation.json`.

## E. Web/Desktop Implementation Differences
Resposta curta: **não** reutilizava integralmente a 26C. O Tauri não importa componentes Next; a 26E criou feature nativa simplificada com DTOs truncados. Perdas: semântica de qualidade nos cards, gráfico mínimo (`Number()` + labels `01–12`, sem eixo/legenda/hachura), agenda mesclada com ISO/EN crus, histórico sem filtros/detalhe, comparativos ausentes. Nenhum segundo motor financeiro existia — a divergência era de apresentação/projeção. Matriz campo a campo: `desktop-web-income-parity-matrix.json`.

## F. Financial Parity Before
SQL (latest revision por identidade) e API concordavam: receivable 1609.01 = futuro 1011.92 + vencido-não-confirmado 210.72 + sem-data 386.37; Dec/2025 PAID = 4315.38. Desktop exibia corretamente receivable/YTD/TTM-valor, mas renderizava o mês sem cobertura como R$ 0,00. Evidência: `financial-parity-before.json` + captura ao vivo `live-api-capture.json`.

## G. TTM Root Cause
Definição canônica (`aggregation.ts:387-393`): 12 meses-calendário terminando na competência corrente, só RECEIVED. Em 2026-11-30 a janela é 2025-12..2026-11 → **20259.73** (reproduzido ao vivo via `referenceDate`). Em 2026-12-19 a janela é 2026-01..2026-12 → Dez/2025 (4315.38) sai, Dez/2026 conhecido = 0 → **15944.35**, que coincide com o YTD porque a janela virou exatamente o ano-calendário 2026. **O TTM observado estava temporalmente correto.** Nenhum hardcode; nenhum valor alterado.

## H. Data Quality Root Cause
O backend sempre retornou `receivedNet="0"` + `dataQuality=INSUFFICIENT_DATA` para 2026-12, mas o DTO desktop truncado não trazia `currentMonth`/`eventCount`/qualidade mensal, e o `StatCard` simplificado renderizava `money(netTotal)` incondicionalmente — a guarda web (`ProventosDashboard.tsx:166-168`, "Dados insuficientes" quando INSUFFICIENT + 0 eventos) foi perdida na porta desktop. Zero-real (COMPLETE) vs insuficiente vs parcial restaurados; MoM/YoY permanecem fail-closed (`comparable=false`, `deltaPercent=null`).

## I. Financial Corrections
Nenhuma correção de valor foi necessária ou executada. Única mudança financeira-side: **partição temporal aditiva** no `income-engine` (`futureDated`/`pastDueUnconfirmed` + subtotais servidor; `dated` legado preservado para a web). Classificação por string civil vs `referenceDate` (hoje = futuro), ordenação `(paymentDate, identityKey)`. PAYABLE vencido nunca vira PAID.

## J. Dashboard Cards
Mês: valor+qualidade+competência (Dados insuficientes em Dez/2026). A receber: 1609.01 + "25 pagamentos confirmados ainda não liquidados (20 com data · 5 sem data)". Ano: 15944.35 Parcial. TTM: 15944.35 Parcial + "Janela Jan/2026 a Dez/2026 · 30 ativos". Nota de segregação BRL/USD (1 evento USD excluído, sem conversão). Badges pt-BR (Completo/Parcial/Dados insuficientes).

## K. Monthly Chart
Novo `IncomeMonthlyChartDesktop`: barras **agrupadas** Recebido (sólida) × Provisionado (tracejada) — não empilhadas; eixo Y em R$ derivado dos dados (0/25/50/75/100%); meses Jan–Dez pt-BR; legenda; mês sem cobertura = placeholder hachurado com "—" (nunca zero sólido); zero-real completo = tick na base; parcial = ponto âmbar; tooltip/inspector com competência, qualidade, valores exatos pt-BR e contagem de eventos (foco por teclado + aria-labels); alternativa tabular em `<details>`; seletor de ano via endpoint oficial. Escala visual por inteiros a partir das strings decimais (método web ADR-126), zero matemática financeira no cliente.

## L. Payment Agenda
Três grupos server-side: **Próximos pagamentos** (16 futuros ≥ hoje, subtotal R$ 1.011,92), **Recebimentos não confirmados** (4 vencidos não comprovados: ISAE4×3 07/12 + VIVT3 15/12, subtotal R$ 210,72), **Pagamentos sem data definida** (5 ENTITLED, R$ 386,37). Colunas: pagamento previsto, ativo (+ref. da fonte), tipo pt-BR, Data COM, situação, líquido. Ordenação futura crescente.

## M. ISAE4 Investigation
Classificação **A — linhas de fonte distintas legítimas; duplicidade canônica NÃO comprovada.** As 3 revisões PAYABLE (2026-12-07, 300 cotas, R$ 56,68) têm identityKeys distintas e refs `XP_PROV:...:T1|IDX1`, `T2|IDX2`, `T3|IDX3` do PDF oficial XP (`historico_30_11_2026.pdf`): o documento listou 3 linhas; o importador preserva cada linha com sufixo tranche sintético (`b3-income.ts:473-484`). O mesmo padrão T1/T2/T3 aparece em créditos B3 efetivamente pagos (ex.: 29/04/2026 42.39×3). A 26B-R1/HV01 validou os tranches humanamente. Impacto hipotético se estivesse errado: R$ 113,36 — sem evidência para remoção. O que existia era **duplicidade de apresentação** (linhas indistinguíveis), corrigida com `ref. T1/T2/T3` + proveniência no detalhe. Nenhum dado real alterado.

## N. Receivable Reconciliation
1609.01 = 1011.92 (futuros, 16) + 210.72 (vencidos não confirmados, 4) + 386.37 (sem data, 5 ENTITLED). SQL distinct-on-latest-revision e API concordam ao centavo. Candidatos do provedor (242.07 / 237.47 / 8509.97 exibidos) ficam fora do saldo canônico por construção.

## O. Localization
`labels.ts` espelha o contrato 26C: Dividendos / Juros sobre capital próprio / Rendimentos de FII · Anunciado / Direito adquirido / A receber / Recebido · Completo / Parcial / Dados insuficientes · Divergência entre fontes / Identificação inconclusiva / Sem direito identificado · Aguardando revisão (fila) · datas DD/MM/AAAA civis (sem `Date`), competências "Dez/2026", moeda via `formatCurrency` pt-BR. Tokens de bloqueio traduzidos na apresentação; desconhecidos preservados. Nomes internos intactos.

## P. History and Filters
Filtros oficiais do servidor (tipo, situação RECEIVED/PROVISIONED, ano) via query params + paginação infinita ("Carregar mais eventos", cursor opaco) + detalhe com bruto/imposto/líquido/quantidade/valor unitário/Data COM/pagamento/fonte/referência/revisão. Desconhecido = "—", nunca zero.

## Q. Review Queue
Presente e funcional no desktop (screenshot real): cobertura 3/47 com texto da spec §18, nota de escrita não habilitada, breakdown temporal separado (entitled 242,07 · anunciados Data COM futura 237,47 · históricos não comprovados 8.509,97 · comprovados 0,00), lista com motivos legíveis. Owner `writeEnabled=false` (botões desabilitados; backend nega). Preview/detalhe: clique não reexercitado nesta fase (NOT_PROVEN honesto em UX18; código herdado da 26E com labels traduzidos).

## R. Provider Coverage
Snapshot preservado: **3/47 PARTIAL** (PETR4, MXRF11, HGLG11), 44 sem atualização confirmada — texto explícito de que isso não significa ausência de proventos. Zero chamadas novas ao provider nesta fase.

## S. Desktop UX Refinement
Hierarquia mantida (sidebar/tema preservados); cards em grid responsivo; gráfico com altura/largura adequadas; scrollbar escura fina (`index.css`); alvos ≥44px nos botões de ação/paginação; foco visível nos meses do gráfico; correção de contenção horizontal (`main` minWidth:0/overflowX:hidden no AppLayout — itens flex não encolhem abaixo do min-content por padrão e a tabela histórica esticava a página). DOM probe Tauri a 1280×800: `docSW=1280`, nenhum elemento além da viewport (ver §W).

## T. Security and Authorization
Loopback-only e sessão local-owner preservados; nenhuma credencial nova; guard positivo de scratch intocado (código R1 sem alteração); veto ao Owner por construção (`writeEnabled=false` ao vivo; nenhuma tentativa mutável enviada); sem migration no startup/abertura (65/66 antes/depois); scan de segredos nos artefatos desta fase: `secretLeakMatches=0`; advisory histórico preservado.

## U. Financial Test Matrix
FP01–FP20: **20/20 PASS** (detalhes e evidências em `financial-test-matrix.json`). Destaques: FP02 reprodução exata do baseline histórico; FP06 mês sem cobertura; FP14 reconciliação; FP19 ISAE4; FP20 restarts com paridade.

## V. Desktop UX Test Matrix
UX01–UX30: **27 PASS, 3 NOT_PROVEN** (UX15 interação de filtros, UX18 clique no preview, UX25 modal/Esc — todos com código herdado/funcional, mas sem exercício por clique nesta fase; nada fabricado). Evidências na janela/WebView Tauri real (CDP + capturas de janela), não Chromium independente como substituto — o harness Chromium serviu apenas para medir layout durante o diagnóstico de overflow. Matriz: `desktop-ux-test-matrix.json`.

## W. Visual Evidence
`hv-logs/app-26e-hv01-r1-screenshots/`: `cdp-owner-1280-dashboard.png` (4 cards corretos), `cdp-owner-1440-chart-tooltip.png` (Jun/2026 R$ 2.839,28 Parcial 25 eventos; Nov hachurado; Dez tracejado), `cdp-owner-1440-pastdue.png` (ISAE4 ref. T1/T2/T3 + subtotal 210,72; sem-data 386,37), `cdp-owner-1440-review-queue.png` (cobertura/breakdown), `cdp-owner-1280-agenda.png`, `cdp-owner-1280-history.png` (filtros + pt-BR), `cdp-scratch-1280-dashboard.png` (banner AMBIENTE DE TESTES), `cdp-*-1440-dashboard.png`. Capturas CopyFromScreen da janela também executadas (sessão sem maximize; tamanhos físicos herdados da janela — por isso as CDP são a evidência dimensional oficial).

## X. Regressions
income foundation 8/8 (incl. novo teste da partição), coverage R2 4/4, web 26C 4/4, desktop labels/chart 3/3, architecture boundaries 7/7, desktop foundation+local-owner 31/31, typechecks (app+api) PASS, bundle guard PASS, `git diff --check` escopado PASS. Suites extensas de guard/idempotência/concorrência reutilizadas da evidência R1/26E (código correspondente intocado). Detalhes: `regression-results.json`.

## Y. Build and Runtime
Bundle API reconstruído (guard do overlay PASS), SHA-256 `9522C604…`, embutido nos runtimes candidatos. Cadeia verificada ao vivo: exe → `runtime/node.exe`+`bundle.cjs` (fallback exe-dir) → API loopback → PG 5434 (atlas_local 65 / atlas_r2_scratch 66). Os campos novos da partição temporal estavam presentes na resposta ao vivo — runtime efetivamente novo, não bundle obsoleto.

## Z. Candidate Artifacts
- Owner: `C:\Projetos\atlas-invest\release\app-26e-hv01-r1-owner-candidate\Atlas-Proventos-HV01-R1.exe` (12.171.776 bytes, SHA-256 `4ADF916A…`)
- Scratch: launcher `C:\Projetos\atlas-invest\release\app-26e-hv01-r1-scratch-candidate\Abrir-Atlas-Scratch.cmd` → `Atlas-Proventos-HV01-R1-SCRATCH.exe` (SHA-256 `F7C36CCF…`)
- Candidatos 26E anteriores preservados para rollback. Instalação oficial/atalhos intocados.

## AA. Scratch Preservation
`atlas_r2_scratch` schema 66, cluster `7705050434893272804`; tickers TESTAMB3/TESTCNF3/TESTFI2/TESTFII11/TESTNOE3/TESTREV3/TESTSTK3 presentes. Fixtures reservadas intactas: H04-A TESTFII11 (R$ 100), H05-A TESTCNF3 (conflito), H06-A TESTFII11 (past-due), **H07-A = TESTSTK3** (identidade real confirmada; TESTFI2 existe como ticker separado). Nenhuma escrita executada nesta fase.

## AB. Owner Integrity
Inicial = final: 193 / 291 / 65 / 206 / 11, FESA4 600, hashes idênticos aos de referência. `OWNER_FINANCIAL_WRITE=NOT_EXECUTED`, aprovações/rejeições/aplicações/migrations Owner = 0, novas chamadas ao provider = 0. Nenhum dado real alterado para "corrigir" apresentação.

## AC. Stable Release Preservation
Instalador 0.4.0: 44.117.123 bytes, SHA-256 `5F65368A…` — **confere** com o esperado. Instalação oficial e atalhos intocados (nenhum build NSIS executado; candidatos `--no-bundle` em diretórios separados).

## AD. Files Changed
Produção: `packages/income-engine/src/{types,aggregation}.ts` (aditivo), `apps/atlas-app/src/features/income/{types,api,hooks,labels}.ts`, `components/{ProventosSections,IncomeMonthlyChartDesktop}.tsx`, `apps/atlas-app/src/index.css`, `apps/atlas-app/src/layouts/AppLayout.tsx` (main minWidth/overflowX), artefato `apps/atlas-app/runtime/api/bundle.cjs` (+news-monitor). Testes: `tests/api/app-26b-income-foundation.test.ts` (+1), `tests/app/app-26e-hv01-r1-desktop-income.test.tsx` (novo). Scripts/artefatos HV01-R1 em `scripts/` + `hv-logs/`. Backend financeiro/motores 26B–26E: sem alteração de valores/regras.

## AE. Blocking Issues
Nenhum blocker §36 disparou. Sem duplicidade canônica comprovada, sem regressão de negação de escrita, sem runtime não provado.

## AF. Non-Blocking Debts
1. UX15/UX18/UX25 marcados NOT_PROVEN (interações não clicadas nesta fase; código presente e herdado da 26E).
2. Motivos de bloqueio desconhecidos são preservados crus (por design, nunca inventar tradução).
3. Substância econômica dos tranches ISAE4 vs lotes do custodiante não é demonstrável com os dados locais (veredito A por linhas de fonte; sem ação).
4. Cobertura do provider segue 3/47 (INSUFFICIENT) — ampliação é fase separada autorizada.
5. Aceitação humana pendente (controla a próxima fase).

## AG. Required Answers
1. **Não.** A 26E desktop não reutilizou integralmente a 26C; criou implementação paralela simplificada (mesmos APIs/motor).
2. **Sim**, visual/apresentação (não um segundo motor financeiro): DTO truncado, cards sem qualidade, gráfico mínimo, agenda mesclada, histórico reduzido.
3. Rolagem da janela TTM: em 19/12/2026 a janela 2026-01..2026-12 exclui Dez/2025 (4315.38) que entrava na referência 30/11/2026.
4. **Temporalmente legítimo** (correto na referência corrente).
5. Na referência histórica (2026-11-30): **R$ 20.259,73** (reproduzido ao vivo).
6. Na referência atual (2026-12-19): **R$ 15.944,35**.
7. **Sim.** YTD Jan–Dez/2026 conhecido = 15944.35 (209 eventos; Nov/Dez sem cobertura conhecida, qualidade preservada).
8. O guard de qualidade da web foi perdido na porta desktop: DTO sem `currentMonth`/contadores, `StatCard` renderizava o `"0"` do backend sem checar `INSUFFICIENT_DATA`.
9. **Não** — Dez/2026 `INSUFFICIENT_DATA` (0 recebidos conhecidos, 6 provisionados 345.53).
10. **Sim**, agora: insuficiente = "Dados insuficientes"; zero-real completo = tick/R$ 0,00; parcial = valor + selo Parcial.
11. **Sim**, fail-closed (MoM/YoY `comparable=false`, sem %).
12. **Sim**, integral após a correção (mesma referência/portfolio/moeda; screenshots CDP vs captura API).
13. **Sim** (barras agrupadas recebido × provisionado).
14. **Sim** (eixo R$ dinâmico).
15. **Sim** (inspector com valores exatos; screenshot Jun/2026).
16. **Sim** (hachura sem cobertura, ponto em parcial, tick em zero-real).
17. **Sim** (Jan–Dez pt-BR; competência nos detalhes).
18. **Sim** (grupo "Recebimentos não confirmados", subtotal servidor).
19. **Não.** Nada foi marcado recebido automaticamente; PAYABLE permanece PAYABLE.
20. **A — eventos de fonte distintos legítimos** (3 linhas do PDF XP, tranches T1/T2/T3, IDX1–3).
21. Source references/externalIds distintos por linha; sufixo tranche determinístico do importador; padrão idêntico em créditos B3 pagos; validação humana 26B-R1/HV01 dos tranches ISAE4.
22. **Não comprovada.**
23. **Sim, havia** (linhas indistinguíveis) — corrigida com ref. da fonte + detalhe.
24. Nenhum impacto comprovado; hipotético se duplicasse: R$ 113,36 (não removido; sem evidência).
25. **Sim** (1011.92 + 210.72 + 386.37 = 1609.01; API e SQL concordam).
26. Futuros 16/R$ 1.011,92 · vencidos não confirmados 4/R$ 210,72 · sem data 5/R$ 386,37.
27. **Sim.** 28. **Sim.** 29. **Sim** (DD/MM/AAAA, MM/AAAA).
30. **Sim** (291 eventos canônicos no histórico paginado; filtros oficiais).
31. **Funcionais por contrato** (tipo/situação/ano via API); clique não reexercitado (UX15 NOT_PROVEN).
32. **Sim** (origem + referência + detalhe completo).
33. **Sim** (screenshot da fila na janela real).
34. **Sim** (Owner `writeEnabled=false`; preview somente-leitura por construção).
35. **Sim** (3/47 + texto §18).
36. **Sim** (breakdown separado; fora do receivable canônico).
37. **Não** (zero chamadas novas).
38. **Sim** (sessão local-owner, sem login/senha/terminal/navegador).
39. **Sim** (Ctrl+6 usado nas sessões reais).
40. **Sim**, intacto (código do guard sem alteração; Owner negado ao vivo).
41. **Sim**, schema 65.
42. **Não** (65 owner / 66 scratch antes e depois).
43. **Não** (zero escritas financeiras reais; contagens idênticas).
44. **Sim**, íntegro (193/291/65/206/11, hashes idênticos).
45. **Sim** (H04–H07 presentes; H07-A = TESTSTK3 confirmado).
46. **FP01–FP20: 20/20 PASS.**
47. **UX01–UX30: 27 PASS, 3 NOT_PROVEN** (UX15, UX18, UX25).
48. CDP Page.captureScreenshot + DOM probe no **WebView2 do Tauri real** (1280×800/1440×900, hover/clique no gráfico, scrolls) e capturas CopyFromScreen da janela do candidato (sem maximize Win32 nas finais). Chromium independente foi usado só para diagnosticar layout, não como evidência de execução.
49. `C:\Projetos\atlas-invest\release\app-26e-hv01-r1-owner-candidate\Atlas-Proventos-HV01-R1.exe`
50. `C:\Projetos\atlas-invest\release\app-26e-hv01-r1-scratch-candidate\Abrir-Atlas-Scratch.cmd`
51. **Sim**, intacta. 52. **Sim**, intacto (hash confere).
53. **Não.** 54. **Não.** 55. Restam apenas os NOT_PROVEN de interação (UX15/18/25) — sem limitação visual material conhecida.
56. **Sim** — nova versão pronta para inspeção pessoal.
57. **NO.** 58. **NO.** 59. **NO.**
60. Abrir o novo candidato Owner, conferir cards/gráfico/agenda/histórico/fila, executar as fixtures scratch reservadas (H04-A→230, H07-A rejeição sem impacto) e reportar problemas/sugestões. Sem comandos técnicos, sem senha nova.

## AH. Final Verdicts
Emitidos (com evidência): `APP_26E_HV01_R1_DESKTOP_INTEGRATION_ROOT_CAUSE_IDENTIFIED`, `APP_26E_HV01_R1_TTM_RECONCILIATION_COMPLETE`, `APP_26E_HV01_R1_CANONICAL_FINANCIAL_PARITY_VALIDATED`, `APP_26E_HV01_R1_DATA_QUALITY_SEMANTICS_VALIDATED`, `APP_26E_HV01_R1_MONTHLY_CHART_REFINEMENT_COMPLETE`, `APP_26E_HV01_R1_PAYMENT_AGENDA_RECONCILED`, `APP_26E_HV01_R1_ISAE4_INVESTIGATION_COMPLETE`, `APP_26E_HV01_R1_RECEIVABLE_RECONCILIATION_COMPLETE`, `APP_26E_HV01_R1_PTBR_LOCALIZATION_COMPLETE`, `APP_26E_HV01_R1_DESKTOP_UX_REFINEMENT_COMPLETE`, `APP_26E_HV01_R1_OWNER_WRITE_DENIAL_PRESERVED`, `APP_26E_HV01_R1_OWNER_INTEGRITY_PRESERVED`, `APP_26E_HV01_R1_STABLE_INSTALLATION_PRESERVED`, `APP_26E_HV01_R1_UPDATED_DESKTOP_CANDIDATE_READY`. Classificação final: `APP_26E_HV01_R1_DESKTOP_INCOME_FINANCIAL_PARITY_AND_UX_REFINEMENT_COMPLETE` · `APP_26E_HV01_R1_UPDATED_DESKTOP_CANDIDATE_READY_FOR_HUMAN_REVALIDATION` · `APP_26E_HV01_READY_TO_RESUME`. **Não** emitidos: `APP_26E_HUMAN_VALIDATED`, `APP_26D_R2_HUMAN_VALIDATED`, `NEW_STABLE_RELEASE_READY`.

## AI. Human Homologation Instructions
1. Abra `release\app-26e-hv01-r1-owner-candidate\Atlas-Proventos-HV01-R1.exe` (duplo clique; sem login). Aba **Proventos** (ou Ctrl+6), Carteira Principal.
2. Confira: mês = "Dados insuficientes" · A receber R$ 1.609,01 · ano/TTM R$ 15.944,35 (TTM janela Jan–Dez/2026 — o baseline 20.259,73 era a janela até Nov/2026, com Dez/2025).
3. Gráfico: passe o mouse/teclado nos meses (de Nov hachurado a Dez tracejado); expanda "Ver dados de 2026 em tabela".
4. Agenda: futuros a partir de 21/12/2026; ISAE4×3 em "Recebimentos não confirmados" com ref. T1/T2/T3; sem-data no fim.
5. Histórico: teste os filtros e clique numa linha (proveniência).
6. Fila de revisão: cobertura 3/47 e breakdown separados; botões de escrita desabilitados no Owner (esperado).
7. Scratch: `Abrir-Atlas-Scratch.cmd` (banner de testes) → H04-A (esperado 130→230), H05-A conflito, H06-A past-due, H07-A rejeição sem impacto.
8. Reporte problemas/sugestões (ou aprove). Nada técnico é exigido do proprietário.

STOP — aguardando a nova homologação pessoal.
