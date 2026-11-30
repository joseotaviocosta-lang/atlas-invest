# PROJECT ATLAS — APP-24B-R3

# ADVANCED EXTERNAL DISCOVERY & SCREENERS

- **Phase:** `APP-24B-R3`
- **Mode:** Implementation + read-only pilot build. **No provider refresh, no DB seed, no financial mutation.**
- **Owner DB:** `atlas_local` @ 5434
- **Migrations:** **60/60** (zero migration)
- **Installed pilot:** `0.4.0+d2e8936d1b38`
- **Executed at:** `2026-11-30T09:50–10:46-03:00`

## Status

> ### `APP_24B_R3_ADVANCED_SCREENERS_IMPLEMENTED`
> ### `APP_24B_R3_EXTERNAL_DISCOVERY_FILTERS_IMPLEMENTED`
> ### `APP_24B_R3_SECTOR_FILTERING_IMPLEMENTED`
> ### `APP_24B_R3_RECENT_SCORE_CHANGE_FILTERING_IMPLEMENTED`
> ### `APP_24B_R3_WATCHLIST_FILTERING_VALIDATED`
> ### `APP_24B_R3_CROSS_UNIVERSE_SORT_SEMANTICS_VALIDATED`
> ### `APP_24B_R3_URL_FILTER_STATE_IMPLEMENTED`
> ### `APP_24B_R3_ZERO_PROVIDER_CALLS_VALIDATED`
> ### `APP_24B_R3_ZERO_POSITION_CREATION_VALIDATED`
> ### `APP_24B_R3_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_R3_READY_FOR_HUMAN_UX_VALIDATION`

O `Atlas` já sabia analisar ativos externos. A R3 prova que **um universo limitado já pode ser explorado por critérios claros**, sem virar recomendação e sem chamar o provedor.

---

## A. Executive Summary

A camada de descoberta virou uma **projeção pura** sobre o read model do Radar:

- 5 presets compactos (Maior score, Momentum, Mudanças recentes, Acompanhando, Fora da carteira);
- filtros avançados combináveis (setor, confiança, score mínimo, cotação, mudança recente, pares setoriais, destaques);
- 8 ordenações reais, incluindo momentum, preço relativo e variação recente de score;
- URL state completo, reset e empty state;
- universo do screener com **todos os 15 elegíveis externos** (não apenas o top 10 exibido no Radar tradicional);
- delta de score calculado no servidor a partir dos dois últimos snapshots compatíveis;
- zero chamadas ao provedor e zero escrita financeira.

O Radar padrão sem query preserva a experiência anterior; o universo expandido entra quando um preset/filtro é acionado.

## B. Baseline

| Métrica | Valor |
|---|---|
| Catalogados | **20** |
| Com cotação | **15** |
| Elegíveis | **15** |
| Pendentes | **5** |
| Setores representados | **10** |
| Setores com 2+ elegíveis | **3** |
| Retryables | **5** |
| Terminais | **0** |
| Transactions / reconstructions / lots | **172 / 1 / 3** |
| Migrations | **60/60** |

Estado humano da R2 preservado:
`APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`.

## C. Available Factors

Somente campos já existentes no read model:

| Fator | Origem | Uso |
|---|---|---|
| `marketScore` | engine | ordenação global comparável |
| `confidence` | engine | filtro/ordenação |
| `components.momentum` | engine | preset/sort Momentum |
| `components.priceOpportunity` | engine | sort Preço relativo |
| `components.portfolioFit` | engine | **apenas contexto; nunca ordenação global** |
| `sector` / `subsector` | catalog/provider | filtro de setor real |
| `dataFreshness` | quote contract | filtro de cotação |
| `source` (EXTERNAL) | Radar | escopo fora da carteira |
| owned set | valuation | escopo na carteira |
| watchlist | watchlist | escopo acompanhando |
| `confidence === HIGH` | engine | destaque |
| latest `marketScore` delta | snapshots | mudança recente |
| `coverageState` / provenance | catalog | contexto de cobertura |

`news` existe por item, mas não entrou como filtro/preset nesta v1 para não criar um critério arbitrário. Nenhum fator foi inventado.

## D. Screener Presets

| Preset | Composição |
|---|---|
| **Maior score** | `sort=MARKET_SCORE_DESC` |
| **Momentum** | `sort=MOMENTUM_DESC` |
| **Mudanças recentes** | `sort=RECENT_CHANGE_DESC` + `recent=WITH_HISTORY` |
| **Acompanhando** | `scope=WATCHING` + `sort=MARKET_SCORE_DESC` |
| **Fora da carteira** | `scope=UNOWNED` + `sort=MARKET_SCORE_DESC` |

Presets são **apenas combinações de filtros/sort**. Não há engine paralelo, score novo ou recomendação.

Também estão disponíveis como opções de sort/filtro:
- maior confiança;
- preço relativo;
- por setor;
- destaques;
- score mínimo.

## E. Advanced Filters

Combináveis, todos server-data-driven:

- **Escopo:** Todos / Na carteira / Fora da carteira / Destaques / Acompanhando.
- **Setor:** somente setores reais presentes no catálogo/read model.
- **Confiança:** HIGH / MEDIUM / LOW / INSUFFICIENT_DATA.
- **Score de mercado mínimo:** sem mínimo, ≥50, ≥70, ≥80.
- **Cotação:** atual / defasada / desconhecida.
- **Mudança recente:** com histórico comparável / subiu / caiu / histórico insuficiente.
- **Pares setoriais:** com pares (≥2 elegíveis no setor) / sem pares.
- **Somente destaques.**
- **Busca por ticker/nome.**

Controles avançados ficam em painel expansível; a primeira dobra mantém presets, busca e os dois seletores principais.

## F. Sort Semantics

| Sort | Regra |
|---|---|
| `MARKET_SCORE_DESC` | `marketScore DESC`, nulls last, ticker ASC |
| `MARKET_SCORE_ASC` | `marketScore ASC`, nulls last, ticker ASC |
| `MOMENTUM_DESC` | `components.momentum DESC`, nulls last |
| `RELATIVE_PRICE_DESC` | `components.priceOpportunity DESC`, nulls last |
| `CONFIDENCE_DESC` | HIGH > MEDIUM > LOW > INSUFFICIENT_DATA; marketScore, ticker |
| `RECENT_CHANGE_DESC` | `deltaPoints DESC`, nulls last |
| `DAILY_CHANGE_DESC` | `dailyChangePercent DESC`, nulls last |
| `TICKER_ASC` | ticker A–Z |

Nulls são sempre últimos; o desempate final é ticker A–Z.

## G. Cross-Universe Comparability

Quando owned e external aparecem juntos, a ordenação global usa **exclusivamente `marketScore`**.

- Nunca usa o `score` composto de carteira para competir com external.
- `portfolioFit` não participa da ordenação de mercado.
- O cartão mostra “Score de mercado” e, para owned, “Carteira X” como contexto separado.
- Teste dedicado altera `portfolioFit` e o score composto e prova que a ordem global não muda.

## H. MarketScore / PortfolioFit Separation

Preservada a separação da APP-24B-R1/R2:
- external: `score === marketScore`, `portfolioFit = null`;
- owned: score composto continua disponível como contexto de carteira;
- filtros e sorts de descoberta usam o score comparável.

## I. Sector Filtering

- Opções vêm do catálogo real (`market_instruments.sector`) e dos itens externos já elegíveis.
- Nada é inferido por ticker.
- Um item owned sem setor conhecido fica fora quando um setor é selecionado; o vazio é explicado.
- O filtro “Com pares” usa a contagem de elegíveis por setor do catálogo (≥2), sem N+1.

## J. Watchlist Filtering

- Escopo “Acompanhando” usa o conjunto real da watchlist.
- O botão de estrela continua disponível em cada cartão.
- Watchlist não altera score, setor ou cobertura.

## K. Recent Change Filtering

- Usa o delta de `marketScore` entre os **dois últimos snapshots** do ativo.
- “Mudanças recentes” exige `hasComparableHistory = true`.
- “Subiu”/“Caiu” usam o sinal de `deltaPoints`.
- “Histórico insuficiente” inclui ativos sem dois snapshots.
- O delta aparece como `+6.9 pts` / `-17.1 pts`; sem histórico, “Histórico insuficiente”.
- Não há trend fabricado.

## L. Snapshot Compatibility

O delta só existe quando:
- há dois snapshots;
- ambos têm o mesmo `modelVersion`;
- ambos possuem `marketScore`.

Modelos incompatíveis retornam `MODEL_VERSION_MISMATCH` e `deltaPoints = null`. A leitura é feita **em uma única query com window function** (`ROW_NUMBER() OVER PARTITION BY asset_id`), não em N+1.

## M. URL State

Filtros vivem na URL:

`/radar?scope=UNOWNED&sector=Finance&sort=MARKET_SCORE_DESC&recent=WITH_HISTORY&...`

- Refresh preserva o estado.
- Reset limpa todos os parâmetros.
- Default sem query mantém a experiência anterior.
- Valores legados de sort (`SCORE`, `TICKER`, `CHANGE`) são aceitos e normalizados.

## N. Empty States

- Com dados no Radar e zero resultados: “Nenhum ativo atende a estes filtros com os dados atuais.”
- Sem dados: mantém “O Radar ainda não possui ativos analisados para esta carteira.”
- Ação de reset aparece quando há filtros ativos.
- A nota de cobertura aparece sempre: resultados limitados ao universo coberto.

## O. Card UX

O cartão mostra:
- ticker, nome, tipo;
- badge `Na carteira` / `Fora da carteira`;
- destaque e `Acompanhando`;
- setor real (e “com pares setoriais” quando aplicável);
- **Score de mercado** (comparável) + “Carteira X” como contexto owned;
- confiança;
- cotação defasada quando aplicável;
- delta recente (`+/- pts`) ou “Histórico insuficiente”;
- no máximo **2 fatores** (sem `Aderência à carteira` para external);
- link para o Asset Hub.

Sem botões de compra/venda, sem preço-alvo, sem recomendação.

## P. Asset Hub Navigation

Todos os resultados mantêm o link canônico `/assets/:assetId?portfolioId=...`. O Asset Hub continua sendo a superfície de aprofundamento (peers, histórico, notícias). Nenhum detalhe extra foi empilhado no cartão.

## Q. Provider Boundary

- Abrir Radar, trocar preset, filtrar, ordenar, resetar ou dar refresh na página **não** dispara `/market-ingestion/refresh` nem `/opportunity-radar/refresh`.
- Nenhum POST é feito pelos filtros; o teste puro substitui `fetch` e verifica **0 chamadas**.
- `Atualizar análise` continua explicitamente manual e separado.
- `Atualizar cobertura do mercado` continua no card APP-24C-R2, inalterado.

## R. Market Coverage Boundary

A UI declara:
“Resultados baseados no universo atualmente coberto pelo Atlas. Filtros não fazem chamadas ao provedor e não alteram a carteira.”

O estado `APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED` permanece; a R3 não fecha os gates de growth/peer da R2.

## S. API Changes

Backward-compatible additions to the existing Radar response:

- `externalUniverse`: todos os elegíveis externos pontuados (o `externalItems` continua top 10 para Today/briefing);
- `latestChanges`: mapa `assetId → { deltaPoints, direction, hasComparableHistory, reason, latestAnalyzedAt, previousAnalyzedAt, modelVersion }`.

Repositórios:
- `findRangesByAssets` — uma query de cotações para o universo externo;
- `listLatestPairsByAssets` — uma query de snapshots (window function);
- `getLatestMarketScoreChanges` — barreira de aplicação, ownership e delta puro.

Nenhum endpoint novo, nenhum “god endpoint”, sem quebra de contrato.

## T. Migration

**0 migration.** Schema intocado; **60/60**.

## U. Performance

- 1 leitura de catálogo (até 200 instrumentos);
- 1 leitura batch de cotações para os 15 elegíveis;
- 1 query de snapshots para o delta (53 ativos no owner DB);
- filtros/sorts O(n) sobre ~29–53 itens;
- nenhum N+1 para delta, peers, watchlist ou cotações.

## V. Tests

Novos:

- `tests/app/app-24b-r3-advanced-screeners.test.ts` — **11 testes**:
  marketScore cross-universe, portfolioFit isolation, escopos, setor, confiança, score mínimo, delta, model mismatch, null sort, URL round-trip, presets, universo, peers, zero fetch, pure module guard.
- `tests/database/radar-snapshot-latest-pairs.test.ts` — **3 testes** para a window query.
- `tests/database/market-quote-batch-range.test.ts` — **3 testes** para o batch de cotações.

Regressões verdes:
- `tests/api/market-catalog.test.ts` — 6;
- `tests/api/attention-preferences.test.ts` — 10;
- `tests/api/watchlist-and-market.test.ts` + `market-quote-ingestion` — 18;
- `tests/app/app-24a-r1-radar-news-relevance.test.tsx` — 16;
- `tests/app/app-24e-daily-briefing` + attention rules — 17.

> Observação de harness: as suítes antigas de Asset Hub (`app-24a-asset-hub-radar-news`, `app-24b-r1-external-radar` peers, `app-24b-radar-intelligence`) ainda montam `AssetHubRoute` sem `QueryClientProvider`, provider exigido pelo hook de atenção da APP-24D. A falha é do harness antigo, não do código R3; o Radar R3 está verde. A validação humana cobre a UX de peers no app instalado.

## W. Regression

- Radar e telas de atenção: verdes nos testes acima.
- Today/briefing: sem alteração de contrato; `externalItems` top 10 preservado.
- Attention signals: nenhum novo alerta por screener.
- Market catalog: não alterado por abrir/filtrar.
- Peers: Asset Hub usa `externalUniverse` para o mapa de scores; a comparação continua no Hub.

## X. Financial Safety

Read-only owner DB:
- transactions **172**;
- reconstructions **1**;
- lots **3**.

Nenhuma escrita de posição, custo, imposto ou ledger. Screeners são funções puras sobre read models.

## Y. Position Safety

Nenhum ativo externo virou posição. Abrir/filtrar/ordenar não cria transação, holding ou `annual_opening_position_inputs`.

## Z. Documentary Pending

Preservado: `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`.

## AA. Build

| Item | Valor |
|---|---|
| Build | **`0.4.0+d2e8936d1b38`** |
| Installer | `apps/atlas-app/src-tauri/target/release/bundle/nsis/Atlas_0.4.0_x64-setup.exe` |
| Installer SHA-256 | **`167f1ac6963df4e73aab4274ab2d10cb838ccbb7f734cc0eae5522a5b718ead0`** |
| Installer size | 44,663,404 B |
| Stable installer | **intacto** `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` |

## AB. Provenance

`verify-build-provenance --scope=installed` → **PASS** (manifest, API bundle, build, commit, migrations, frontend identity, companion).

## AC. Installed Pilot

Instalado e aberto em `%LOCALAPPDATA%\Atlas`.
`/ready` **200**, database connected, migrations **60/60**.

## AD. Human Validation Instructions

1. Abrir **Radar**.
2. Clicar **Fora da carteira** → devem aparecer **15** externos elegíveis (não apenas 10), ordenados por score de mercado.
3. Selecionar **Setor** (ex.: Finance, Utilities) no painel avançado → contagem e cartões mudam.
4. Ordenar por **Maior score de mercado** / **Momentum** / **Preço relativo** → ordem coerente.
5. Clicar **Mudanças recentes** → apenas ativos com dois snapshots comparáveis; conferir `+/- pts` ou “Histórico insuficiente”.
6. Clicar **Acompanhando** → apenas watchlist.
7. Abrir o **Asset Hub** de um resultado → voltar; filtros preservados.
8. Dar **refresh** na página → URL state preservado.
9. Clicar **Limpar filtros** → volta ao default.
10. Conferir logs: nenhuma chamada a `market-ingestion/refresh` ou `opportunity-radar/refresh` causada pelos filtros.
11. Conferir financeiro **172 / 1 / 3**.
12. Avaliar UX: filtros compreensíveis, cartões não densos, linguagem não prescritiva.

## AE. Git Diff

Implementação e testes:
- `apps/api/src/application/portfolios/opportunity-radar/latest-radar-change.ts`
- `apps/api/src/application/portfolios/opportunity-radar/get-external-radar.use-case.ts`
- `apps/api/src/application/portfolios/opportunity-radar/get-opportunity-radar.use-case.ts`
- `apps/api/src/modules/portfolios/portfolio-opportunity-radar.controller.ts`
- `apps/atlas-app/src/features/assets/screener-model.ts`
- `apps/atlas-app/src/features/assets/view-model.ts`
- `apps/atlas-app/src/features/portfolio/types.ts`
- `apps/atlas-app/src/routes/RadarRoute.tsx`
- `apps/atlas-app/src/routes/AssetHubRoute.tsx`
- `packages/database/src/repositories/{interfaces,market-quote.repository,radar-snapshot.repository}.ts`
- tests citados acima.

Documentação: este relatório.

## AF. Commits

- `d2e8936` — `feat(APP-24B-R3): advanced external screeners over the Radar read model`
- este relatório (docs only)

## AG. Push

**`NOT_EXECUTED`.**

## AH. Final Verdict

> ### `APP_24B_R3_READY_FOR_HUMAN_UX_VALIDATION`

A R3 entrega uma forma clara de organizar evidência existente — sem transformar filtro em recomendação, sem inflar scores, sem chamar o provedor e sem tocar no financeiro.

A validação humana de UX ainda não foi executada; `APP_24B_R3_HUMAN_UX_VALIDATED` permanece pendente.

## AI. Recommended Next Phase

Após a validação humana:

- **`APP-24E-R2`** — briefing personalization; ou
- **`APP-24B-R4`** — saved screeners/user-defined views; ou
- **`APP-24C-R2-HV02`** — retry coverage when the provider recovers.

Não avançar automaticamente.
