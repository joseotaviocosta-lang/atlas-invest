# PROJECT ATLAS — APP-24A-R1

# RADAR UX REFINEMENT + NEWS DEDUPLICATION + ASSET RELEVANCE

- **Phase:** `APP-24A-R1`
- **Mode:** UX/refinement. **Zero financial changes, zero migrations.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+1cd9fe09dfc2`
- **Migration:** **54/54**
- **Executed at:** `2026-11-27T18:00–18:20-03:00`

## Verdicts

- `APP_24A_R1_RADAR_VISUAL_DENSITY_IMPROVED`
- `APP_24A_R1_RADAR_DARK_MODE_CONTROLS_FIXED`
- `APP_24A_R1_OUTSIDE_PORTFOLIO_DISCOVERY_IMPROVED`
- `APP_24A_R1_NEWS_DEDUPLICATION_IMPLEMENTED`
- `APP_24A_R1_NEWS_ASSET_RELEVANCE_IMPROVED`
- `APP_24A_R1_MULTI_ASSET_MAPPING_VALIDATED`
- `APP_24A_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24A_R1_READY_FOR_HUMAN_UX_VALIDATION`

---

## A. Executive Summary

Two defects were **root-caused in the engine**, not guessed in the UI:

1. **Duplicates** — the canonicalizer clusters **per ticker**. The same article fetched for `BBAS3` and
   `B3SA3` passes `hasSharedTicker` for neither cluster, so it becomes **two canonical events** with the same
   headline/URL.
2. **False asset links** — `determineAssetRelevance()` marks PRIMARY with
   `firstHalf.includes(tick)`, a raw substring test. `XP` matches "e**xp**ortação"; `B3` matches inside `B3SA3`.

APP-24A-R1 corrects both at the projection layer (non-destructive), refines the Radar card hierarchy, fixes the
white native controls, and makes "outside the portfolio" explicit.

| Area | Before | After |
|---|---|---|
| Radar controls | white native `<select>` on dark UI | dark surface + `color-scheme: dark` + focus ring |
| Radar card | 8 information layers at once | 5 compact layers; details live on the Asset Hub |
| Stale badge | "Dados desatualizados" on almost every card | "Cotação defasada" (muted) — it was **quote** freshness |
| Filters | lost on navigation | persisted in the URL (`q`, `scope`, `sort`) |
| News list | 395 raw events, duplicate articles | collapsed by canonical URL → title/12h bucket |
| Asset Hub news | every event mentioning the ticker | PRIMARY + RELATED only; MENTIONED excluded |
| Chips | all looked equal | PRIMARY solid, RELATED outline, MENTIONED dashed + not clickable |

---

## B. Human Findings Baseline

The partial visual homologation reported: filters white, cards dense, stale dominating, outside-portfolio
unclear, duplicated news, over-broad asset association, short-ticker false positives. All were reproduced in the
code paths below.

## C. Radar Dark Mode Issue

Root cause: the `<select>`/`<input>` elements had no theme styles, so WebView2 rendered native white controls.

Fix: a shared `controlStyle` (surface background, `colors.border`, `colors.textPrimary`, 38 px height, same
radius/padding/typography) plus `colorScheme: 'dark'` — this is what makes the **native dropdown** dark in
Chromium/WebView2 — and explicit focus/blur handlers for the `accent` border + soft ring.

## D. Radar Card Density

Old card: identity, name, price, score, confidence, stale, quantity, 4 component chips, positives list, risks
list, footer. New hierarchy:

1. ticker · type · `Na carteira`/`Fora da carteira` · `Destaque`
2. name · price · change
3. `Score` · confidence · quote-freshness note
4. **Por que apareceu:** up to 3 engine components (`Valuation 80 · Momentum 60 · …`)
5. up to 2 favorable factors and 1 attention point

Footer: `Ver ativo →` + analysis timestamp. Secondary detail moved to the Asset Hub (no information deleted).

## E. Radar Discovery Outside Portfolio

- Summary now shows **Fora da carteira** count.
- Filter labels: `Todos · Na carteira · Fora da carteira · Destaques`.
- A **Destaques fora da sua carteira** strip appears when the ranked universe contains unowned HIGH-confidence
  assets (top 3, clickable).
- **Honest limitation:** the current engine evaluates **portfolio assets only**, so this strip is empty today and
  is hidden rather than fabricated. Broadening the universe is APP-24B.

## F. Stale Data Semantics

Audited in `packages/market-data/src/opportunity-radar/engine.ts`:

```ts
dataFreshness: input.quoteFreshness ?? 'UNKNOWN'
```

It is **quote freshness**, not analysis age and not fundamentals. Because quotes are EOD, most assets are `STALE`
(D-1), which made the badge dominate. Decision: keep the signal, lower its visual priority and rename it
**"Cotação defasada"** with a tooltip; the analysis timestamp stays in the footer.

## G. News Duplicate Root Cause

`canonicalizeNewsEvents` merges clusters only when `hasSharedTicker` is true (plus 48 h + Jaccard ≥ 0.30).
The pipeline fetches per ticker, so a multi-asset article creates one cluster per ticker. Provider mirrors with
different URLs and slightly different headlines can also fail the 0.30 similarity.

## H. Dedup Strategy

Non-destructive, in `features/assets/news-model.ts`:

1. **canonical URL** (lowercase host, strip `www`, tracking params, fragment, trailing slash) → merge;
2. **normalized title + 12 h bucket** → merge provider mirrors;
3. merging **unions** `primaryTickers`, `secondaryTickers`, `assets` and sources (nothing is deleted).

Duplicate example from the finding — *"Banco do Brasil (BBAS3) dispara 11% e B3 (B3SA3) salta 11,7%"* — now
renders once with **both** assets.

## I. News-Asset Mapping Root Cause

`determineAssetRelevance()`:

```ts
if (firstHalf.includes(tick) || (baseSymbol.length >= 4 && firstHalf.includes(baseSymbol)))
```

Substring, no word boundaries, and `baseSymbol` is only guarded for length ≥ 4. Short tickers (`XP`, `B3`) match
inside words and are promoted to PRIMARY.

## J. Primary/Related/Mentioned Model

Derived per event/ticker at the projection layer:

| Relation | Rule |
|---|---|
| `PRIMARY` | ticker (or a controlled issuer alias) appears as a **token** in the headline |
| `RELATED` | appears as a token in the summary, or the issuer alias appears in the headline |
| `MENTIONED` | only present in the ticker arrays |

Asset Hub shows **PRIMARY + RELATED**. The general page shows all three, with chips reflecting strength.

## K. Short Ticker Handling

`hasToken()` scans occurrences and requires non-alphanumeric boundaries on both sides.

- `XP` in "exportação" → **no** (previously PRIMARY, now MENTIONED → excluded from the Hub).
- `B3` in "B3SA3" → **no** (the `B3SA3` token is matched on its own).
- Controlled aliases (only for tickers already present on the event): `BBAS3` → "banco do brasil", `B3SA3` → "b3",
  `PETR3/PETR4` → "petrobras", `ITSA4` → "itausa/itau", `ITUB4` → "itau unibanco", `VALE3` → "vale",
  `XP` → "xp inc/xp investimentos".

## L. Multi-Asset Handling

Collapsing unions the tickers, and both chips are shown. On the general page every ticker is classified
independently, so a BBAS3 + B3SA3 article shows both as PRIMARY.

## M. Asset Hub News Filtering

`relevantNewsForAsset()` returns PRIMARY + RELATED only, sorted by publication. Each item displays a
`Assunto principal` / `Relacionado` badge. The empty state remains
"Nenhuma notícia recente encontrada para este ativo."

## N. UI Changes

- Radar: dark controls, compact cards, outside-portfolio strip, URL-persisted filters, quote-stale label.
- News: collapsed list, relation badges on tabs result, strength-aware chips (solid/outline/dashed), shorter
  summary clamp, fewer visual levels.
- Asset Hub: relation badge per news item, count reflects relevant items only.

## O. API Changes

**None.** No endpoint, DTO or engine contract changed.

## P. Persistence Changes

**None.** No migration; dedup and relations are derived per request from the existing payload (no destructive
cleanup, historical rows untouched).

## Q. Tests

New `tests/app/app-24a-r1-radar-news-relevance.test.tsx` — **16/16**:
dedup (tracking params, multi-ticker union, mirror titles, >12 h no-merge, source preservation), relations
(primary, multi-asset, summary-only, mentioned, short-ticker, alias, Hub exclusion), Radar (dark controls,
outside scope via URL, compact hierarchy, quote-stale label).

Total across the two APP-24A suites: **29/29**. Typecheck **29/29**.

**Pre-existing failures (not caused by this phase):** the same 9 app files and 12 architecture tests that already
failed on the untouched baseline (verified earlier with `git stash`), including `mobile-shell`'s PositionsTable
test. Left untouched.

## R. Performance

One pass per news payload (395 items ≈ O(n) with two maps), memoized in the route. No N+1, no extra request.
Collapsed list caps rendering at 50 (general) / 10 (Hub).

## S. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
ITSA4 `1000.54 / 8084.3632 / 8.08 / 1604` unchanged. No write endpoint is called by any new flow.

## T. Documentary Pending State

Preserved: 2 synthetic artifacts, `DOCUMENT_CONFLICT_REQUIRES_REVIEW`, HV02 audit **exit 2**
(`REAL_DOCUMENT_NOT_UPLOADED`). `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` untouched.

## U. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+1cd9fe09dfc2` |
| installer | 44,609,398 B · SHA-256 `95ad77258f3767752e8fae9f646af115746a54acca7a4f4d576ba380ca541510` |
| frontend dist | `8e5ed1892a77af45c5214cbb3cd381641e93871dda3716e45d44875e8853dc13` |
| API bundle | `212e83c0…c41c` (**unchanged**) |
| migration | `54` |

## V. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## W. Human Validation Instructions

**Radar**

1. Open **Radar** → select boxes and search must be dark (no white native controls), with a visible focus ring.
2. Cards should scan in 5 layers; `Por que apareceu` shows compact `Label value` pairs.
3. Filter **Fora da carteira**: the strip *Destaques fora da sua carteira* appears when the universe has unowned
   assets (today's engine may legitimately return none).
4. Change filters, open an asset, press **← Voltar** → filters must be preserved.

**News**

5. No repeated headline: the BBAS3/B3SA3 article appears once, with both chips.
6. Chips: solid = assunto principal, outline = relacionado, dashed = apenas mencionado (not clickable).
7. Search a short ticker case (XP) — articles only mentioning it in the text must not appear as primary on the
   Asset Hub.

**Asset Hub**

8. ITSA4/BBAS3/B3SA3 news lists contain only relevant items; Radar explanation remains intact.

## X. Git Diff

| File | Change |
|---|---|
| `features/assets/news-model.ts` | new: URL/title dedup, boundary relevance, aliases |
| `routes/RadarRoute.tsx` | dark controls, compact card, URL filters, outside strip, stale label |
| `routes/NewsRoute.tsx` | collapsed list, relation badges, strength-aware chips |
| `routes/AssetHubRoute.tsx` | PRIMARY+RELATED filter and relation badges |
| `tests/app/app-24a-r1-radar-news-relevance.test.tsx` | 16 tests |
| `tests/app/app-24a-asset-hub-radar-news.test.tsx` | assertion updated to the new card labels |

## Y. Commits

`feat(APP-24A-R1): radar dark controls and compact cards, news dedup and asset relevance` + this report.

## Z. Push

**`NOT_EXECUTED`.**

---

## AA. Final Verdict

> ### `APP_24A_R1_RADAR_VISUAL_DENSITY_IMPROVED`
> ### `APP_24A_R1_RADAR_DARK_MODE_CONTROLS_FIXED`
> ### `APP_24A_R1_OUTSIDE_PORTFOLIO_DISCOVERY_IMPROVED`
> ### `APP_24A_R1_NEWS_DEDUPLICATION_IMPLEMENTED`
> ### `APP_24A_R1_NEWS_ASSET_RELEVANCE_IMPROVED`
> ### `APP_24A_R1_MULTI_ASSET_MAPPING_VALIDATED`
> ### `APP_24A_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24A_R1_READY_FOR_HUMAN_UX_VALIDATION`

The honest sentence: *the ticker on a news card now means "this article is about this asset", not "this string
appeared somewhere in the text" — and a repeated article is one article.*

## AB. Recommended Next Phase

- Human validation of this refinement (Radar scan + news quality on ITSA4, BBAS3, B3SA3, XP).
- Then, if the UI holds: **APP-24B — Radar Intelligence & Opportunity Ranking** (universe beyond the portfolio,
  signal history, watchlist, sector peers).
- Separately and explicitly: fix the pre-existing test/architecture drift and the documentary blob backup gap.
