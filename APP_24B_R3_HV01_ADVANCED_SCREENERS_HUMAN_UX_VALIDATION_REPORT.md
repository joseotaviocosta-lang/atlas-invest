# PROJECT ATLAS — APP-24B-R3-HV01

# ADVANCED SCREENERS HUMAN UX VALIDATION

- **Phase:** `APP-24B-R3-HV01`
- **Mode:** Read-only certification attempt. **No source changes, no DB edits, no simulated clicks.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+d2e8936d1b38`
- **Migrations:** **60/60**
- **Captured at:** `2026-11-30T10:46–11:30-03:00`

## Status

> ### `APP_24B_R3_HV01_PENDING_HUMAN_UX_VALIDATION`

The R3 build is installed and healthy, and every read-only invariant holds. **The human Radar session on this R3 build has not happened yet**, so the UX verdicts cannot be issued from real evidence.

The client trace proves the owner opened the R3 build and visited **Today → Market → News**; it never visited `/radar` after the R3 install:

```
13:45:01Z  CLIENT_WINDOW_SESSION_STARTED  build=0.4.0+d2...  route=/
13:45:26Z  CLIENT_ROUTE_CHANGED           from=/ to=/today
14:15:24Z  CLIENT_ROUTE_CHANGED           from=/today to=/market
14:15:25Z  CLIENT_ROUTE_CHANGED           from=/market to=/news
```

The last `/radar` visit was at **11:33 local, on the previous build `ce4c4da`** (before R3). No screenshots were captured.

---

## A. Executive Summary

| Item | Result |
|---|---|
| Build installed | **`0.4.0+d2e8936d1b38`** |
| `/ready` | **200** |
| Database | connected |
| Migrations | **60/60** |
| Installed provenance | **PASS** |
| Stable installer | **intact** |
| R3 screener source/tests | implemented and green |
| R3 Radar human session | **NOT OBSERVED** |
| Provider POSTs (`market-ingestion`, `opportunity-radar/refresh`) | **NONE** |
| DB coverage | 20 cataloged / 15 quoted / 15 eligible |
| Financial | **172 / 1 / 3** |
| Snapshots | 400, last **08:39** (no R3 screener snapshot) |
| Attention signals | 264, last **08:39** (no R3 screener signal) |
| Source changes | **NONE** |

The implementation and invariants are ready; the **UX judgment** is pending the owner.

## B. Build Identity

`0.4.0+d2e8936d1b38` · runtime manifest `d09a…` · installer SHA-256 `167f1ac6963df4e73aab4274ab2d10cb838ccbb7f734cc0eae5522a5b718ead0` · `/ready` 200 · 60/60 · installed provenance PASS.

## C. Owner Baseline

- cataloged **20** · quoted **15** · eligible **15**
- sectors **10** · sectors with 2+ **3**
- transactions **172** · reconstructions **1** · lots **3**
- opening positions **0**
- market ingestion runs **13**, last **09:16**
- snapshots **400**, last **08:39**
- attention signals **264**, last **08:39**

## D. Default Radar

**Not observed on the R3 build.** The installed app has not navigated to `/radar`. No claim of “default recognizable” is possible.

## E. External Scope

**Pending human observation.** Expected: the 15 eligible externals, no owned assets, `Fora da carteira` badges.

## F. MarketScore Sort

**Pending human observation.** The pure test proves `marketScore DESC` across owned/external; visual order not observed.

## G. Momentum Sort

**Pending human observation.** The sort uses the real `components.momentum`; visual order not observed.

## H. Relative Price Sort

**Pending human observation.** The sort uses `components.priceOpportunity`; neutral “preço relativo” language is in the UI.

## I. Sector Filter

**Pending human observation.** The options come from the real catalog/provider sector; no visual check yet.

## J. Confidence Filter

**Pending human observation.**

## K. Minimum Score Filter

**Pending human observation.**

## L. Recent Changes

**Pending human observation.** The server exposes only comparable two-snapshot deltas; the UI shows `+/- pts` or “Histórico insuficiente”.

## M. Recent Change Sort

**Pending human observation.** Nulls-last behavior is covered by the pure test.

## N. Watchlist Filter

**Pending human observation.** The watchlist set is real; empty-state behavior not yet seen.

## O. Peer Coverage Filter

**Pending human observation.** Peer counts come from eligible catalog rows (≥2). No peers are invented.

## P. Highlights Filter

**Pending human observation.** Highlight = engine `confidence === HIGH`.

## Q. Combined Filters

**Pending human observation.** The pure test proves simultaneous scope/sector/confidence/score/recent/peer filtering.

## R. Empty State

**Pending human observation.** The UI has the explicit “Nenhum ativo atende a estes filtros com os dados atuais.” state.

## S. Result Count

**Pending human observation.** The UI shows `N resultado(s) de M no universo coberto`.

## T. Asset Hub Navigation

**Pending human observation.** Every card retains the canonical `/assets/:assetId?portfolioId=...` link.

## U. Back Navigation

**Pending human observation.** URL state is designed to survive Radar → Hub → back.

## V. URL State

**Pending human observation.** The pure test round-trips every filter through `URLSearchParams`.

## W. Refresh Persistence

**Pending human observation.** No browser refresh was performed on the R3 Radar.

## X. Filter Reset

**Pending human observation.** The pure test proves default state and empty query params after reset.

## Y. Card Density

**Pending human observation.** The card is designed for ticker/badge/sector/score/confidence/delta/2 factors; no human judgment yet.

## Z. Language Audit

The source uses neutral language:
“maior score”, “maior momentum”, “preço relativo”, “mudou no score”, “histórico insuficiente”.
No “comprar”, “vender”, “oportunidade imperdível” or “potencial garantido”.
This is a source audit, not a human visual audit.

## AA. Human UX Classification

**`PENDING_HUMAN_OBSERVATION`** — no A/B/C classification is possible without the owner's Radar session. The prompt's `CLEAR_AND_COMPACT`, `FUNCTIONAL_BUT_DENSE` and `TOO_COMPLEX_FOR_DAILY_USE` remain open.

## AB. Provider Boundary

Read-only API log since the R3 install:

- no `POST /api/v1/market-ingestion/refresh`;
- no `POST /api/v1/portfolios/:id/opportunity-radar/refresh`;
- only `GET` reads of the Radar/news plus one explicit **news** refresh at 14:15:09Z (`/opportunity-radar/news/refresh`), which belongs to the news pipeline, not the market provider or the screener.

The last market ingestion run remains **09:16**, provider calls **2**. The screener code path has no provider call (pure module test spies on `fetch`).

## AC. Position Safety

No external screener asset has a transaction. `annual_opening_position_inputs = 0`. The R3 source only reads the Radar read model; no position creation path.

## AD. Financial Safety

`transactions = 172`, `reconstructions = 1`, `lots = 3`. No financial write.

## AE. Market Catalog Stability

`market_instruments = 20`, quoted **15**, eligible **15**; last ingestion remains 09:16. Opening the app and the Market/News pages did not alter the catalog.

## AF. Attention / Snapshot Boundary

- snapshots **400**, last **08:39** — no snapshot was persisted by the screener session (no session happened);
- attention signals **264**, last **08:39** — no screener-generated signal;
- the screener code calls no persistence.

## AG. Known Test Debt

The old Asset Hub harnesses (`app-24a-asset-hub-radar-news`, peer tests in `app-24b-r1-external-radar`, `app-24b-radar-intelligence`) still mount `AssetHubRoute` without `QueryClientProvider`, required by the APP-24D attention hook. This is pre-existing test infrastructure debt, not an R3 source bug. It must not be “fixed” by weakening tests; the human app validation covers the real screen.

## AH. Screenshots

**None captured.** The required screenshots (default Radar, external scope, sector filter, recent changes, combined filters, Asset Hub, refresh, reset) must be captured by the owner during the R3 Radar session.

## AI. Bugs Found

No R3 functional bug observed. The absence of a Radar session is an evidence gap, not a defect.

## AJ. Source Changes

**NONE.** Only this documentation file.

## AK. Git Diff

Documentation only.

## AL. Commits

This report only.

## AM. Push

**`NOT_EXECUTED`.**

---

## AN. Final Verdict

> ### `APP_24B_R3_HV01_PENDING_HUMAN_UX_VALIDATION`
> ### `APP_24B_R3_READY_FOR_HUMAN_UX_VALIDATION` (preserved)

Not emitted because the R3 Radar session did not occur:
`APP_24B_R3_EXTERNAL_SCOPE_HUMAN_VALIDATED`,
`APP_24B_R3_MARKET_SCORE_SORT_HUMAN_VALIDATED`,
`APP_24B_R3_MOMENTUM_SCREENER_HUMAN_VALIDATED`,
`APP_24B_R3_SECTOR_FILTER_HUMAN_VALIDATED`,
`APP_24B_R3_RECENT_CHANGE_HUMAN_VALIDATED`,
`APP_24B_R3_WATCHLIST_FILTER_HUMAN_VALIDATED`,
`APP_24B_R3_PEER_COVERAGE_FILTER_HUMAN_VALIDATED`,
`APP_24B_R3_ASSET_HUB_NAVIGATION_HUMAN_VALIDATED`,
`APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED`,
`APP_24B_R3_FILTER_RESET_HUMAN_VALIDATED`,
`APP_24B_R3_ZERO_PROVIDER_CALLS_HUMAN_VALIDATED`,
`APP_24B_R3_ZERO_POSITION_CREATION_HUMAN_VALIDATED`,
`APP_24B_R3_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`,
`APP_24B_R3_HUMAN_UX_VALIDATED`.

## AO. UX Debts

- Pending: real density judgment on the R3 Radar.
- Pending: screenshot set.
- Known: old Asset Hub test harness lacks `QueryClientProvider`.

## AP. Recommended Next Phase

Do not advance to APP-24E-R2 until the owner completes this HV on the installed R3 build:

1. open **Radar**;
2. **Fora da carteira** → confirm ~15 externals and no owned;
3. **Maior score** / **Momentum** / **Preço relativo**;
4. filter a real sector, confidence, minimum score;
5. **Mudanças recentes** → `+/- pts` and “Histórico insuficiente”;
6. **Acompanhando**;
7. **Com pares setoriais**;
8. **Destaques**;
9. combine external + sector + minimum score;
10. open an Asset Hub, go back, refresh, reset;
11. confirm no `market-ingestion/refresh` and no `opportunity-radar/refresh`;
12. capture the 8 screenshots and choose **A / B / C**.

After that, the human verdicts can be issued. If B, validate with UX debt; if C, open R3-R1 visual cleanup.

Alternative after validation: `APP-24E-R2 — briefing personalization`, `APP-24B-R4 — saved screeners`, or `APP-24C-R2-HV02` when the provider recovers. No automatic advance.
