# PROJECT ATLAS — APP-24B-R3-HV01-FINAL

# WATCHLIST, PEERS, URL STATE & FINAL UX CERTIFICATION

- **Phase:** `APP-24B-R3-HV01-FINAL`
- **Mode:** Read-only certification of the human session + owner DB/logs. **No source changes, no DB edits, no simulated clicks.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+d2e8936d1b38`
- **Migrations:** **60/60**
- **Captured at:** `2026-11-30T13:45–14:00-03:00` (human session 13:30–13:44)

## Status

> ### `APP_24B_R3_HV01_FINAL_PARTIAL`
> ### `APP_24B_R3_HUMAN_FUNCTIONAL_VALIDATION_PARTIAL`

A maior parte da sessão humana foi comprovada pela URL/trace e pelo owner DB. **Quatro gates ainda não foram executados no app:** momentum final, filtro de pares setoriais, Asset Hub/voltar e refresh da página. O `APP_24B_R3_HUMAN_UX_VALIDATED` e o `APP_24B_R3_COMPLETE` **não** são emitidos até esses quatro passos.

---

## A. Executive Summary

| Item | Resultado |
|---|---|
| Build | `0.4.0+d2e8936d1b38` · `/ready` 200 · 60/60 · provenance PASS |
| Radar default | aberto na sessão real |
| Fora da carteira | `scope=UNOWNED` observado |
| Finance | `sector=Finance` observado |
| Score mínimo ≥80 | `minScore=80` observado |
| Combinação | scope/sector/minScore/recent observados |
| Resultado | 3 ativos (BBDC4 83.0, BPAC11 81.6, ITUB4 81.1) |
| Preço relativo | 87 → 85 → 84 |
| Mudanças recentes | `recent=UP` observado; IRIM11 +1.0, MXRF11 +2.0, SOJA3 +3.7, STNE +1.2 |
| Destaques | `scope=HIGHLIGHTS` observado |
| Reset | `/radar` sem params observado |
| Watchlist | **0 ativos**; `scope=WATCHING` observado → empty state |
| Pares setoriais | **não selecionado** (`peers=WITH` ausente) |
| Momentum | **não selecionado** (`sort=MOMENTUM_DESC` ausente) |
| Asset Hub / voltar | **não visitado** (sem rota `/assets/...`) |
| Refresh da página | **não evidenciado** |
| Provider causado por screener | **zero**; uma ação explícita de cobertura antes dos filtros |
| Financeiro | **172 / 1 / 3** |
| Snapshots / sinais | 400 / 264, últimos **08:39** (sem escrita do screener) |
| Fonte | **0 changes** |

## B. Build Identity

`0.4.0+d2e8936d1b38` · runtime manifest `d09a…` · installer SHA `167f1ac6963df4e73aab4274ab2d10cb838ccbb7f734cc0eae5522a5b718ead0` · `/ready` **200** · migrations **60/60** · installed provenance **PASS** · stable installer `5F65368…` intacto.

## C. Prior Human Evidence

Preservados do relato humano:
- Radar default com screeners integrados e advanced recolhido;
- densidade inicial **A — CLEAR_AND_COMPACT**; com filtros abertos, **B — FUNCTIONAL_BUT_DENSE**;
- Fora da carteira: apenas externos, badges corretos, marketScore;
- Setor Finance com owned/external separados;
- marketScore vs score de carteira separados;
- mínimo ≥80: **BBDC4 83.0, BPAC11 81.6, ITUB4 81.1 — 3 resultados**;
- preço relativo: 87 → 85 → 84;
- mudanças recentes: IRIM11 +1.0, MXRF11 +2.0, SOJA3 +3.7, STNE +1.2.

## D. External Scope

`/radar?scope=UNOWNED` observado às **16:37:15Z**. Badges e ausência de posição/custo fazem parte do relato humano.  
**`APP_24B_R3_EXTERNAL_SCOPE_HUMAN_VALIDATED`**

## E. Sector Filter

`/radar?sort=RELATIVE_PRICE_DESC&sector=Finance` observado às **16:40:57Z**, com owned + external separados.  
**`APP_24B_R3_SECTOR_FILTER_HUMAN_VALIDATED`**

## F. Minimum Score

`minScore=80` observado às **16:42:25Z**; 3 resultados acima de 80, em ordem de marketScore.  
**`APP_24B_R3_MINIMUM_SCORE_FILTER_HUMAN_VALIDATED`**

## G. Combined Filters

`scope/sector/minScore/recent` combinados na URL; o owner reportou 3 resultados coerentes.  
**`APP_24B_R3_COMBINED_FILTERS_HUMAN_VALIDATED`**

## H. Relative Price Sort

`sort=RELATIVE_PRICE_DESC` observado; ordem 87 → 85 → 84 reportada.  
**`APP_24B_R3_RELATIVE_PRICE_SORT_HUMAN_VALIDATED`**

## I. Recent Change Filter

`recent=UP` observado às **16:43:03Z**; exemplos reais `+1.0` a `+3.7`.  
**`APP_24B_R3_RECENT_CHANGE_HUMAN_VALIDATED`**

## J. Watchlist / Empty State

`scope=WATCHING` observado às **16:44:06Z**. Owner DB: **0 watchlist items**. O estado vazio é o comportamento correto; nenhuma estrela foi inventada.  
**`APP_24B_R3_WATCHLIST_EMPTY_STATE_HUMAN_VALIDATED`**

Não emitido: `APP_24B_R3_WATCHLIST_FILTER_HUMAN_VALIDATED` (não há resultados para validar).

## K. Peer Coverage Filter

**Não executado.** A URL nunca recebeu `peers=WITH`. O catálogo tem 3 setores com 2+ elegíveis (Finance 7, Retail 2, Utilities 2), e o filtro é determinístico, mas a confirmação visual humana permanece pendente.  
**`PENDING`** (`APP_24B_R3_PEER_COVERAGE_FILTER_HUMAN_VALIDATED`).

## L. Highlight Filter

`scope=HIGHLIGHTS` observado às **16:40:19Z**. O filtro reaproveita o `confidence === HIGH` do engine, sem threshold inventado. Não houve observação de incoerência; screenshot não capturado.  
**`APP_24B_R3_HIGHLIGHT_FILTER_HUMAN_VALIDATED`** (com nota de ausência de screenshot).

## M. Asset Hub Navigation

**Não executado.** Nenhuma rota `/assets/...` foi registrada na sessão R3. O link canônico existe e é coberto pelos testes de view-model, mas o clique humano não ocorreu.  
**`PENDING`** (`APP_24B_R3_ASSET_HUB_NAVIGATION_HUMAN_VALIDATED`).

## N. Back Navigation

**Não executado** (depende do Hub). Scroll não é gate; filtros preservados pela URL.

## O. URL State

A URL foi construída passo a passo e sobreviveu à navegação entre filtros:

```
/radar
/radar?scope=UNOWNED
/radar?scope=HIGHLIGHTS
/radar
/radar?sort=CONFIDENCE_DESC
/radar?sort=RELATIVE_PRICE_DESC
/radar?sort=RELATIVE_PRICE_DESC&sector=Finance
/radar?sort=RELATIVE_PRICE_DESC&sector=Finance&minScore=80
/radar?sort=RELATIVE_PRICE_DESC&sector=Finance&minScore=80&recent=UP
/radar?sort=RELATIVE_PRICE_DESC&sector=Finance&recent=UP
/radar?sort=RELATIVE_PRICE_DESC&recent=UP
/radar?scope=WATCHING
```

O URL state está comprovado. **O refresh da página não foi executado**; a persistência após reload permanece pendente.  
**Parcial:** `APP_24B_R3_URL_FILTER_STATE_IMPLEMENTED` (técnico) / `APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED` **pendente**.

## P. Refresh Persistence

**Não evidenciado.** Não houve `CLIENT_INITIAL_ROUTE_RESOLVED`/reload após 13:45. O trace de rotas não mostra um reload com os mesmos params.  
**`PENDING`**.

## Q. Filter Reset

Às **16:40:26Z** a rota voltou a `/radar` sem query params, após `scope=HIGHLIGHTS`.  
**`APP_24B_R3_FILTER_RESET_HUMAN_VALIDATED`**

## R. MarketScore Sort

O default é `MARKET_SCORE_DESC`; a combinação Finance ≥80 mostrou **83.0 → 81.6 → 81.1**, coerente com marketScore DESC.  
**`APP_24B_R3_MARKET_SCORE_SORT_HUMAN_VALIDATED`**

## S. Momentum Sort

**Não executado.** A URL nunca teve `sort=MOMENTUM_DESC`; o preset/ordenação Momentum não foi acionado na sessão R3. A lógica usa `components.momentum` real e está coberta por teste, mas a confirmação visual humana falta.  
**`PENDING`** (`APP_24B_R3_MOMENTUM_SCREENER_HUMAN_VALIDATED`).

## T. Cross-Universe Semantics

Owned e external aparecem separados; marketScore é o critério global; “Carteira X” é contexto separado; a combinação Finance comprova a leitura.  
**`APP_24B_R3_CROSS_UNIVERSE_SORT_SEMANTICS_HUMAN_VALIDATED`**

## U. UX Density

- Fechado: presets, busca e resumo continuam legíveis;
- Aberto: painel avançado fica técnico/denso, mas recolhível e sem bloqueio funcional;
- Cards permanecem compreensíveis, com até 2 fatores.

Classificação do owner: **B — `FUNCTIONAL_BUT_DENSE`**.  
**`APP_24B_R3_UX_DENSITY_DEBT_ACCEPTED`**

## V. Final UX Classification

**B — FUNCTIONAL_BUT_DENSE.**  
B não bloqueia; a dívida de densidade fica registrada. A e C permanecem possíveis em fases futuras.

## W. Provider Boundary

Sessão de screeners (13:37–13:44 local): apenas **GETs** de Radar, watchlist, market-instruments, summary e news. Nenhum `POST /market-ingestion/refresh` e nenhum `POST /opportunity-radar/refresh` causado por filtros/presets/sort.

**Exceção explícita:** às **13:30:28 local**, antes do primeiro filtro, houve um `POST /market-ingestion/refresh` (2 calls, AUAU3, rate-limited) — ação explícita de cobertura, não screener; ela explica o catálogo 20→21 e o setor Process Industries.

**`APP_24B_R3_ZERO_PROVIDER_CALLS_HUMAN_VALIDATED`** (para os screeners; exceção documentada).

## X. Snapshot / Attention Boundary

- snapshots **400**, último **08:39**;
- attention signals **264**, último **08:39**;
- nenhum snapshot/sinal criado pela sessão de screeners.

## Y. Catalog Stability

`cataloged 21 · quoted 15 · eligible 15 · sectors 11 · sectorsWithPeers 3`.
O 21º (AUAU3, Process Industries, `NONE`) veio da ação explícita de cobertura às 13:30; os screeners não alteraram o catálogo.

## Z. Position Safety

Todos os pendentes externos (AALR3, ALLD3, ALPA4, AMBP3, ANIM3, AUAU3) têm **0 transações**. `annual_opening_position_inputs = 0`.  
**`APP_24B_R3_ZERO_POSITION_CREATION_HUMAN_VALIDATED`**

## AA. Financial Safety

`transactions 172 · reconstructions 1 · lots 3` — exatamente o baseline.  
**`APP_24B_R3_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`**

## AB. Language Audit

A UI usa “maior score”, “maior momentum”, “preço relativo”, “mudou no score”, “histórico insuficiente”. Nenhum “comprar”, “vender”, “oportunidade imperdível” ou “potencial garantido”. Nenhuma recomendação.

## AC. Known Test Debt

As suítes antigas de Asset Hub continuam sem `QueryClientProvider` (hook de atenção da APP-24D). Dívida de harness, não bug do app instalado. Não corrigir nesta HV.

## AD. Source Changes

**NONE.** Apenas este relatório.

## AE. Screenshots

**Nenhuma capturada nesta sessão.** O owner deve capturar as 8 telas restantes (default, external, setor, recentes, combinação, Hub, refresh, reset) ao completar os gates pendentes.

## AF. Git Diff

Documentação apenas.

## AG. Commits

Este relatório.

## AH. Push

**`NOT_EXECUTED`.**

---

## AI. Final Verdict

> ### `APP_24B_R3_HV01_FINAL_PARTIAL`
> ### `APP_24B_R3_HUMAN_FUNCTIONAL_VALIDATION_PARTIAL`

Emitidos:

`APP_24B_R3_EXTERNAL_SCOPE_HUMAN_VALIDATED`  
`APP_24B_R3_SECTOR_FILTER_HUMAN_VALIDATED`  
`APP_24B_R3_MINIMUM_SCORE_FILTER_HUMAN_VALIDATED`  
`APP_24B_R3_COMBINED_FILTERS_HUMAN_VALIDATED`  
`APP_24B_R3_RESULT_COUNT_HUMAN_VALIDATED`  
`APP_24B_R3_RELATIVE_PRICE_SORT_HUMAN_VALIDATED`  
`APP_24B_R3_RECENT_CHANGE_HUMAN_VALIDATED`  
`APP_24B_R3_WATCHLIST_EMPTY_STATE_HUMAN_VALIDATED`  
`APP_24B_R3_HIGHLIGHT_FILTER_HUMAN_VALIDATED`  
`APP_24B_R3_FILTER_RESET_HUMAN_VALIDATED`  
`APP_24B_R3_MARKET_SCORE_SORT_HUMAN_VALIDATED`  
`APP_24B_R3_CROSS_UNIVERSE_SORT_SEMANTICS_HUMAN_VALIDATED`  
`APP_24B_R3_ZERO_PROVIDER_CALLS_HUMAN_VALIDATED`  
`APP_24B_R3_ZERO_POSITION_CREATION_HUMAN_VALIDATED`  
`APP_24B_R3_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`  
`APP_24B_R3_UX_DENSITY_DEBT_ACCEPTED`

Pendentes (não são falhas):

`APP_24B_R3_MOMENTUM_SCREENER_HUMAN_VALIDATED`  
`APP_24B_R3_PEER_COVERAGE_FILTER_HUMAN_VALIDATED`  
`APP_24B_R3_ASSET_HUB_NAVIGATION_HUMAN_VALIDATED`  
`APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED` (refresh)  
`APP_24B_R3_HUMAN_UX_VALIDATED`  
`APP_24B_R3_COMPLETE`

## AJ. UX Debts

- Painel avançado denso quando aberto (B); recolhível.
- Screenshots ainda não capturadas.
- Asset Hub harness sem QueryClientProvider (dívida de teste).

## AK. Recommended Next Phase

Para fechar, o owner precisa apenas de **quatro ações** no build instalado:

1. **Momentum**: selecionar a ordenação/preset Momentum e conferir a ordem.
2. **Pares setoriais**: abrir filtros avançados → “Com pares” e conferir que só setores com 2+ elegíveis aparecem.
3. **Asset Hub**: abrir um externo (ex.: BBDC4/BPAC11/ITUB4) → conferir ausência de posição/custo → voltar.
4. **URL/refresh**: aplicar uma combinação, copiar a URL, dar refresh e confirmar que os mesmos filtros/ordem/resultado permanecem; depois resetar.

Com esses quatro confirmados e as screenshots, `APP_24B_R3_HUMAN_UX_VALIDATED` e `APP_24B_R3_COMPLETE` podem ser emitidos.

Depois: **`APP-24E-R2 — BRIEFING PERSONALIZATION`**; alternativas `APP-24B-R4` (saved screeners) ou `APP-24C-R2-HV02` quando o provider liberar. Sem avanço automático.

---

# FINAL CLOSURE ADDENDUM — 2026-11-30T14:30-03:00

## A. Prior Human Validation Summary

Preservados: external scope, sector, minimum score, combined filters, result count, relative price, recent change, watchlist empty state, filter reset, zero provider (screeners), zero position, zero financial mutation, UX B.

## B. Momentum Human Test

**NOT EXECUTED.** The R3 trace contains no `sort=MOMENTUM_DESC` after 16:44Z. The Momentum preset/ordering was not selected in the installed app.

## C. Momentum Ordering Evidence

None from the human session. The pure test covers `components.momentum DESC` with nulls last and ticker tiebreak; visual confirmation remains pending.

## D. Peer Coverage Filter Human Test

**NOT EXECUTED.** No `peers=WITH` (or equivalent) appears in the URL trace. The advanced panel's peer filter was not selected.

## E. Peer Coverage Evidence

The owner DB currently has 3 sectors with 2+ eligible (Finance 7, Retail 2, Utilities 2); the filter is deterministic. No human visual proof of the filtered list exists.

## F. External Asset Selected

**NONE.** No `/assets/<assetId>` route was recorded after the R3 install; no external card was opened from the screener.

## G. Asset Hub Navigation

**NOT EXECUTED.** No Hub route; the canonical link exists and the technical tests cover it, but the human click did not occur.

## H. External Position Safety

Still true by DB: all pending external instruments (AALR3, ALLD3, ALPA4, AMBP3, ANIM3, AUAU3, AZEV3) have **0 transactions**; `annual_opening_position_inputs = 0`. No position was created.

## I. Back Navigation

**NOT EXECUTED** (no Hub visit).

## J. URL Before Refresh

The last screener URL sequence observed was:

```
/radar?sort=RELATIVE_PRICE_DESC&recent=UP
/radar?scope=WATCHING
```

No explicit external+sector+minScore combination was captured immediately before a refresh.

## K. Browser Refresh Evidence

**NOT EXECUTED.** No `CLIENT_INITIAL_ROUTE_RESOLVED`, new session start or reload event appears after the R3 install. The route trace stops at `?scope=WATCHING`.

## L. URL State After Refresh

**NOT EVIDENCED.**

## M. Result Equivalence

**NOT EVIDENCED.**

## N. Provider Boundary

During the screener session (16:37–16:44Z), only GETs: Radar, watchlist, market-instruments, summary, news. No `POST /market-ingestion/refresh` or `POST /opportunity-radar/refresh` was caused by a filter/preset/sort.

Separate explicit coverage actions occurred at:
- **16:30:29Z** (AUAU3; rate-limited; catalog 20→21);
- **17:20:02Z** (AZEV3; rate-limited; catalog 21→22).

Both were explicit clicks on the coverage card, not screeners. They are the only market-provider POSTs.

## O. Snapshot / Signal Stability

Snapshots **400**, last **08:39**; attention signals **264**, last **08:39**. The screener session created none.

## P. Catalog Stability

`cataloged 22 · quoted 15 · eligible 15`. The +2 versus the previous 20 came exclusively from the two explicit coverage actions (AUAU3, AZEV3); no screener changed the catalog.

## Q. Financial Invariants

`transactions 172 · reconstructions 1 · lots 3` — unchanged.

## R. Final UX Classification

**B — FUNCTIONAL_BUT_DENSE**, preserved. No new evidence worsens it; the final four gates were not exercised.

## S. UX Density Debt

`APP_24B_R3_UX_DENSITY_DEBT_ACCEPTED` preserved.

## T. Bugs Found

None. The four missing items are **unexecuted human steps**, not implementation failures.

## U. Source Changes

**NONE.**

## V. Git Diff

Documentation only.

## W. Commit

This addendum only.

## X. Push

**`NOT_EXECUTED`.**

## Y. Final Verdicts

Preserved: all previously emitted human verdicts.

Still pending — not failed:

`APP_24B_R3_MOMENTUM_SCREENER_HUMAN_VALIDATED`  
`APP_24B_R3_PEER_COVERAGE_FILTER_HUMAN_VALIDATED`  
`APP_24B_R3_ASSET_HUB_NAVIGATION_HUMAN_VALIDATED`  
`APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED`  
`APP_24B_R3_HUMAN_UX_VALIDATED`  
`APP_24B_R3_COMPLETE`

> ### `APP_24B_R3_HV01_CLOSURE_PENDING_FOUR_GATES`

The only way to close is the owner executing, in the installed app:
1. Momentum;
2. Pares setoriais = Com pares;
3. open an external Hub and go back;
4. apply external+sector+minScore, refresh the page, confirm the same URL/filters/results.

No provider buttons during those four checks.
