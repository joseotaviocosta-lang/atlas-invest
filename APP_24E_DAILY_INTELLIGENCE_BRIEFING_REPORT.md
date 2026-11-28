# PROJECT ATLAS — APP-24E

# DAILY INTELLIGENCE BRIEFING — PORTFOLIO + RADAR + NEWS

- **Phase:** `APP-24E`
- **Mode:** Aggregation/presentation. **Zero financial changes, zero migrations.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+af6c6898bed4`
- **Migration:** **58/58** (unchanged)
- **Executed at:** `2026-11-28T19:20–19:30-03:00`

## Verdicts

- `APP_24E_DAILY_INTELLIGENCE_BRIEFING_IMPLEMENTED`
- `APP_24E_PORTFOLIO_RADAR_NEWS_AGGREGATION_IMPLEMENTED`
- `APP_24E_DAILY_CHANGE_DETECTION_IMPLEMENTED`
- `APP_24E_EXTERNAL_DISCOVERY_IN_BRIEFING_IMPLEMENTED`
- `APP_24E_NEWS_PRIORITIZATION_VALIDATED`
- `APP_24E_WATCHLIST_CONTEXT_IMPLEMENTED`
- `APP_24E_PARTIAL_FAILURE_RESILIENCE_VALIDATED`
- `APP_24E_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24E_READY_FOR_HUMAN_UX_VALIDATION`

---

## A. Executive Summary

The Today screen now opens with a **Daily Intelligence Briefing** that answers “what deserves my attention now?”
using only already-loaded read models: portfolio valuation, comparable Radar (owned + external by `marketScore`),
prioritized news, watchlist and catalog coverage.

There is **no new endpoint, no provider call and no write**. Opening Today does not run Radar, does not ingest the
market and does not create anything. “Atualizar resumo” only refetches the existing queries.

The briefing is deliberately quiet: 24h change detection, at most 5 Radar highlights, 3 external discoveries and
7 news items. If nothing changed, it says so instead of filling space.

---

## B. Baseline

| Item | Value |
|---|---|
| cataloged / eligible external | **11 / 5** |
| external snapshots | **0** (pending explicit analyses — not fabricated) |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| migrations | **58/58** |

## C. Existing Today Screen

Today already had hero cards, quick actions, portfolio health, contribution summary, opportunities preview and a
Radar tab (`RadarSection`). Those remain below the briefing for continuity; the briefing is the new first fold.
Overlap between the briefing and the old Radar tab is documented and is a candidate for later cleanup (APP-24E-R1).

## D. Information Inventory

| Source | Used for |
|---|---|
| `usePortfolioValuation` | value per currency, positions, stale quotes |
| `useOpportunityRadar` | highlights, external items, coverage flag, confidence |
| `usePortfolioNews` | prioritized news + 24h change |
| `useWatchlist` | watchlist context and news counts |
| `useMarketCatalogSummary` | pending instruments / coverage status |

No new data source was added.

## E. Briefing Architecture

`features/briefing/briefing-model.ts` (pure) + `features/briefing/DailyBriefing.tsx` (presentation), rendered at
the top of Today’s “Resumo” tab. Aggregation only; the Radar scorer, news canonicalizer and valuation engine are
untouched.

## F. Portfolio Summary

Compact strip: market value per currency (max 2, never summed across currencies), positions count, highlights,
external count, news in the last 24h, plus `Ver Radar →`. Values are the canonical serialized strings formatted by
`@atlas/ui`.

## G. Change Detection

Baseline is explicitly **“últimas 24 horas”** — no last-seen persistence was invented. Detected changes:

- PRIMARY news about owned assets in the last 24h (count);
- stale quotes (from the valuation summary);
- limited external coverage (provider).

If none: “Nenhuma mudança relevante detectada nas últimas 24 horas.” Score deltas are **not** shown in the
briefing (they require per-asset history; they remain in the Asset Hub).

## H. Radar Highlights

Up to 5 items, owned + external, sorted by `marketScore` (comparable metric); each shows ticker, owned/external
badge, top component (real engine factor) and confidence. No composed score is used for ordering.

## I. External Discoveries

Up to 3 external items with sector, marketScore, name, Hub link and watchlist star. If the catalog is thin:
“Cobertura externa ainda limitada pelo provedor.” With zero external: “Nenhum ativo externo elegível no momento.”
No position widget appears for external assets.

## J. Signal Changes

Not included in the briefing: the API does not expose per-asset deltas in the Radar payload, and fetching history
for every highlight would be N+1. Documented; deltas stay on the Asset Hub.

## K. News Prioritization

Priority ordering (deterministic, documented, not an investment score):

| Score | Rule |
|---|---|
| 100 | PRIMARY about an owned asset |
| 90 | PRIMARY about a watchlist asset |
| 80 | PRIMARY about another Radar asset |
| 70 | RELATED about an owned asset |
| 60 | RELATED about watchlist/Radar |
| 30 | other PRIMARY |
| 0 | MENTIONED (excluded) |

Dedup reuses `collapseNewsEvents`; ties broken by recency; max 7.

## L. Watchlist Context

Section renders only when the watchlist is non-empty: ticker, owned/external badge, quote, marketScore (from the
Radar item) and new-news count. Starring never changes scores; no position is implied.

## M. Data Quality

A single discreet line appears only when needed: stale quotes count, external coverage partial, pending catalog
instruments. It never dominates the page.

## N. Priority Model

Ordering only (see K). News relation + recency + ownership + watchlist + Radar membership. No recommendations, no
probability, no “investment score”.

## O. API

**No new endpoint.** The briefing consumes the existing read models. This avoids a god endpoint and keeps
authorization/caching where they already are.

## P. Partial Failure

Each block fails independently: Radar error → highlights replaced by a short message, news/portfolio continue;
news error → news block message, Radar/portfolio continue; zero external → honest empty state. Covered by tests.

## Q. Cache

React Query caches from the existing hooks; the briefing adds no new query keys. “Atualizar resumo” calls only
existing `refetch` functions — no provider ingestion, no Radar recomputation.

## R. Navigation

Ticker → Asset Hub; `Ver Radar →` → `/radar`; `Ver todas →` → `/news`; news opens the original article through the
safe external opener. Back returns to Today.

## S. Accessibility

Semantic links/buttons, keyboard reachable, 32–44 px touch targets for stars/actions, visible text labels for all
badges.

## T. Mobile

Sections stack in a single column (grid `auto-fit` collapses); summary strip wraps; no horizontal scroll.

## U. Performance

Uses already-cached queries; no additional HTTP requests on render; no N+1 (news/watchlist in memory). Snapshot
history is not queried per highlight.

## V. Persistence

None. No last-seen state, no briefing storage.

## W. Migration

None — 58 remains.

## X. Tests

`tests/app/app-24e-daily-briefing.test.tsx` — **8/8**:

- priority (owned PRIMARY > generic; watchlist > radar);
- highlights/external selection by marketScore;
- change detection (real vs empty);
- SSR sections, external discovery, limited coverage;
- Radar failure keeps news; news failure keeps Radar; zero external empty state.

Today layout suites — **21/21**. Typecheck **29/29**.

## Y. Financial Safety

Gate **0** · certification **0** · transactions **172** · reconstruction **1** · lots **3** · documentary **exit
2** · JHSF3/SAPR4 **0**. Opening Today performs zero writes.

## Z. Documentary Pending

Preserved.

## AA. Provider Boundary

No ingestion from Today; no provider calls on open; the universe refresh remains an explicit Radar action.

## AB. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+af6c6898bed4` |
| installer | 44,661,738 B · SHA-256 `7be996026bbfc28e51b06b70c8cc11e8f3236670c18c833e11dea2f224eafb91` |
| frontend dist | `b23fd2ddd39198a815d8f2a27dc80eb4bbee50c534d1fad693a2439c0c602ae4` |
| API bundle | `cbf9104f…1a18` (unchanged) |
| migrations | `58` |

## AC. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched
(`5F65368A…`).

## AD. Installed Pilot

`/ready` 200 · `58/58 up_to_date`.

## AE. Human Validation Instructions

1. Open **Hoje** → the briefing must be the first block, with the day’s date and “Atualizar resumo”.
2. Confirm the compact summary (value, positions, highlights, external, 24h news).
3. “O que mudou” must reflect only real signals or state that nothing relevant changed.
4. Radar highlights ≤5, ordered by market score; external discoveries ≤3 with star and Hub link.
5. News prioritized (owned PRIMARY first), no duplicates.
6. Star an external asset from the briefing → `Acompanhando` section and Radar filter reflect it.
7. If Radar or news is unavailable, the rest still renders.
8. Confirm no position/transaction was created and that opening Today triggers no provider call (only cached reads).

## AF. Git Diff

| File | Change |
|---|---|
| `features/briefing/briefing-model.ts` | priority, selection, change detection (pure) |
| `features/briefing/DailyBriefing.tsx` | briefing UI |
| `routes/TodayRoute.tsx` | briefing at the top of the Resumo tab |
| `tests/app/app-24e-daily-briefing.test.tsx` | 8 tests |

## AG. Commits

`feat(APP-24E): daily intelligence briefing on Today (portfolio, Radar, news, watchlist, data quality)` + this
report.

## AH. Push

**`NOT_EXECUTED`.**

---

## AI. Final Verdict

> ### `APP_24E_DAILY_INTELLIGENCE_BRIEFING_IMPLEMENTED`
> ### `APP_24E_PORTFOLIO_RADAR_NEWS_AGGREGATION_IMPLEMENTED`
> ### `APP_24E_DAILY_CHANGE_DETECTION_IMPLEMENTED`
> ### `APP_24E_EXTERNAL_DISCOVERY_IN_BRIEFING_IMPLEMENTED`
> ### `APP_24E_NEWS_PRIORITIZATION_VALIDATED`
> ### `APP_24E_WATCHLIST_CONTEXT_IMPLEMENTED`
> ### `APP_24E_PARTIAL_FAILURE_RESILIENCE_VALIDATED`
> ### `APP_24E_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24E_READY_FOR_HUMAN_UX_VALIDATION`

The honest sentence:

> The morning screen now answers “what changed and what deserves attention?” without opening five tabs — and when
> nothing changed, it has the courage to say so.

### Pending (recorded, not fabricated)

- External signal history in the owner DB still has **0** snapshots; the external delta appears after two explicit
  Radar analyses.
- Briefing and the legacy Radar/opportunities blocks coexist on Today; consolidating them is an APP-24E-R1
  candidate.

## AJ. Recommended Next Phase

- **APP-24D — Radar change alerts** (news + score deltas from the snapshots now exist).
- **APP-24E-R1 — Today consolidation/personalization** (remove legacy duplicated blocks).
- **APP-24C-R2 — more external coverage** (peer depth still thin).
