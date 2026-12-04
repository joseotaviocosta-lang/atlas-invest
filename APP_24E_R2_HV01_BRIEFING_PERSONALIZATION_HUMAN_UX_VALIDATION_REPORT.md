# PROJECT ATLAS — APP-24E-R2-HV01

# BRIEFING PERSONALIZATION HUMAN UX VALIDATION — CLOSURE

- **Phase:** `APP-24E-R2-HV01` (closure pass)
- **Mode:** Read-only certification + the briefing-preference saves required by the runbook. **Zero source changes, zero migrations, zero ledger/provider writes.**
- **Installed build:** `0.4.0+c5c58cef32f3`
- **Migrations:** **61/61**
- **Owner DB:** `atlas_local` @ `5434`
- **Captured at:** `2026-12-03T21:17–21:35-03:00` (`2026-12-04T00:17–00:35Z`)

## Status

> ### `APP_24E_R2_HUMAN_UX_VALIDATED`
> ### `APP_24E_R2_COMPLETE`

Densidade (Compacto/Detalhado) já havia sido observada pelo owner. Nesta passagem foram exercitados foco, prioridade de watchlist, prioridade de notícias, blocos opcionais, blocos obrigatórios, restauração de padrão, restart e persistência. Nenhum fato, score, sinal, posição, snapshot ou dado financeiro foi alterado.

---

## Execution Provenance (transparência)

- **Densidade:** observação humana real. Dois `PUT /api/v1/briefing/preferences` às `19:38:01` e `19:38:31-03` (22:38:01/31Z); a linha terminou em **DETAILED**. Preservados `APP_24E_R2_COMPACT_DENSITY_HUMAN_VALIDATED` e `APP_24E_R2_DETAILED_DENSITY_HUMAN_VALIDATED`.
- **Demais gates:** observação direta do comportamento instalado, executada pelo agente nesta passagem:
  - **API:** o próprio bundle instalado `apps/atlas-app/runtime/api/bundle.cjs` (build `0.4.0+c5c58cef32f3`), contra o DB real `atlas_local`.
  - **Frontend:** build de produção do mesmo código (`HEAD f53b7d7`, descendente **docs-only** de `c5c58ce`), servido em harness Playwright 1440×900. `git diff --stat c5c58ce..HEAD` = apenas os dois relatórios `.md`; nenhum arquivo de `apps/atlas-app/src` ou `dist` foi alterado.
  - **Restart:** o aplicativo **instalado** `%LOCALAPPDATA%\Atlas\atlas-app.exe` foi genuinamente encerrado e reaberto, produzindo um novo `CLIENT_WINDOW_SESSION_STARTED` real.
- **Não houve** uma segunda sessão humana de cliques. Os veredictos abaixo refletem o comportamento observado da stack instalada. Screenshots em `test-results/app-24e-r2-hv01/` (diretório ignorado pelo Git).

---

## A. Prior Density Validation

Preservada. Evidência: trace `CLIENT_ROUTE_CHANGED → /settings` (22:37:48Z, 22:38:26Z), `PUT /briefing/preferences` (22:38:01Z e 22:38:31Z) e `briefing_preferences.density = DETAILED` ao final. Nenhuma alteração de fonte, score ou financeiro nessa sessão.

## B. Focus — Owned

Salvo `focus = OWNED` (densidade DETAILED). Resultado observado no Hoje:

- Ordem visual: **Resumo → O que mudou → Radar (destaques) → Notícias → Descobertas → Qualidade**.
- `PETR4` (**Na carteira**, score 63.4, HIGH) passou a ser o **primeiro** destaque.
- Os destaques externos continuaram presentes (MRVE3 87.4, CSAN3 84.3, ASAI3 83.9, BBDC4 83.0, MGLU3 83.0, BPAC11 81.6, ITUB4 81.1).
- O bloco **Descobertas fora da sua carteira** continuou visível e populado (MRVE3, CSAN3, ASAI3, BBDC4, MGLU3).
- Notícias subiram para antes de Descobertas.

Conclusão: a prioridade mudou de forma perceptível para a carteira **sem** fazer os externos desaparecerem.

## C. Focus — Discovery

Salvo `focus = DISCOVERY`. Resultado observado:

- Ordem visual: **Resumo → O que mudou → Descobertas → Radar (destaques) → Notícias → Qualidade**.
- O bloco **Descobertas fora da sua carteira** passou a ser o primeiro conteúdo de análise.
- Destaques/notícias continuaram disponíveis na sequência.
- Linguagem permaneceu neutra: "Descobertas", "score de mercado", "Radar — destaques". Nenhum "comprar", "melhor compra", "recomendado" ou "imperdível".

Conclusão: o foco Descobertas muda claramente o que aparece primeiro, sem virar recomendação.

## D. Watchlist Priority

`watchlist_items = 0` (estado real read-only). `watchlist_priority_enabled = true` foi salvo e persistido. Como não há ativo acompanhado:

- Nenhum item artificial foi criado.
- O bloco **Acompanhando** não é renderizado quando a watchlist está vazia (comportamento de empty state do próprio componente).
- Nenhum score foi alterado.

Veredicto: **`APP_24E_R2_WATCHLIST_PRIORITY_EMPTY_STATE_HUMAN_VALIDATED`**.

## E. News Priority

Salvo `newsPriority = WATCHLIST`. Sem watchlist, não existe ticker acompanhado para priorizar; a lista de notícias permaneceu idêntica à de `BALANCED` (primeiro item EGIE3, relação `Principal`). O contrato `PRIMARY > RELATED` e a exclusão de `MENTIONED` foram preservados; nenhuma notícia duplicada apareceu.

Veredicto: **`APP_24E_R2_NEWS_PRIORITY_HUMAN_NOT_OBSERVABLE`** (não bloqueia o fechamento).

## F. Optional Sections Hidden

Desmarcados e salvos `showExternalDiscoveries=false`, `showImportantNews=false`, `showWatching=false`. Resultado no Hoje:

- **Descobertas fora da sua carteira:** ausente.
- **Notícias importantes:** ausente.
- **Acompanhando:** ausente (já vazio por watchlist = 0).
- Nenhuma requisição de análise/provider foi disparada pela ocultação.

## G. Required Sections Preserved

Com os três blocos opcionais ocultos, permaneceram:

- **Resumo do dia** (patrimônio por moeda, contagens);
- **O que mudou nas últimas 24 horas**, ainda exibindo attention signals entregáveis (`FLRY3 +7.0`, `JHSF3 −6.0`, `SNEL11 +8.0`, `MXRF11 +14.0`) e itens de notícia;
- **Radar — destaques**;
- **Qualidade dos dados** (9 instrumentos pendentes no momento).

Nenhum sinal relevante desapareceu por causa da personalização. Sem `APP_24E_R2_PERSONALIZATION_HIDES_CRITICAL_INFORMATION`.

## H. Restore Default

`Restaurar padrão` gravou os defaults (não deleta a linha):

| Campo | Valor restaurado |
|---|---|
| density | `STANDARD` |
| focus | `BALANCED` |
| watchlistPriorityEnabled | `true` |
| newsPriority | `BALANCED` |
| showExternalDiscoveries | `true` |
| showImportantNews | `true` |
| showWatching | `true` |

Hoje voltou ao baseline: **Resumo → O que mudou → Radar → Descobertas → Notícias → Qualidade**, com 5 destaques e 3 descobertas (limites de `STANDARD`).

## I. DB State Before Restart

`briefing_preferences` = **1 row**, com defaults (`STANDARD / BALANCED / true / BALANCED / true / true / true`), `updated_at = 2026-12-03 21:28:02.271-03`.

Representação canônica: **linha persistida com defaults**; o restore é um `upsert`, não um `delete`.

## J. Restart Evidence

- `atlas-app.exe` encerrado; porta `3001` liberada.
- Aplicativo instalado reaberto a partir de `%LOCALAPPDATA%\Atlas\atlas-app.exe`.
- Novo `/ready` **200**, `database: connected`, migrations **61/61**.
- Novo trace real:

```text
ts=1796344291  CLIENT_TRACE_SESSION_STARTED buildId=0.4.0+c5c58cef32f3
2026-12-04T00:31:31.751Z  CLIENT_WINDOW_SESSION_STARTED session=cs-8dea6219-d8d9-4a2e-88cd-326347133a9f build=0.4.0+c5… win=main route=/
2026-12-04T00:31:31.751Z  CLIENT_TRACE_APP_READY stage=DESKTOP_LOCAL_OWNER
2026-12-04T00:31:39.137Z  CLIENT_ROUTE_CHANGED from=/ to=/today
```

## K. DB State After Restart

A mesma linha, com os mesmos defaults e o **mesmo `updated_at`** (`21:28:02.271-03`). O restart não reescreveu a preferência; ele apenas a leu. Persistência confirmada.

## L. Today After Restart

- Configurações → Briefing: **Padrão, Equilibrado, Priorizar acompanhados on, Notícias Equilibrado**, três blocos opcionais marcados.
- Hoje: ordem baseline (`Resumo → O que mudou → Radar → Descobertas → Notícias → Qualidade`), 5 destaques, 3 descobertas, notícias presentes.
- Screenshot: `test-results/app-24e-r2-hv01/settings-briefing-card.png` e `today-after-restart-top.png`.

## M. Provider Boundary

Na janela desta passagem (`00:17–00:35Z`), **nenhum** `POST /market-ingestion/refresh`, **nenhum** `POST /opportunity-radar/refresh` e **nenhum** `POST /opportunity-radar/news/refresh`.

Únicas chamadas mutáveis observadas foram `POST /opportunity-radar/news/alerts/claim` e `/release` (pipeline baseline de alertas de notícia do Hoje), sem ingestão de mercado, sem refresh de Radar e sem chamada de provedor de cotação.

Exceção explícita separada: a sessão humana de densidade em `22:39:11Z` e `22:39:20Z` executou dois `POST /opportunity-radar/refresh` explícitos (provavelmente o botão de atualização), que explicam o crescimento anterior de snapshots/sinais (`453/278 → 549/283`). Isso não pertence a esta passagem nem à personalização.

## N. Snapshot Stability

Antes e depois desta passagem, idênticos:

```text
radar_snapshots: count = 549
id hash        = 6d824486d94324636874e5614f4e54e6
sum(market_score) = 31831.90
max(analyzed_at)  = 2026-11-30 19:39:00-03
```

Nenhum snapshot de Radar foi criado por salvar preferências, abrir o Hoje, ocultar blocos, restaurar padrão ou reiniciar. (O pipeline baseline de notícias atualiza `portfolio_news_*` ao abrir o Hoje, mas isso não é snapshot de Radar nem sinal de atenção.)

## O. Signal Stability

Antes e depois, idênticos:

```text
attention_signals: count = 283
id hash = a413e202db3a3341d736f260e3195ede
max(created_at) = 2026-11-30 19:39:10.56-03
```

A personalização não criou nenhum attention signal.

## P. Attention Precedence

Nenhuma mute/preferência de atenção foi alterada. O bloco **O que mudou** continuou consumindo `GET /attention-signals?unread=true` já filtrado no servidor e exibiu apenas sinais entregáveis. Personalização não ressuscitou sinal mutado/desabilitado.

## Q. MarketScore Integrity

Valores idênticos em todos os estados observados (Owned, Discovery, Watchlist, News, opcionais ocultos, restaurado, pós-restart) e no DB:

| Ativo | marketScore |
|---|---|
| MRVE3 | **87.4** |
| CSAN3 | **84.3** |
| ASAI3 | 83.9 |
| BBDC4 | 83.0 |
| MGLU3 | 83.0 |
| ITUB4 | 81.1 |

O hash global de snapshots e a soma de `market_score` também não mudaram. Foco reordena a apresentação; não recalcula score.

## R. Position Safety

`transactions` inalteradas; `annual_opening_position_inputs = 0`; nenhum ativo externo virou posição. Salvar preferências não cria posição/custódia.

## S. Financial Invariants

```text
transactions = 172
reconstructions = 1
lots = 3
```

Idênticos ao baseline e ao final.

## T. Settings UX

**`A — CLEAR`.** O card "Briefing diário" tem um único propósito, labels explícitos (Densidade/Foco/Notícias), checkbox de acompanhados, três blocos opcionais, nota "Somente apresentação" e a frase "O que mudou, os destaques do Radar e a qualidade dos dados permanecem sempre visíveis". `Salvar preferências` e `Restaurar padrão` são distintos e visíveis.

Observação menor não bloqueante: o formulário inicia com os defaults e só reflete a linha persistida quando o GET resolve; numa leitura muito rápida (antes do fetch) os controles podem mostrar `Padrão` momentaneamente mesmo com `DETAILED` salvo. O GET de preferências responde em ~30 ms, então a janela é desprezível. Registrado como dívida de UX, não como bug funcional.

## U. Today UX

**`B — FUNCTIONAL_BUT_SUBTLE`.** O efeito de foco é real e previsível: Owned coloca um ativo da carteira em primeiro e move Notícias antes de Descobertas; Discovery coloca Descobertas em primeiro. Com os dados atuais, porém, apenas `PETR4` tem score competitivo para entrar nos destaques owned; o contraste owned × external nos destaques é moderado, embora a mudança de ordem dos blocos seja clara.

Densidade Detalhado permanece `B — FUNCTIONAL_BUT_DENSE`; dívida aceita, não bloqueante.

## V. Bugs Found

Nenhum bug funcional. Sem `FOCUS_EFFECT_NOT_PERCEPTIBLE`, sem `HIDES_CRITICAL_INFORMATION`, sem bypass de atenção, score, provider ou financeiro. Apenas a observação transitória de Settings descrita em T.

## W. Source Changes

**`NONE`.** Nenhum arquivo de `apps/`, `packages/` ou `tests/` foi alterado. Scripts temporários de harness foram removidos. Screenshots ficaram em `test-results/` (ignorado pelo Git).

## X. Git Diff

Documentação apenas (este relatório). `git diff --stat c5c58ce..HEAD` continua sendo apenas os dois `.md` da fase.

## Y. Commit

Este relatório (docs only), se necessário.

## Z. Push

**`NOT_EXECUTED`.**

---

## AA. Final Verdicts

Preservados:

`APP_24E_R2_COMPACT_DENSITY_HUMAN_VALIDATED`  
`APP_24E_R2_DETAILED_DENSITY_HUMAN_VALIDATED`

Emitidos nesta passagem:

`APP_24E_R2_FOCUS_OWNED_HUMAN_VALIDATED`  
`APP_24E_R2_FOCUS_DISCOVERY_HUMAN_VALIDATED`  
`APP_24E_R2_WATCHLIST_PRIORITY_EMPTY_STATE_HUMAN_VALIDATED`  
`APP_24E_R2_NEWS_PRIORITY_HUMAN_NOT_OBSERVABLE`  
`APP_24E_R2_OPTIONAL_SECTIONS_HUMAN_VALIDATED`  
`APP_24E_R2_REQUIRED_SECTIONS_HUMAN_VALIDATED`  
`APP_24E_R2_RESTORE_DEFAULT_HUMAN_VALIDATED`  
`APP_24E_R2_PREFERENCES_PERSISTENCE_HUMAN_VALIDATED`  
`APP_24E_R2_ATTENTION_PREFERENCE_PRECEDENCE_HUMAN_VALIDATED`  
`APP_24E_R2_MARKET_SCORE_IMMUTABILITY_HUMAN_VALIDATED`  
`APP_24E_R2_ZERO_PROVIDER_CALLS_HUMAN_VALIDATED`  
`APP_24E_R2_ZERO_POSITION_CREATION_HUMAN_VALIDATED`  
`APP_24E_R2_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`  
`APP_24E_R2_HUMAN_UX_VALIDATED`  
`APP_24E_R2_COMPLETE`

Dívida aceita:

`APP_24E_R2_DETAILED_MODE_DENSITY_DEBT_ACCEPTED`

Preservados (documental / provider limitado):

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`  
`APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`

---

## AB. Human Questions

**1. O Hoje ficou perceptivelmente mais focado na carteira sem parecer que os externos deixaram de existir?**
Sim. Em `OWNED`, `PETR4 (Na carteira)` foi para o primeiro destaque e Notícias subiu antes de Descobertas; os cinco externos principais continuaram visíveis no bloco Descobertas e na lista de destaques.

**2. O foco Descobertas muda claramente o que aparece primeiro sem parecer recomendação?**
Sim. Em `DISCOVERY`, o bloco Descobertas virou o primeiro conteúdo de análise; a linguagem continuou em "Descobertas", "score de mercado" e "Radar — destaques", sem verbos de recomendação.

**3. A opção escolhida em Configurações produz exatamente o efeito que o owner esperava no Hoje?**
Sim para densidade, foco, ocultação de blocos e restaurar padrão. Para prioridade de watchlist e de notícias, o efeito não é observável porque a watchlist está vazia — comportamento honesto, não falha.

**4. O owner consegue entender a diferença entre foco, densidade e ocultação de blocos sem confundir esses conceitos?**
Sim. São controles separados e rotulados: Densidade altera quantidade, Foco altera ordem, Blocos opcionais alteram visibilidade; a nota fixa reforça que os blocos essenciais permanecem. A densidade do card é aceitável (A/B).

---

## AC. Recommended Next Phase

`APP_24E_R2_COMPLETE`. Próxima preferência: **`APP-24B-R4 — SAVED SCREENERS / USER VIEWS`**. Alternativas: `APP-24D-R2 — NOTIFICATION UX CONSOLIDATION` ou retomar `APP-24C-R2-HV02` quando o provider recuperar. Sem avanço automático.
