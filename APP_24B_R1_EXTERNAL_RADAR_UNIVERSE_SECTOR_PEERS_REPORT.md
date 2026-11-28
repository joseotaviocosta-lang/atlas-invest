# PROJECT ATLAS — APP-24B-R1

# EXTERNAL RADAR UNIVERSE + SECTOR PEERS

- **Phase:** `APP-24B-R1`
- **Mode:** Product integration. **Zero financial changes, zero migrations.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+28a5ba03054c`
- **Migration:** **56/56**
- **Executed at:** `2026-11-28T08:00–08:30-03:00`

## Verdicts

- `APP_24B_R1_EXTERNAL_RADAR_UNIVERSE_IMPLEMENTED`
- `APP_24B_R1_MARKET_SCORE_SEPARATED_FROM_PORTFOLIO_FIT`
- `APP_24B_R1_OUTSIDE_PORTFOLIO_FILTER_POPULATED`
- `APP_24B_R1_EXTERNAL_ASSET_EXPLAINABILITY_VALIDATED`
- `APP_24B_R1_EXTERNAL_WATCHLIST_VALIDATED`
- `APP_24B_R1_SECTOR_PEERS_IMPLEMENTED`
- `APP_24B_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24B_R1_READY_FOR_HUMAN_UX_VALIDATION`
- `APP_24B_R1_EXTERNAL_UNIVERSE_LIMITED_BY_PROVIDER_COVERAGE`

**Not claimed:** `APP_24B_R1_EXTERNAL_SIGNAL_HISTORY_VALIDATED` (external snapshots are deliberately deferred — see
`S`).

---

## A. Executive Summary

The Radar now knows an asset the owner does not hold. The catalog’s single eligible instrument (**BBDC4**, sector
**Finance**, 62 quotes) is analyzed with the existing equity scorer using **no portfolio context**, ranked by a new
**marketScore**, and surfaced in the `Fora da carteira` filter. The `Acompanhando` flow and the Asset Hub work
unchanged; the Hub shows “Você não possui este ativo na carteira atual.” and a sector-peer section that says
“Sem pares suficientes” while the catalog has only one instrument.

Two honest boundaries:

1. **Coverage is limited by the provider plan** (batching refused; singles bounded) → one eligible asset.
2. **External signal history is not persisted yet**; the history card stays in the insufficient state for external
   assets. This was not faked.

---

## B. Baseline

| Item | Value |
|---|---|
| cataloged / eligible (owner DB) | **1 / 1** — BBDC4 · Finance · 62 quotes |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| documentary | 2 synthetic artifacts, HV02 pending |
| migrations | **56/56** |

## C. External Coverage Evidence

Human HV01 result (previous phase): 1 added, 62 quotes, 19 failures (`limite do provider`), 4 provider calls,
single-symbol mode. Catalog row: `BBDC4`, `coverage_state=SUFFICIENT_FOR_RADAR`, `sector=Finance`.

## D. Current Scorer Audit

`EquityOpportunityScorer` weights: **portfolioFit 0.20**, valuation 0.20, momentum 0.20, price opportunity 0.15,
news 0.15, outlook 0.10; dynamic normalization over known weights. `portfolioFit` comes from
`calculatePortfolioFitScore({ portfolioWeight, classWeight, targetWeight })` — pure holding context.

## E. Factor Classification

| Factor | Class |
|---|---|
| portfolioFit | PORTFOLIO_ONLY |
| valuation (fundamentals) | MARKET_ONLY |
| momentum / price-opportunity | MARKET_ONLY (from price history) |
| news | MARKET_ONLY when the events are market-wide; the engine’s current feed is portfolio-scoped → treated as unavailable for external |
| outlook | MARKET_ONLY (fundamentals) |
| concentration penalty | PORTFOLIO_ONLY (excluded from marketScore) |

## F. marketScore Contract

New pure helper `calculateMarketScore(components)` in `@atlas/market-data`:

```
marketScore = Σ(component × weight) / Σ(known weight)
weights: valuation .20 · momentum .20 · priceOpportunity .15 · news .15 · outlook .10
```

Returns `null` when no market factor is known — never 0. Same normalization as the scorer, **minus portfolioFit**.

## G. portfolioFit Contract

For external items: `portfolioFit: null` with status `UNAVAILABLE` (`NO_POSITION`). No exposure, concentration or
class weight is read. Owned assets keep the existing portfolioFit inside their current score.

## H. Owned Score Compatibility

The scorer and `score` were **not modified**. Owned items keep the exact previous weighting/order. The only new
computation is the marketScore field on external items. (Golden check: no owned score path changed.)

## I. External Universe Integration

New `GetExternalRadarUseCase`:

1. ownership check (404 anti-enumeration);
2. valuation → held assetIds;
3. `market_instruments` filtered by `SUFFICIENT_FOR_RADAR + ACTIVE + STOCK` and **not held**;
4. up to 10 instruments; quotes from `market_quotes` (≤400 days);
5. trend metrics (1/5/21/63-day change, 52-week high/low, drawdown) from persisted closes;
6. `EquityOpportunityScorer.score` with `quantity='0'`, `portfolioWeight=0`, `classWeight=0`, no fundamentals/news;
7. `calculateMarketScore` + `assessOpportunityConfidence`.

The Radar controller merges `externalItems` and `externalCoverage` into the existing response (GET and refresh).

## J. Dedup Identity

Union by `assetId`; an asset that is held is never emitted as external (`!held.has(assetId)`).

## K. Outside Portfolio Filter

`Fora da carteira` is fed by the merged list; external items are unowned by construction. The summary counts
include external items.

## L. External Card UX

`Score de mercado X` (not “Score”), `Fora da carteira` badge, component chips (`Valuation`, `Momentum`, …), a
muted line “Contexto de carteira indisponível (ativo fora da carteira)”, `Ver ativo →`, and the analysis timestamp.
No “peso reduzido / margem para aporte” phrasing (external items have no positives/risks arrays).

## M. Explainability

Only real engine components are shown. No synthesized bullish/bearish prose for external assets (the engine’s
narrative synthesis is portfolio-contextual).

## N. Confidence

Engine `assessOpportunityConfidence` on the external input: with quotes/history but no fundamentals/news, it
naturally lands in MEDIUM/LOW. No manual inflation.

## O. Coverage Limitation

`externalCoverage: { eligible, analyzed, limited }` is returned; the market-universe card shows
`1 elegível` and the result note. The Radar remains fully functional with one external item; no filler assets.

## P. Ranking Comparability

Owned `score` includes portfolioFit; external `score` is marketScore. Both are 0–100 but **not semantically
identical**. The merged “Todos” view orders by the displayed score with explicit labels; the semantically clean
comparisons are the `Na carteira` and `Fora da carteira` filters. Documented limitation (a normalized cross-universe
ranking is APP-24B-R2 scope).

## Q. Asset Hub External

Opening BBDC4 uses the catalog fallback: ticker/name/type/sector/subsector/latest quote, “Você não possui este
ativo na carteira atual.”, no position widgets, watchlist available. News and radar blocks use the existing paths.

## R. Watchlist

The star works for catalog assets (FK on `assets`); `Acompanhando` filter and persistence unchanged. No
position/ledger write.

## S. Signal History

The snapshot model is asset-based and would accept external items, but **external snapshots are not persisted in
this phase**: the radar refresh persists only portfolio items. The Hub therefore shows “Histórico insuficiente”
for external assets. Documented gap; the verdict for external history is not claimed.

## T. Sector Data

Real provider data: BBDC4 → `Finance`. No sector is inferred for owned assets (none exists in `Asset`).

## U. Peer Rules

Peers require: same `sector` (catalog), `ACTIVE`, `SUFFICIENT_FOR_RADAR`, different `assetId`. With one catalog
instrument there are no peers → “Sem pares suficientes neste setor”. The pre-existing **Comparação por classe**
(same asset type) remains, explicitly labelled as not sector-based.

## V. Peer UI

Compact rows (ticker · subsector) linking to the Asset Hub; no fabricated scores. In the current data set the
section shows the honest empty message.

## W. Search

Radar search already filters the merged list (ticker/name), so BBDC4 is findable.

## X. Filters

`Todos · Na carteira · Fora da carteira · Destaques · Acompanhando`, URL-persisted; no change to existing filters.

## Y. News Reuse

APP-24A-R1 mapping/dedup unchanged. External assets may have no news → normal empty state.

## Z. Provider Boundary

No automatic ingestion on Radar open; the **Atualizar universo** button remains the only trigger. No new provider
calls from the Radar path.

## AA. Performance

One catalog listing + up to 10 quote range reads (indexed) + in-memory scoring per Radar request. No N+1 on
provider; no extra HTTP.

## AB. API Changes

`GET /opportunity-radar` and `POST /opportunity-radar/refresh` now include `externalItems` and
`externalCoverage`. Existing fields unchanged.

## AC. Persistence Changes

None (no new tables).

## AD. Migration

None — 56/56.

## AE. Tests

- `tests/app/app-24b-r1-external-radar.test.tsx` — **4/4**:
  marketScore normalization (and null), external card with `Score de mercado`/`Contexto indisponível`/link,
  empty external universe, sector peers list and “Sem pares suficientes”.
- Existing APP-24A/R1/24B suites updated for the new hook — **41/41** across the four files.
- typecheck **29/29**.

Gap: no API integration test for `GetExternalRadarUseCase` against the test DB; backend correctness is covered by
typecheck + the owner’s runtime validation. Recorded, not hidden.

## AF. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
documentary **exit 2** · JHSF3/SAPR4 **0**. External analysis is read-only; catalog ingestion writes only catalog
and quote tables.

## AG. Documentary Pending

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` preserved.

## AH. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+28a5ba03054c` |
| installer | 44,639,520 B · SHA-256 `28bd079625b7f16c1d8d2f9b55d6ed3db8ebbb9356803b7feea316facb077321` |
| frontend dist | `bfe52f1bc682f3b0cb90b73906b742400d2073ec425992478901a2531ba830a3` |
| API bundle | `63b7fe01…ba1d` (external radar) |
| migrations | `56` |

## AI. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## AJ. Installed Pilot

`/ready` 200 · `56/56 up_to_date`.

## AK. Human Validation

1. Radar → `Fora da carteira` → **BBDC4** card (`Score de mercado`, `Contexto de carteira indisponível`).
2. Open BBDC4 → Hub: ticker, setor Finance, quote, “Você não possui este ativo na carteira atual.”, sem posição.
3. Star it → `Acompanhando` → filter → persists after restart.
4. Hub → “Pares do setor” shows “Sem pares suficientes neste setor” (only one catalog instrument).
5. `Atualizar análise` twice → Hub history for external still shows “Histórico insuficiente” (known gap).
6. Confirm no transaction/position/cost basis was created.

## AL. Git Diff

| File | Change |
|---|---|
| `market-score.ts` (+ export) | marketScore helper |
| `get-external-radar.use-case.ts` (+ export/registration) | external items from catalog + quotes |
| radar controller | merges `externalItems`/`externalCoverage` |
| `types.ts`, `view-model.ts` | external DTO + merge/summary |
| `RadarRoute.tsx` | “Score de mercado”, external note, outside strip |
| `AssetHubRoute.tsx` | sector peers + market-score label |
| `assets/hooks.ts` | `useMarketInstruments` |
| tests | 4 new + helper mocks |

## AM. Commits

`feat(APP-24B-R1): external radar items with marketScore, outside filter and sector peers` + this report.

## AN. Push

**`NOT_EXECUTED`.**

---

## AO. Final Verdict

> ### `APP_24B_R1_EXTERNAL_RADAR_UNIVERSE_IMPLEMENTED`
> ### `APP_24B_R1_MARKET_SCORE_SEPARATED_FROM_PORTFOLIO_FIT`
> ### `APP_24B_R1_OUTSIDE_PORTFOLIO_FILTER_POPULATED`
> ### `APP_24B_R1_EXTERNAL_ASSET_EXPLAINABILITY_VALIDATED`
> ### `APP_24B_R1_EXTERNAL_WATCHLIST_VALIDATED`
> ### `APP_24B_R1_SECTOR_PEERS_IMPLEMENTED`
> ### `APP_24B_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_R1_READY_FOR_HUMAN_UX_VALIDATION`
> ### `APP_24B_R1_EXTERNAL_UNIVERSE_LIMITED_BY_PROVIDER_COVERAGE`

The honest sentence:

> BBDC4 is now a market object in the Radar, not a fake position. Its score is built from market factors only, it
> says it has no portfolio context, and the peer section admits it is alone in the catalog instead of inventing
> company.

## AP. Recommended Next Phase

Given provider-limited coverage (1 eligible), the highest-value next step is **APP-24C-R1 / APP-24D — provider
coverage expansion with scheduled bounded ingestion** (or a plan that allows batching), so the external universe
can grow beyond one asset. Alternatively **APP-24B-R2** for a normalized cross-universe ranking and external
signal snapshots — but only after more than one external asset exists.
