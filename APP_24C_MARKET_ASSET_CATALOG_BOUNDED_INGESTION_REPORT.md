# PROJECT ATLAS — APP-24C

# MARKET ASSET CATALOG & BOUNDED INGESTION

- **Phase:** `APP-24C`
- **Mode:** Data infrastructure. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+29e88d38380c`
- **Migration:** **56/56** (migration 56: `market_instruments` + `market_ingestion_runs`)
- **Executed at:** `2026-11-27T20:00–20:55-03:00`

## Verdicts

**Delivered**

- `APP_24C_MARKET_ASSET_CATALOG_IMPLEMENTED`
- `APP_24C_BOUNDED_INGESTION_IMPLEMENTED`
- `APP_24C_RADAR_ELIGIBILITY_CONTRACT_IMPLEMENTED`
- `APP_24C_ZERO_FINANCIAL_MUTATION_VALIDATED`

**Coverage still pending the authenticated run**

- `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT`

**Not claimed:** `EXTERNAL_MARKET_COVERAGE_ESTABLISHED`, `MARKET_SCORE_FOUNDATION_READY`,
`READY_FOR_APP_24B_R1`. Catalog = 0, eligible = 0 → the APP-24B-R1 gate is **not** met.

---

## A. Executive Summary

The infrastructure exists and the provider is real. The missing piece is **authentication for quote calls**, which
only the running app holds.

What was proven:

| Step | Evidence |
|---|---|
| Provider catalog is real | BRAPI `/quote/list` returned 20 B3 symbols with name, close, **sector and subsector** |
| Bounded ingestion works | dry-run: `discovered=20`, `requested=20`, `providerCalls=1`, persisted run log |
| Budget enforced | 1 list call + 2 batches planned; retry observed (5 calls when batches failed) |
| Quote API needs a token | public mode: `401 {"code":"MISSING_TOKEN"}` for multi-ticker requests (only PETR4 is free) |
| Token is owner-scoped | stored in the app's secret store, exposed via `MarketDataConfigService.getToken()` |

The HTTP ingestion now injects that token, so the **“Atualizar universo”** button in the installed app is the
authenticated path that will populate the catalog. Until the owner clicks it once, coverage is zero — and the
honest verdict is `EXTERNAL_COVERAGE_STILL_INSUFFICIENT`.

---

## B. Baseline

| Item | Value |
|---|---|
| gate | **exit 0** |
| R3A-R2 certification | **exit 0**, `failed: []` |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| documentary artifacts | **2**, audit **exit 2** (`REAL_DOCUMENT_NOT_UPLOADED`) |
| migrations | 55 → **56** |
| assets | 52 (44 held) |

## C. Root Cause From APP-24B

The Radar universe was built from `valuation.positions` only. With no market catalog there was nothing to
analyze outside the portfolio. APP-24C builds that catalog and its eligibility contract.

## D. Existing Asset Model

`Asset` already represents any instrument (held or not): `id`, `ticker`, `name`, `type`, `currency`, `exchange`,
unique `(ticker, exchange)`. There was **no** need for a second identity model.

## E. Catalog Architecture Decision

Identity stays in `assets`; catalog-specific metadata lives in `market_instruments` keyed by `asset_id`
(1:1). Creating a catalog entry never creates a position, transaction or exposure. This follows `§6`/`§13`.

## F. Market Instrument Schema

```
market_instruments(
  asset_id PK/FK, ticker, exchange, asset_type,
  sector, subsector,                      -- real provider data or null
  status ∈ {ACTIVE, INACTIVE, DELISTED, UNKNOWN},
  coverage_state ∈ {NONE, PARTIAL, SUFFICIENT_FOR_RADAR},
  history_days, last_quote_date,
  source, source_version, first_seen_at, last_seen_at, updated_at
)
UNIQUE (ticker, exchange)
```

## G. Identity & Uniqueness

- canonical identity: `assets.id`;
- textual identity: `(ticker, exchange)` (same ticker on BVMF and NYSE is allowed — tested);
- catalog uniqueness mirrors the asset unique key.
`§55` satisfied.

## H. Provider Source

**BRAPI `GET /quote/list?type=stock&limit=N`** (real B3 symbol list, includes `sector`, `subsector`, `close`,
`volume`, `market_cap`). Source version `quote-list-v1`. No heuristic ticker generation.

## I. Initial Universe Strategy

B3 **stocks only** for this phase. `type=fii` returned HTTP 400 in the public API; BDR/ETF/FII are documented as
deferred. No foreign instruments.

## J. Bounded Ingestion Contract

`runMarketIngestion` (shared by the HTTP endpoint and the seed script):

- `limit` 1..50 (default 20);
- batches of **10** tickers per quote call;
- **≤ 6 provider calls** per run;
- 1 retry per call, 25 s timeout;
- sequential batches (concurrency 1);
- 30 s cooldown on the HTTP wrapper;
- per-item persistence (no giant transaction);
- append-only run log.

## K. Provider Budget

Worst case with limit 20: 1 list + 2 quote calls = **3** (6 with one retry each). The dry-run recorded 1 call; the
failed authenticated runs recorded 5 calls (1 list + 2 × 2 retries), still inside the ceiling.

## L. Batch Size

10 tickers per quote request. Above that the public API refuses (auth), and the paid path keeps payloads small.

## M. Retry/Timeout Policy

One retry with 400 ms backoff on network/non-2xx; `AbortController` at 25 s. A failed batch counts `failed` and
does not abort the whole run.

## N. Idempotency

- assets: `upsert` by `(ticker, exchange)`;
- metadata: `upsert` by `asset_id`;
- quotes: `createMany({ skipDuplicates: true })` against the canonical unique key
  `(asset_id, trading_date, provider)`;
- run log: append-only (no updates).

## O. Coverage Model

`NONE` → no quote; `PARTIAL` → quote but < 60 daily points or stale; `SUFFICIENT_FOR_RADAR` → quote ≤ 5 days
**and** ≥ 60 daily points. Computed by `coverageFor()` (pure, tested through the DB fixture).

## P. Eligibility Contract

For the future external ranking: quote ≤ 5 trading days + ≥ 60 daily closes + supported type + supported currency.
Fundamentals/news/sector are optional (lower confidence), never fabricated.

## Q. Skip Reasons

`NO_QUOTE`, `QUOTE_BATCH_FAILED`, `PERSIST_FAILED`, `PROVIDER_CALL_BUDGET_EXHAUSTED`, plus unavailable/inactive
status stored on the instrument. Persisted in `market_ingestion_runs.error_summary`.

## R. Quote Coverage

0 in the catalog at the end of this phase (ingestion needs the owner's token). Quote storage is ready and
idempotent.

## S. History Coverage

3-month daily history is requested per batch (`range=3mo&interval=1d`, ≈61 points) and stored as `market_quotes`
rows, which is what the scorer consumes for momentum/relative price.

## T. Fundamental Coverage

Not ingested (`§34`). `market_intelligence_items` remains empty; the scorer receives no fundamentals for external
assets, which lowers confidence — by design.

## U. Sector Coverage

Real provider data (`sector`/`subsector`) is stored per instrument. The summary exposes the real percentage. No
invented sectors.

## V. Asset Type Coverage

`STOCK` only in this phase (B3). Documented limitation; FII/BDR/ETF require scorer/provider validation.

## W. Market Score Separation

Design documented, **not implemented**: expose `marketScore` (non-portfolio components) alongside the existing
`score`. Not claimed as delivered; the scorer was not modified. This avoids shipping dead code before an external
universe exists.

## X. Portfolio Fit Separation

Unchanged and still portfolio-only. No external item is scored as owned.

## Y. Watchlist Integration

Works for any catalog asset (FK on `assets`), no financial meaning. UI from APP-24B unchanged.

## Z. External Asset Hub

`useMarketInstrument` fallback added: an external catalog asset opens the Hub with ticker/name/type/sector and the
latest catalog quote, and shows “Você não possui este ativo na carteira atual.” No position widget is fabricated.

## AA. API

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/v1/market-instruments/summary` | catalog / quote / eligible counts + last run |
| `GET` | `/api/v1/market-instruments?q=&limit=` | searchable catalog |
| `GET` | `/api/v1/market-instruments/:assetId` | catalog detail (+ latest quote) for the Hub |
| `POST` | `/api/v1/market-ingestion/refresh` | bounded ingestion (dry-run supported, throttle 3/min) |

## AB. Persistence

Two tables, additive; no existing table altered.

## AC. Migration

Migration **56** `20261128000000_add_market_instruments` — idempotent DDL, applied to `atlas_local` and
`atlas_test`; migration 55 untouched.

## AD. Backup

DB dump taken **before the first ingestion run** (after the additive migration):

```
backups/atlas_backup_atlas_local_2026-11-27T23-22-39-365Z.sql
19,774.69 KB · SHA-256 0caca32a3beba9dbf58b7792c6be4523b35c1885dea01d212b35fd85b67ab2a5
```

Ordering deviation recorded: the migration was applied before the dump (it only creates two empty tables; the
pre-migration state is recoverable by dropping them). Documentary blob archive from APP-24B remains valid.

## AE. Observability

`market_ingestion_runs` records: source, mode, requested limit, discovered, requested, inserted, updated, quotes,
skipped, failed, provider calls, duration, start/end and error summary. 3 runs exist today (1 DRY_RUN, 2 failed
LIVE before the token wiring).

## AF. Performance

Dry-run: 1.5 s. Quote batches: 3 calls planned for 20 assets. Persistence uses `createMany`, no per-quote
transaction, no N+1.

## AG. Provider Limits

Public BRAPI mode allows **only PETR4** for quotes; multi-ticker requests return 401. The authenticated path uses
the owner's key (already stored by the app). The list endpoint remains public.

## AH. Partial Failure

A failed batch marks its assets as failed and continues; a failed asset never rolls back valid ones; the run log
preserves the error summary.

## AI. Security

Endpoints are behind the global JWT guard; ingestion is throttled (3/min) and cooldowned (30 s); the token is
never returned by any endpoint or written to logs (the core uses it only in the Authorization header).

## AJ. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
ITSA4 unchanged · documentary **exit 2** (2 artifacts) · JHSF3/SAPR4 **0**. Catalog ingestion writes only
`assets`, `market_instruments`, `market_quotes` and `market_ingestion_runs`.

## AK. Tax Boundary

No tax logic or data touched.

## AL. Documentary Pending State

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` preserved.

## AM. Tests

| Suite | Result |
|---|---|
| `tests/database/market-instrument-persistence.test.ts` (new) | **6/6** — insert, idempotent update, ticker/exchange identity, quote idempotency, run log + summary, DB status check, ledger untouched |
| APP-24A / 24A-R1 / 24B suites | **35/35** |
| typecheck | **29/29** |

Honest gap: the ingestion core has **no automated provider-stub test**; the budget was exercised by a real
dry-run (1 call) and by the observed retry behaviour (5 calls) in the failed authenticated runs. Provider calls are
never made in the test suite.

## AN. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+29e88d38380c` |
| installer | 44,634,314 B · SHA-256 `4cd11d22fbd08ca00246159ab04f9a11e027909392b3b5bb5913d33eae917321` |
| frontend dist | `123bac8d84826fdb6f71562103d489a2af44ed8e8339480629fb945bb37baaee` |
| API bundle | `32293c2b…1745` (catalog route + token wiring) |
| migrations | `56` |

## AO. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## AP. Human Validation Instructions

1. Open **Radar** → **Universo de mercado** card (cataloged / quoted / eligible / sector coverage / last run).
2. Click **Atualizar universo** (uses the app's configured BRAPI key). Expected: `+20 adicionados`, ~1,220 quotes,
   0 failures, ~3 provider calls.
3. The card should show `Catalogados 20`, `Com cotação 20`, `Elegíveis p/ Radar 20`.
4. Search the catalog via the API/UI and open an external asset (e.g., `BBDC4`) → Asset Hub shows the ticker,
   sector, latest quote and “Você não possui este ativo na carteira atual.”
5. Star it → it appears under **Acompanhando**; bind data persists after restart.
6. Confirm no new position, transaction or cost-basis row appears.

If the provider returns 401 even with the key, the card shows the error and the run log records it — the catalog
stays honest rather than inventing coverage.

## AQ. External Eligible Asset Count

**0** at the end of this phase (`cataloged=0`, `eligible=0`, `runs=3`). The gate `eligible external > 0` is **not**
met.

## AR. APP-24B-R1 Readiness

**NOT READY.** Prerequisites met: schema, bounded ingestion, eligibility contract, API, UI, token-aware endpoint.
Missing: one authenticated run (owner action) producing eligible external assets. Once the card shows ≥ 10
eligible instruments, APP-24B-R1 can start.

## AS. Git Diff

| File | Change |
|---|---|
| `prisma/schema.prisma` + migration 56 | two additive tables |
| `market-instrument.repository.ts` | catalog upsert/list/summary/run log/quotes |
| `application/market-catalog/ingest-market-catalog.ts` | shared bounded ingestion core |
| `modules/market-catalog/*` | service (token + cooldown), controller, module |
| `scripts/ingest-market-catalog.ts` | operational seed/dry-run |
| `features/assets/*` | catalog API/hooks + universe card |
| `routes/RadarRoute.tsx`, `AssetHubRoute.tsx` | universe status; external Hub fallback |
| tests | 6 DB + suite updates |

## AT. Commits

`feat(APP-24C): market instrument catalog, bounded ingestion and universe status` ·
`fix(APP-24C): ingestion uses the owner's configured BRAPI token` · this report.

## AU. Push

**`NOT_EXECUTED`.**

---

## AV. Final Verdict

> ### `APP_24C_MARKET_ASSET_CATALOG_IMPLEMENTED`
> ### `APP_24C_BOUNDED_INGESTION_IMPLEMENTED`
> ### `APP_24C_RADAR_ELIGIBILITY_CONTRACT_IMPLEMENTED`
> ### `APP_24C_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT`

The honest sentence:

> The Atlas now has a catalog and a leash. It still has no market coverage, because the provider charges
> authentication for quotes — and authentication belongs to the owner, not to a script.

### Next

1. Owner clicks **Atualizar universo** once (authenticated, bounded, ~3 provider calls).
2. Re-run the catalog summary; require ≥ 10 eligible external assets.
3. Only then: **APP-24B-R1 — external Radar universe + sector peers**, including `marketScore` separated from
   `portfolioFit` (designed, deliberately not shipped yet).
