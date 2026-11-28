# PROJECT ATLAS — APP-24E-R1

# TODAY CONSOLIDATION & LEGACY BLOCK CLEANUP

- **Phase:** `APP-24E-R1`
- **Mode:** UX consolidation. **Zero financial changes, zero migrations, zero API changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+13a6cec62ec1`
- **Migration:** **58/58**
- **Executed at:** `2026-11-28T20:00–20:20-03:00`

## Verdicts

- `APP_24E_R1_TODAY_LEGACY_DUPLICATION_REMOVED`
- `APP_24E_R1_DAILY_BRIEFING_CONSOLIDATED`
- `APP_24E_R1_RADAR_DUPLICATION_REMOVED`
- `APP_24E_R1_NEWS_DUPLICATION_REMOVED`
- `APP_24E_R1_DATA_QUALITY_DUPLICATION_REMOVED`
- `APP_24E_R1_LEGACY_NAVIGATION_PRESERVED`
- `APP_24E_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24E_R1_READY_FOR_HUMAN_UX_VALIDATION`

---

## A. Executive Summary

Today is now **one page**: the approved briefing first, macro context second, and the unique contribution
workflows behind their tabs. The legacy dashboard that repeated patrimônio, positions, Radar and news below the
briefing is gone, and the Radar tab was removed in favor of the canonical `/radar` route.

No data was lost: the monthly contribution summary moved into **Aportes**, monthly history stayed in **Histórico**,
and every destination is now reachable through links (`Ver Carteira`, `Ver Radar`, `Ver Notícias`, tickers → Asset
Hub).

---

## B. Human UX Finding

After the briefing, the old dashboard restarted: “Patrimônio atual”, “Ativos em carteira”, “Compras no mês”,
alerts and an embedded Radar section. Two stacked experiences, duplicated warnings and redundant scrolling.

## C. Existing Today Inventory

| Block | Class | Decision |
|---|---|---|
| `DailyBriefing` | new core | keep (first fold) |
| `TodayHeroCards` (patrimônio/ativos/compras/alertas) | A duplicate | removed |
| `TodayQuickActions` | A/C navigation duplicate | removed |
| `TodayPortfolioHealth` | A duplicate (briefing quality) | removed |
| `TodayOpportunitiesPreview` | A duplicate (Radar) | removed |
| `PositionsTable` + `DocumentaryExceptionsBanner` | A duplicate (Carteira) | removed; link to Carteira added |
| `MacroIndicatorsGrid` | B unique | kept in Resumo |
| `TodayContributionSummary` (compras do mês) | B unique | **moved to Aportes** |
| `DecisionBriefSection` | B unique | kept in Aportes |
| `MonthlyProgressTimelineSection` + `HistoricalContributionInsightsSection` | B unique | kept in Histórico |
| Radar tab + `RadarSection` | A duplicate | removed; `Ver Radar →` |
| Alerts card | D/C | removed; header notification bell remains |

## D. Duplicate Blocks

Patrimônio/ativos (briefing summary), Radar (briefing highlights + canonical route), news (briefing), positions
table (Carteira), quality warnings (briefing). None of them renders twice now.

## E. Unique Legacy Blocks

Monthly contribution summary, monthly timeline, historical insights and the decision brief are unique and were
preserved (Aportes/Histórico).

## F. Tab Audit

Before: Resumo · Aportes · Histórico · Radar. After: **Resumo · Aportes · Histórico**. Tabs were local state (no
URL), so no deep link broke; `/today` is unchanged.

## G. Radar Tab Decision

Removed. Radar has a canonical route; the briefing links to it and already shows highlights and external
discoveries. Keeping a duplicate full Radar inside Today was the main source of the stacked experience.

## H. Aportes Decision

Kept, and it now hosts the unique “compras do mês” summary (previously on Resumo). Decision brief stays there.

## I. Histórico Decision

Kept unchanged (monthly timeline + historical insights); it does not duplicate the briefing.

## J. Summary Consolidation

The briefing summary is the only patrimônio/top-line surface on Today. A “Ver Carteira →” link replaces the
embedded positions table.

## K. Radar Consolidation

Only the briefing highlights (≤5) and external discoveries (≤3) remain. No second Radar list.

## L. News Consolidation

Only the prioritized briefing list (≤7) remains. `Ver Notícias →` opens the full page.

## M. Data Quality Consolidation

One discreet line. Stale quotes were removed from “O que mudou” (they are a state, not a change); the external
coverage note lives only in the external section; the header keeps the D-1 badge.

## N. Legacy Block Removal

Six legacy blocks and one tab removed; no unique information deleted.

## O. Navigation Preservation

- `Ver Carteira →`, `Ver Radar →`, `Ver Notícias →` in the briefing summary;
- tickers → Asset Hub;
- news → original article;
- Aportes/Histórico tabs intact.

## P. Route Compatibility

No route changed. Tabs were not URL-addressable before; `/today` still renders the consolidated screen. No redirect
table was necessary.

## Q. Accessibility

Tabs remain semantic with the existing keyboard behavior; removed blocks had no unique focusable actions; links are
standard anchors.

## R. Mobile

Fewer blocks = shorter single-column page. The briefing already wraps; the removed tables were the widest elements.

## S. Performance

Fewer components on Today (no positions table, no Radar/news duplicates). No new queries; the removed blocks were
the heavier ones.

## T. Tests

`tests/app/app-24e-r1-today-consolidation.test.tsx` — **5/5** structural guards (briefing present, legacy blocks
absent, Radar tab gone, unique content preserved, stale no longer a “change”).
Briefing + Today suites — **26/26**. Typecheck **29/29**.

## U. Financial Safety

Gate **0** · certification **0** · transactions **172** · reconstruction **1** · lots **3** · documentary **exit
2** · JHSF3/SAPR4 **0**. No writes.

## V. Provider Boundary

Today still performs no ingestion/provider call; “Atualizar resumo” only refetches.

## W. API Changes

None.

## X. Migration

None — 58/58.

## Y. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+13a6cec62ec1` |
| installer | 44,632,661 B · SHA-256 `3900f7ef27ddd49e7966fc8edda052ccf86cb8a088e079205bcab32ead5ec4d2` |
| frontend dist | `f93512f074f35237ecaeef8b2bc3a666228910c8c14b6bed8f336668e36ada51` |
| API bundle | `cbf9104f…1a18` (unchanged) |
| migrations | `58` |

## Z. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched.

## AA. Human Validation Instructions

1. Open **Hoje** → briefing first fold unchanged.
2. Scroll to the end: no “Patrimônio atual”, no positions table, no second Radar, no second news list.
3. Confirm Aportes shows the monthly contribution summary + decision brief.
4. Confirm Histórico still shows the timeline/insights.
5. Click `Ver Carteira →`, `Ver Radar →`, `Ver Notícias →`, a ticker and a news item.
6. Confirm the page ends after macro context (Resumo) or the tab content.
7. Confirm no provider call occurs on open (only cached reads).

## AB. Git Diff

| File | Change |
|---|---|
| `routes/TodayRoute.tsx` | legacy blocks removed; Radar tab removed; contribution summary moved to Aportes; macro kept |
| `features/briefing/DailyBriefing.tsx` | Carteira/Radar/Notícias links; quality dedup |
| `features/briefing/briefing-model.ts` | stale quotes no longer counted as a change |
| `tests/app/app-24e-r1-today-consolidation.test.tsx` | structural guards |

## AC. Commits

`feat(APP-24E-R1): consolidate Today around the briefing and remove legacy duplicated blocks` + this report.

## AD. Push

**`NOT_EXECUTED`.**

---

## AE. Final Verdict

> ### `APP_24E_R1_TODAY_LEGACY_DUPLICATION_REMOVED`
> ### `APP_24E_R1_DAILY_BRIEFING_CONSOLIDATED`
> ### `APP_24E_R1_RADAR_DUPLICATION_REMOVED`
> ### `APP_24E_R1_NEWS_DUPLICATION_REMOVED`
> ### `APP_24E_R1_DATA_QUALITY_DUPLICATION_REMOVED`
> ### `APP_24E_R1_LEGACY_NAVIGATION_PRESERVED`
> ### `APP_24E_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24E_R1_READY_FOR_HUMAN_UX_VALIDATION`

The honest sentence:

> Today finally reads like one page instead of two products stacked on top of each other.

## AF. Recommended Next Phase

`APP-24D — Radar change alerts & attention signals` (score deltas, highlight entry/exit, priority news, watchlist
alerts), now that Today has a single, stable briefing surface.
