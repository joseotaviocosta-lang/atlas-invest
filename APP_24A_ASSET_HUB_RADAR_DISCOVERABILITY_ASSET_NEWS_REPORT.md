# PROJECT ATLAS — APP-24A

# ASSET HUB + RADAR DISCOVERABILITY + ASSET NEWS

- **Phase:** `APP-24A`
- **Mode:** Product/UX. **Zero financial logic changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+2e1b08fcb513`
- **Migration:** **54/54** (no new migration)
- **Executed at:** `2026-11-27T17:00–17:45-03:00`

## Verdicts

- `APP_24A_ASSET_HUB_IMPLEMENTED`
- `APP_24A_RADAR_DISCOVERABILITY_IMPROVED`
- `APP_24A_RADAR_TO_ASSET_FLOW_IMPLEMENTED`
- `APP_24A_ASSET_NEWS_IMPLEMENTED`
- `APP_24A_CANONICAL_ASSET_NAVIGATION_IMPLEMENTED`
- `APP_24A_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24A_READY_FOR_HUMAN_UX_VALIDATION`

---

## A. Executive Summary

The asset is now the center of the product. Three surfaces were added without touching a single certified
financial rule:

| Surface | What it does |
|---|---|
| **Radar** (`/radar`) | First-class nav item. Landing page answers "which assets deserve attention, and why?" with the engine's own score, confidence, favorable factors and attention points. |
| **Asset Hub** (`/assets/:assetId`) | Canonical page per asset: identity + quote, position, Radar explanation, asset-specific news — each block degrading independently. |
| **Notícias** (`/news`) | General news with **Mercado / Minha carteira / Radar** intents and clickable ticker chips to the Asset Hub. |

Tickers in the portfolio positions table now link to the Asset Hub. Radar cards link to the Asset Hub. News chips
link to the Asset Hub. The previous asset `PositionDetailModal` still exists and was not replaced.

**No API change, no migration, no engine change.** All data comes from existing canonical endpoints
(`/opportunity-radar`, `/opportunity-radar/news`, `/valuation`).

---

## B. Baseline

| Item | Value |
|---|---|
| gate | **exit 0** |
| R3A-R2 certification | **exit 0**, `failed: []` |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| documentary artifacts | **2** (synthetic A accepted, B conflict) |
| HV02 real document | **pending owner** (unchanged) |
| migrations | **54/54** |

## C. Existing Navigation

Before: desktop sidebar `Hoje · Carteira · Importar · Mercado · Fiscal · IA · Configurações`;
mobile bottom `Hoje · Carteira · Mercado · Fiscal · Perfil`.
Radar lived **inside Hoje** (`RadarSection`), below other content. There was no `/radar` route.

## D. Existing Radar

- Engine: `@atlas/market-data` opportunity engine via `GET /api/v1/portfolios/:id/opportunity-radar`.
- UI: `RadarSection` → `OpportunityRadarSection` + `OpportunityAnalysisModal` (embedded in Today).
- Item DTO already exposed `assetId`, `ticker`, `name`, `score`, `confidence`, `components`, `positives`,
  `risks`, `dataFreshness`, `dataProvenance` — i.e., everything needed for explainability.

## E. Existing News

- Endpoint: `GET /api/v1/portfolios/:id/opportunity-radar/news` (+ refresh/seen/alerts).
- UI: `PortfolioNewsInbox`, `DailyNewsDigestSection`, Radar news subtab.
- Events carry `primaryTickers`, `secondaryTickers`, `assets`, `sources`, `sentiment`, `publishedAt`.
- Universe is portfolio assets (B3-focused). No market-wide provider; documented limitation.

## F. Existing Asset Surfaces

Only `PositionDetailModal` (portfolio) and Radar/News rows. No canonical asset route, no cross-surface asset link.

## G. UX Problems Confirmed

1. Radar buried inside Today → users had to remember where it lived.
2. Opportunities not reachable from a dedicated nav item.
3. News disconnected from assets: no "ver ativo", no asset page.
4. Tickers were mostly text + copy buttons, not navigation.
5. Asset information split between modal, Radar modal and news digest.

## H. Navigation Redesign

- Desktop sidebar adds **Radar** (after Carteira) and **Notícias** (after Mercado).
- Mobile bottom tabs stay canonical (Hoje · Carteira · Mercado · Fiscal · Perfil); Radar and Notícias are
  added as dedicated 44×44 header shortcuts so discoverability improves without breaking the documented shell.
- Active state uses the existing `NavLink`/`aria-current` pattern; page titles resolve for `/radar`, `/news`
  and `/assets/*`.

## I. Radar Entry Point

`data-testid="desktop-nav-radar"` · `mobile-radar-link` · route `/radar`. Also reachable from the Today
opportunities preview (unchanged) and from the Asset Hub breadcrumb.

## J. Radar Landing Page

`/radar` — header + refresh, compact summary (analisados, no ranking, destaques, cobertura, última atualização),
search, scope filter (`Todos / Minha carteira / Fora da carteira / Destaques`), sort (`Maior score / Ticker /
Maior variação`), responsive card grid (min 420 px), disclaimer from the engine, loading/empty/error states.

## K. Radar Opportunity Card

Ticker (link), name, type, "Na carteira" badge, "Destaque" badge (HIGH confidence only), price, daily change,
score, confidence, data-quality badge, quantity when owned, up to 4 engine components, favorable factors,
attention points, analysis timestamp, "Ver ativo →".

## L. Radar Explainability

The card and the Hub never show a bare score: they pair it with confidence, the engine's component values
(`Aderência à carteira`, `Valuation`, `Momentum`, `Preço relativo`, `Notícias`, `Perspectivas`,
`Calendário de dividendos`) and the engine-provided `positives`/`risks`. No indicator was invented.

## M. Asset Hub Route

`/assets/:assetId` (canonical id first; ticker visible in the UI). Deep-linkable (HashRouter), refresh-safe,
with back navigation.

## N. Asset Hub Header

Ticker, name, type, currency, market (B3), quote + change + timestamp, position badge
(`Na carteira` / `Fora da carteira`), Radar highlight badge, breadcrumb (Voltar · Radar · ticker).

## O. Asset Hub Overview

Three summary blocks: **Minha posição**, **Radar**, **Notícias recentes** — plus quote block in the header.
Each links down to the corresponding section.

## P. Asset Hub Radar

Full explanation: score, confidence, freshness, coverage, component chips, favorable factors, attention
points, timestamp, and "Por que este ativo aparece?". Missing analysis is a state, not a 404.

## Q. Asset Hub Position

Quantity, average cost, total cost, market value, unrealized result (amount + %), `Custo incompleto` badge when
`costBasisStatus = INCOMPLETE` (values render `—`). Unowned assets show
"Você não possui este ativo na carteira atual." with a link to the portfolio.

## R. Asset Hub News

Up to 10 asset-linked events, each with sentiment badge, source, real timestamp, headline, short summary, ticker
chips and external link. Empty and error states are distinct.

## S. News-to-Asset Linking

Ticker chips map to `assetId` via the Radar universe and the valuation positions. Unknown tickers render as
non-clickable chips (no fabricated link).

## T. General News Page

`/news` with tabs **Mercado**, **Minha carteira**, **Radar**, refresh, item limit (50), per-tab empty messages,
last-update footer.

## U. Portfolio News

`Minha carteira` filters events whose exact ticker belongs to a current position.

## V. Radar News

`Radar` filters events whose exact ticker belongs to a currently ranked Radar asset.

## W. Asset Mapping

`AssetId` is the identity; ticker matching is exact-token only (case-insensitive), never substring.

## X. News Mapping

Priority: engine-provided `primaryTickers`/`assets` exact match → `secondaryTickers`. No regex over headline or
summary, which is the main false-positive control.

## Y. Empty States

Radar: "Nenhum ativo encontrado" (filters vs. empty universe distinguished). Asset Hub news:
"Nenhuma notícia recente encontrada para este ativo." News tabs: per-intent messages.

## Z. Error States

"Não foi possível carregar a análise do Radar." · "Não foi possível carregar as notícias." — each with retry,
never a bare "Erro".

## AA. Partial Failure Behavior

Radar failure leaves news and position usable; news failure leaves Radar and position usable. Covered by tests.

## AB. Loading States

Per-block loading text (Radar, news) so a slow source never blocks the whole page.

## AC. Routing

Routes added before the catch-all: `radar`, `news`, `assets/:assetId`. No catch-all shadowing.

## AD. Deep Linking

HashRouter route works on direct entry and refresh (HashRouter is the desktop router). `portfolioId` is carried
in the query string and falls back to the selected portfolio.

## AE. Back Navigation

`← Voltar` uses history back; Radar → asset → back returns to Radar. Breadcrumb always offers `/radar`.

## AF. Accessibility

Semantic links/buttons, 44 px minimum targets on nav and header shortcuts, `aria-current="page"` on nav,
`role="tablist"`/`aria-selected` on news tabs, labelled search/filter controls, visible focus via existing
design-system styles.

## AG. Performance

No N+1: one Radar request, one news request, one valuation request, shared React Query caches. Cards render the
list payload only; the deep explanation is on the Asset Hub. News renders at most 50 items (10 on the Hub).

## AH. API Changes

**None.** Existing endpoints reused.

## AI. Persistence Changes

**None.** No migration, no new table.

## AJ. Security

Asset Hub uses the same authenticated client and portfolio scope; no cross-portfolio data is requested or
rendered. News links go through the safe external opener with failure feedback.

## AK. Financial Safety

Gate **0**, certification **0** (`failed: []`). No navigation calls a write endpoint. The Hub only formats
server-provided strings (`formatCurrency`, `formatPercentage`, `formatQuantity`); no multiplication, sum or
percentage is computed client-side.

## AL. Documentary Pending State

Preserved: `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`. The 2 synthetic artifacts and the
global `DOCUMENT_CONFLICT_REQUIRES_REVIEW` state are untouched; HV02 audit still exits **2**
(`REAL_DOCUMENT_NOT_UPLOADED`).

## AM. Tests

New suite `tests/app/app-24a-asset-hub-radar-news.test.tsx` — **13/13**:
view-model (link building, dedupe, filters, sorting, exact-token news matching), Radar page (explainability +
canonical link, error state), Asset Hub (identity/position/radar/news, partial failures, unowned + empty news),
News page (tabs + asset chips).

Typecheck **29/29**.

**Pre-existing failures (not caused by APP-24A):** 9 app test files (14 tests) and 12 architecture tests fail on
the untouched baseline as well — verified by stashing this phase's changes and re-running
(`android-portfolio-experience`, `app-19d/20d/21f`, `documentary-exceptions`, `mobile-shell`,
`portfolio-read-models`, `imports-reconciliation`, `app-23g`; plus Phase 5Q/5R/5S architecture regexes). They were
left untouched per the no-unrelated-refactor rule.

## AN. Build

`pnpm build:pilot` — all gates PASS.

| Artifact | Value |
|---|---|
| buildId | `0.4.0+2e1b08fcb513` |
| installer | 44,606,990 B · SHA-256 `017e3a93c4402bf1d97f2b6b547269306c843a0440d0c80acd55641b20498228` |
| frontend dist | `b8f5743397ffa284dbce0c0747fbb8981afcc2c7522b3e911e9ff642c5a32f09` |
| API bundle | `212e83c0…c41c` (**unchanged** — no backend change) |
| migration | `54` |

## AO. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**.

## AP. Installed Pilot

Installed and running: `/ready` 200, `54/54 up_to_date`.

## AQ. Human Validation Instructions

1. Open Atlas. Desktop sidebar must show **Radar** and **Notícias**; on mobile, the header shows ◎ and ▤.
2. Open **Radar** → confirm the summary, filters and cards, and that each card explains why it appears.
3. Click **ITSA4** → Asset Hub: header, position (1.000,54 cotas, custo médio R$ 8,08), Radar explanation,
   latest news.
4. From **Notícias**, click a ticker chip → same Asset Hub.
5. Press **← Voltar** → returns to the previous screen.
6. Restart Atlas and open `#/assets/<assetId>` directly → page loads.

## AR. Git Diff

| File | Change |
|---|---|
| `features/assets/view-model.ts` | new pure projection helpers |
| `routes/RadarRoute.tsx`, `routes/NewsRoute.tsx`, `routes/AssetHubRoute.tsx` | new pages |
| `App.tsx` | three routes |
| `layouts/AppLayout.tsx` | Radar/Notícias in desktop nav + mobile header shortcuts/titles |
| `features/portfolio/components/PositionsTable.tsx` | ticker becomes a hash link to the Asset Hub |
| `tests/app/app-24a-asset-hub-radar-news.test.tsx` | 13 tests |

## AS. Commits

`feat(APP-24A): Radar as main nav, canonical Asset Hub and asset-linked news` + this report.

## AT. Push

**`NOT_EXECUTED`.**

---

## AU. Final Verdict

> ### `APP_24A_ASSET_HUB_IMPLEMENTED`
> ### `APP_24A_RADAR_DISCOVERABILITY_IMPROVED`
> ### `APP_24A_RADAR_TO_ASSET_FLOW_IMPLEMENTED`
> ### `APP_24A_ASSET_NEWS_IMPLEMENTED`
> ### `APP_24A_CANONICAL_ASSET_NAVIGATION_IMPLEMENTED`
> ### `APP_24A_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24A_READY_FOR_HUMAN_UX_VALIDATION`

Peace-of-mind sentence: *the numbers the user sees on the Asset Hub are the same strings the certified engines
produced — the page only put them in the same room.*

## AV. Recommended APP-24B

`APP-24B — RADAR INTELLIGENCE & OPPORTUNITY RANKING`: extend the universe beyond portfolio assets (so "Fora da
carteira" becomes meaningful), sector peer comparison, signal history/evolution, watchlist, and richer news
context — while keeping the same rule: the engine computes, the UI explains.

Also recommended (separate, explicit): fix the pre-existing test/regex drifts found during regression, and the
documentary blob backup gap.
