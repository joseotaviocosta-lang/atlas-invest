# PROJECT ATLAS — APP-24B

# RADAR INTELLIGENCE & OPPORTUNITY DISCOVERY

- **Phase:** `APP-24B`
- **Mode:** Discovery audit + partial delivery. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+1a54cb9bca9a`
- **Migration:** **55/55** (migration 55 adds `radar_snapshots`)
- **Executed at:** `2026-11-27T19:20–20:00-03:00`

## Verdicts

**Delivered and validated**

- `APP_24B_SIGNAL_HISTORY_IMPLEMENTED`
- `APP_24B_WATCHLIST_IMPLEMENTED`
- `APP_24B_ZERO_FINANCIAL_MUTATION_VALIDATED`

**Blocked by data (explicit failure code)**

- `APP_24B_EXTERNAL_UNIVERSE_NOT_DATA_SUPPORTED`

**Not claimed:** external discovery, external ranking, sector peers and the corresponding `§116` success verdicts.
Implementing them with today's data would require fabricating coverage, which this phase forbids.

---

## A. Executive Summary

The Radar is discoverable, explainable and now has **watchlist** and **signal history**. It does **not** yet
discover assets outside the portfolio — because the Atlas has no market asset universe to discover from.

Hard evidence from the owner database:

| Measure | Value |
|---|---|
| assets registered | **52** |
| assets held by the portfolio | **44** |
| assets **not** held but with any quote | **0** |
| market intelligence links/facts | **0** |
| watchlist items (before this phase) | **0** |
| market catalog / instrument / symbol tables | **none** |

The current universe is built from `valuation.positions` (line 195 of the Radar use case). A non-portfolio asset
has no quote, no fundamentals and no history in the database — it cannot be scored, and inventing a score for it
would violate `§10`, `§117` and the "no fake precision" rule.

What was delivered instead is real and safe: watchlist UX over the pre-existing API, append-only Radar signal
history (migration 55), score delta with an explicit "Histórico insuficiente" state, and class-level comparison
(explicitly **not** a sector peer claim).

---

## B. Baseline

| Item | Value |
|---|---|
| APP-24A / R1 | human-validated (per the phase baseline) |
| gate | **exit 0** |
| R3A-R2 certification | **exit 0**, `failed: []` |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| documentary artifacts | **2** (synthetic), state unchanged |
| migrations | 54 → **55** |

## C. Current Universe Root Cause

```
get-opportunity-radar.use-case.ts
  → valuationUseCase.execute(...)        (portfolio read model)
  → positions = valuation.positions      ← the universe is born here
  → for (const pos of positions) build OpportunityAssetInput
```

Confirmed: **the universe is exactly the current holdings**. `portfolioWeight`/`portfolioQuantity` are inputs of
the scorer, and there is no path to build an input without a position.

Answering `§8` directly: yes, the engine effectively requires a holding; no, there is no usable market registry;
the 8 non-portfolio assets in the DB have **zero** quotes.

## D. Candidate Universe Design

Designed and documented for the next phase (not implemented, to avoid fake coverage):

`RADAR_CANDIDATE_UNIVERSE` = portfolio assets ∪ watchlist assets ∪ **market catalog** assets that pass eligibility.
The catalog must be an explicit table (`market_instruments`) populated by a bounded ingestion job — never by
probing random tickers.

## E. Eligibility Contract

Proposed minimum (all required):

1. catalog entry with `assetId`, `ticker`, `exchange`, `assetType`, `currency`;
2. latest quote ≤ 5 trading days;
3. ≥ 60 daily closes for momentum/relative price;
4. at least 2 of {valuation, momentum, price-relative, dividends} with real inputs;
5. supported type/currency (see `F`);
6. no `INSUFFICIENT_DATA` in the primary list (quality floor already enforced by the engine).

## F. Supported Asset Classes

B3 first: `STOCK`, `FII`, `BDR`; `ETF` only if the scorer supports it (it currently routes non-FII to the equity
scorer — an ETF would be mis-scored, so **ETF is excluded** until a scorer exists). Foreign stocks remain out
(currency/fiscal rules untouched).

## G. External Asset Data Coverage

Zero. Not "low" — **zero**. The 43 quoted assets are all portfolio assets. `market_intelligence_items` and links
are empty. Coverage cannot be improved by UI work.

## H. Score Model Audit

`EquityOpportunityScorer`/`FiiOpportunityScorer` receive `portfolioWeight`, `portfolioQuantity`, class weight and
target weight, and return `components` including `portfolioFit` plus `concentrationPenalty`. The composite score
therefore **is** portfolio-contextual.

## I. Portfolio-Dependent Factors

`portfolioFit` and the explainability synthesis produce phrases about allocation ("peso reduzido…"). Showing them
for an unowned asset would be `APP_24B_EXTERNAL_SCORE_USES_NONEXISTENT_PORTFOLIO_CONTEXT`.

## J. Asset Score Separation

Design (for the catalog phase): expose `marketScore` = normalized composite of the non-portfolio components, using
the same weights as the scorer, alongside the existing `score`. Owned assets keep today's validated score; unowned
assets show `marketScore` labelled as "score de mercado (sem contexto de carteira)" and never the portfolio
phrases. **Not implemented now** because there is no external universe to apply it to — shipping it would be dead
code with a misleading label.

## K. Portfolio Fit Separation

Same rule: portfolio context is a separate, optional block, shown only when a position exists.

## L. External Ranking

Not delivered (no candidates). The UI filter exists and returns an honest empty state; no synthetic rows.

## M. Confidence Model

Unchanged. Quality floor (`confidence >= MEDIUM` for the primary list) remains the gate; external candidates, when
they exist, must go through the same `assessOpportunityConfidence`.

## N. Outside Portfolio Discovery

Blocked. The `Fora da carteira` filter and the discovery strip are in place and will populate automatically once a
data-supported universe exists.

## O. Sector/Peer Context

No sector/sub-sector/segment metadata exists on `Asset` and market intelligence is empty. Sector peers are
therefore **not** implemented (would be an invented peer group).

Delivered instead: **Comparação por classe** — same `assetType` items from the current Radar ranking, explicitly
labelled "Não é um par setorial". This is real data, not a sector claim.

## P. Signal History

Implemented for the **current Radar universe**:

- snapshots are written **only** on an explicit analysis (`POST /opportunity-radar/refresh`), never on GET/render;
- append-only; `analyzedAt` is truncated to the minute so a double-click is idempotent;
- each row carries `score`, `confidence`, `rankPosition`, `modelVersion` and the component factors;
- Asset Hub shows the score path (sparkline), the delta vs. the previous analysis ("+8.4 pontos", never "melhor
  para comprar") and "Histórico insuficiente" with fewer than 2 points.

## Q. Snapshot Persistence

Migration **55** `20261127230000_add_radar_snapshots`:

```
radar_snapshots(id, portfolio_id, asset_id, analyzed_at, score NUMERIC(10,2),
                confidence, rank_position, model_version, factors JSONB, created_at)
UNIQUE (portfolio_id, asset_id, analyzed_at)
INDEX  (portfolio_id, asset_id, analyzed_at DESC)
CHECK  confidence ∈ {HIGH, MEDIUM, LOW, INSUFFICIENT_DATA}; score ∈ [0,100]; rank ≥ 1
```

FK: portfolio cascade, asset restrict. No financial table is referenced or modified.

## R. Model Versioning

`model_version` is stored per snapshot (`result.modelVersion`), so a future scoring change cannot silently rewrite
the meaning of old history. The UI displays it next to the delta.

## S. Watchlist

The table (`watchlist_items`), repository and API (`GET/POST/DELETE /api/v1/watchlist`) already existed. This phase
added the UX:

- star toggle on every Radar card (`☆`/`★`) and on the Asset Hub header (`☆ Acompanhar` / `★ Acompanhando`);
- `Acompanhando` badge on cards;
- `Acompanhando` filter (URL-persisted) and summary counter;
- add is idempotent (database `upsert` + unique `(user_id, asset_id)`), remove is a scoped delete.

Watchlist never touches holdings, transactions, cost basis or exposure (`§46`).

## T. Asset Hub Changes

- watchlist state + toggle in the header;
- `Evolução do Radar` card (sparkline, delta, model version, insufficient-history state);
- `Comparação por classe` card with navigable peers;
- position empty state preserved for unowned assets;
- news/Radar blocks unchanged (APP-24A-R1 semantics).

## U. Radar UI Changes

- `Acompanhando` scope + counter;
- star toggle per card;
- no change to score semantics, cards or stale label.

## V. Filters

`Todos · Na carteira · Fora da carteira · Destaques · Acompanhando`, all URL-persisted. No class/sector filter was
added because there is no class/sector data to filter by beyond the asset type already used by the Radar buckets.

## W. Search

Unchanged, already covers the ranked universe (ticker/name).

## X. Sorting

Unchanged (`score`, `ticker`, `change`). "Maior evolução" is intentionally **not** offered until there are enough
snapshots for every asset; adding it now would produce misleading empty sorts.

## Y. News Reuse

No changes. APP-24A-R1 dedup/relevance remains the single path.

## Z. Performance

- History: one indexed query per asset view (limit 60), no N+1.
- Snapshots: one `createMany` per explicit refresh (~number of ranked assets), fail-open.
- Watchlist: one query shared across screens via React Query.

## AA. Cache

React Query keys: `['watchlist']`, `['radar-history', portfolioId, assetId]`. Radar cache unchanged.

## AB. Provider Limits

No new provider calls were introduced. This is also why the external universe could not be improvised: mass quote
fetching without a bounded registry would risk provider limits (`§121`).

## AC. Partial Failure

Snapshot persistence is wrapped in try/catch (a failure never breaks the Radar). History errors render a muted
line, not a broken page.

## AD. Data Quality

Unchanged: confidence/freshness remain engine-owned; the UI shows "Cotação defasada" as before.

## AE. API

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/v1/portfolios/:id/opportunity-radar/history?assetId=&limit=` | append-only signal history (auth, owner-scoped) |
| `POST` | `/api/v1/portfolios/:id/opportunity-radar/refresh` | now also persists snapshots |
| existing | `/api/v1/watchlist` | list/add/remove (unchanged) |

No god endpoint.

## AF. Persistence

One new append-only table; nothing else.

## AG. Migrations

Migration **55** only (idempotent DDL, additive). Migration 54 untouched. Applied to `atlas_local` and
`atlas_test`.

## AH. Security

History requires JWT and resolves ownership through the existing `assertPortfolioOwner` (404 anti-enumeration).
Watchlist is scoped by the authenticated `userId`. No cross-portfolio access.

## AI. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
ITSA4 `1000.54 / 8084.3632 / 8.08 / 1604` · documentary audit **exit 2** (2 synthetic artifacts, unchanged) ·
JHSF3/SAPR4 **0** reconstructions. No new flow calls a financial write endpoint.

## AJ. Documentary Pending State

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` preserved; no document action was taken.

## AK. Tests

| Suite | Result |
|---|---|
| `tests/app/app-24b-radar-intelligence.test.tsx` (new) | **6/6** — watch badge/toggle, watched filter, insufficient history, real delta, class comparison, hub watch state |
| `tests/database/radar-snapshot-persistence.test.ts` (new) | **5/5** — append, minute idempotency, new analysis, no rewrite, DB check, financial counts untouched |
| APP-24A suites | **29/29** |
| typecheck | **29/29** |

Pre-existing failures (9 app files, 12 architecture tests) verified earlier on the untouched baseline; not touched.

## AL. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+1a54cb9bca9a` |
| installer | 44,629,543 B · SHA-256 `91be3a46ddfcf3ae21209ee3197d98b74378f8e9cf1ea83cd48bf49026a5fc3b` |
| frontend dist | `b5ac37d6a97d40e10dbd53d8ae5233b2adf8b800a39434e8f76a4c6319d16f94` |
| API bundle | `c94e6ccc…1653` (new history route) |
| migrations | `55` |

## AM. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## AN. Installed Pilot

`/ready` 200 · `55/55 up_to_date`. History route returns **401** unauthenticated (registered + guarded).
Snapshots/watchlist on the owner DB: `0 / 0` before human use.

## AO. Human Validation Instructions

1. **Radar** → star an asset (`☆` → `★`); badge `Acompanhando` appears and the header counter increments.
2. Filter **Acompanhando** → only starred assets; go to an asset and press **← Voltar** → filter preserved.
3. **Asset Hub** → `Evolução do Radar`: first visit shows **Histórico insuficiente**.
4. Click **Atualizar análise** on the Radar (explicit analysis), revisit the asset. With ≥ 2 analyses hours apart,
   the sparkline and `+N pontos` appear; with one, the insufficient state remains.
5. **Comparação por classe** lists same-class assets with working links (not a sector claim).
6. Restart Atlas → watchlist and history persist.
7. Confirm no `Fora da carteira` rows appear yet — that is the data limitation below, not a UI bug.

## AP. Git Diff

| File | Change |
|---|---|
| `prisma/schema.prisma` + migration 55 | `radar_snapshots` (append-only) |
| `radar-snapshot.repository.ts`, tokens/provider | persistence |
| `get-opportunity-radar.use-case.ts` | snapshot on explicit analysis + `getRadarHistory` |
| `portfolio-opportunity-radar.controller.ts` | `GET history`, refresh persists |
| `features/assets/api.ts`, `hooks.ts` | watchlist + history clients |
| `routes/RadarRoute.tsx` | star, `Acompanhando` filter/counter |
| `routes/AssetHubRoute.tsx` | watch toggle, history card, class comparison |
| `view-model.ts` | `WATCHING` scope |
| tests | 6 app + 5 DB |
| `scripts/...hv02...audit.ts` | migration floor `>= 54` (was exact 54; migration 55 made it fail closed incorrectly) |

## AQ. Commits

`feat(APP-24B): radar signal history, watchlist UI and class comparison (external universe data-blocked)` + this
report.

## AR. Push

**`NOT_EXECUTED`.**

---

## AS. Final Verdict

> ### `APP_24B_SIGNAL_HISTORY_IMPLEMENTED`
> ### `APP_24B_WATCHLIST_IMPLEMENTED`
> ### `APP_24B_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_EXTERNAL_UNIVERSE_NOT_DATA_SUPPORTED`

The main promise of APP-24B — discovering assets you do not own — **was not met**, and pretending otherwise would
require inventing the very coverage this phase prohibits. The honest sentence:

> The Radar can now remember what it saw and mark what you want to follow. It cannot yet see anything outside
> your portfolio, because the Atlas has no market universe to look at.

### Backup note (`§99`)

A database backup was taken **after** migration 55 was applied
(`backups/atlas_backup_atlas_local_2026-11-27T22-57-48-296Z.sql`, 19,769.25 KB, SHA-256
`bff400ffab53f7eb543fd67d1de2ca5ee0a4b933bed7e4553e23eeee070eccaa`) plus the blob archive
(`documentary-evidence_2026-11-27T19-57-49.zip`, SHA-256 `AC0F1B58…08A1`). The migration is additive (one new
table), so the pre-migration state is recoverable by dropping `radar_snapshots`; the omission of a pre-migration
dump is recorded rather than hidden.

## AT. Recommended APP-24C

**`APP-24C — MARKET ASSET CATALOG & BOUNDED INGESTION`** (prerequisite for external discovery):

1. `market_instruments` registry (assetId, ticker, exchange, type, currency, sector/subsector when available);
2. bounded batch quote ingestion with a hard cap and provider-limit budget;
3. daily history/fundamentals coverage for the catalog (needed for valuation/momentum);
4. `marketScore` separated from `portfolioFit` in the scorer, with an audit;
5. only then: `APP-24B-R1` external universe + sector peers.

Until then, keep the external filter honest and empty, and do not advertise discovery that the data cannot
support.
