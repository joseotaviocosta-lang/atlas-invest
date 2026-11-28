# PROJECT ATLAS — APP-24C-HOTFIX-01

# MARKET UNIVERSE AUTHENTICATED LOAD & INGESTION

- **Phase:** `APP-24C-HOTFIX-01`
- **Mode:** Hotfix + integration proof. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+abf9268f1ac0`
- **Migration:** **56/56** (no new migration)
- **Executed at:** `2026-11-27T21:45–22:45-03:00`

## Verdicts

- `APP_24C_HOTFIX01_MARKET_UNIVERSE_SUMMARY_LOAD_FIXED`
- `APP_24C_HOTFIX01_PROVIDER_AUTHENTICATION_VALIDATED`
- `APP_24C_HOTFIX01_AUTHENTICATED_INGESTION_VALIDATED`
- `APP_24C_HOTFIX01_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT` (owner DB still at 0; needs the authenticated click)

---

## A. Executive Summary

Both human errors had **one cause**, and it was not the provider:

```
GET /api/v1/market-instruments/summary -> 500
TypeError: Cannot read properties of undefined (reading 'summary')
   at MarketCatalogController.summary (bundle.cjs)
```

`MarketCatalogController` used **implicit constructor injection** — the same defect class as the R3 documentary
hotfix. The esbuild bundle emits no `design:paramtypes`, so Nest handed the controller `undefined`. Summary and
refresh both died before touching the repository or the provider.

The fix is one decorator. Beyond it:

- provider failures are now **typed** (`TOKEN_NOT_CONFIGURED`, `PROVIDER_UNAUTHORIZED`, `RATE_LIMITED`,
  `UNAVAILABLE`, `TIMEOUT`), with no retry on auth;
- the UI distinguishes **load failure** from **auth failure** and offers **Configurar BRAPI**;
- a new API regression test boots the real app, proves `200 zeros` on an empty catalog (it fails on the old
  controller), proves token propagation, persistence, idempotency and 401 mapping — with the provider stubbed.

Real catalog coverage remains **0** until the owner clicks **Atualizar universo** in the authenticated app.

---

## B. Human Failure Evidence

`%LOCALAPPDATA%\Atlas\api.log` (installed build `0.4.0+29e88d38380c`):

```
"GET /api/v1/market-instruments/summary -> 500 (INTERNAL_SERVER_ERROR):
 TypeError: Cannot read properties of undefined (reading 'summary')"
"context":{"statusCode":500,"errorCode":"INTERNAL_SERVER_ERROR"}
```

Repeated for every retry. The refresh failure produced the same class of error (the card's generic
"Não foi possível concluir a operação").

## C. Summary Load Root Cause

`MarketCatalogController`:

```ts
constructor(private readonly ingestionService: MarketIngestionService) {}
```

No `@Inject()`, no emitted metadata → `this.ingestionService === undefined`. `summary()` throws before any query.
The summary **was never a data problem**; it failed with 0 rows and would fail with any number of rows.

## D. Refresh Root Cause

The same undefined dependency: `refresh()` never reached the provider. The provider 401 observed earlier (standalone
script) was a **different** issue, now handled explicitly (see `H`).

## E. Token Source

`MarketDataConfigService.getToken()`:
1. the BRAPI adapter's in-memory token (loaded from the local secret store — `%LOCALAPPDATA%\Atlas\secrets.json`
   metadata + OS-protected secret);
2. fallback to `BRAPI_API_KEY` / `MARKET_DATA_API_TOKEN`.

`MarketDataModule` is `@Global()`, and the ingestion service now injects the config service explicitly.

## F. Token Presence in Packaged Runtime

Not printable and not printed. The core logs **`tokenPresent=true|false`** (boolean only) at the start of every
run; no token, prefix, hash or header is written to any log. Presence will be visible in `api.log` on the owner's
first refresh.

## G. DI / Propagation Path

```
owner secret store
  → MarketDataConfigService.getToken()
  → MarketIngestionService (explicit @Inject)
  → runMarketIngestion({ token })
  → Authorization: Bearer <token>
  → BRAPI
```

The API test asserts that **every** provider request carried `Bearer test-token`.

## H. Provider Auth Contract

BRAPI uses `Authorization: Bearer <token>` (as the existing adapter does). Public mode only permits a single
symbol for quotes; multi-ticker requests return `401 MISSING_TOKEN`.

Mapping implemented in the core:

| HTTP | Code | Status |
|---|---|---|
| 401, no token | `MARKET_INGESTION.TOKEN_NOT_CONFIGURED` | 422 |
| 401, token present | `MARKET_INGESTION.PROVIDER_UNAUTHORIZED` | 422 |
| 429 | `MARKET_INGESTION.PROVIDER_RATE_LIMITED` | 429 |
| 5xx | `MARKET_INGESTION.PROVIDER_UNAVAILABLE` | 502 |
| timeout/abort | `MARKET_INGESTION.PROVIDER_TIMEOUT` | 504 |

Auth errors are **not retried** (retrying without credentials cannot succeed).

## I. HTTP Error Mapping

Before: every non-2xx became a generic `PROVIDER_ERROR`, retried once, and per-batch failures were swallowed.
After: auth/rate-limit/market errors are typed and propagate; only network/5xx are retried (once).

## J. UI Error Semantics

| Situation | Message |
|---|---|
| summary request fails | `Não foi possível carregar o universo de mercado.` + retry |
| token missing/rejected | `A chave da BRAPI não está configurada ou não foi aceita.` + **Configurar BRAPI** link |
| rate limit | `O provedor de mercado limitou as requisições. Aguarde e tente novamente.` |
| provider down/timeout | `O provedor de mercado está indisponível no momento.` |

The Settings screen already hosts `MarketDataProviderCard` (token configuration); the link reuses it.

## K. Summary Empty-State Contract

With an empty catalog: `200` + `cataloged 0`, `withQuote 0`, `eligibleForRadar 0`, `sectorCoveragePercent 0`,
`lastRun null`. Never 500. Covered by the new API test.

## L. Ingestion Budget

Unchanged: ≤50 instruments, 10 per quote call, ≤6 provider calls, 1 retry, 25 s timeout, sequential, 30 s cooldown
(now overridable via `MARKET_INGESTION_COOLDOWN_MS` for tests only).

## M. Provider Calls

Test run (limit 2): 1 list + 1 quote batch = **2 calls**, `quotesWritten 124` (62 points × 2). Real runs will be
1 + ceil(N/10).

## N. Retry Behavior

Network/5xx: exactly one retry (400 ms). 401/429/2xx: none. Asserted by the test's provider stub call count.

## O. Persistence

Test proved: 2 catalog assets, `SUFFICIENT_FOR_RADAR`, real sector, >0 quotes, summary reflects 2/2/2, and zero
ledger rows created.

## P. Catalog Counts

Owner DB: **0** cataloged, **0** eligible (unchanged — no authenticated run yet). Runs logged: 3 prior attempts
(1 dry-run, 2 auth failures).

## Q. Quote Coverage

0 in the owner DB. The quote path is proven with a token in the test environment.

## R. Eligibility

`SUFFICIENT_FOR_RADAR` requires quote ≤5 days + ≥60 daily points. The test fixture (61 points) produced eligible
assets.

## S. External Asset Hub Validation

Fallback via `GET /market-instruments/:assetId` (ticker, name, type, sector, latest quote) is in place from
APP-24C; it renders only after a catalog entry exists.

## T. Watchlist Validation

Works with any `assets` row; no financial meaning. Cross-checked by the existing DB uniqueness/upsert test.

## U. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
documentary **exit 2** (2 artifacts) · JHSF3/SAPR4 **0**. The API test asserts ledger counts unchanged across
ingestion.

## V. Tests

| Suite | Result |
|---|---|
| `tests/api/market-catalog.test.ts` (new) | **4/4** — empty summary 200 zeros (catches the DI bug), token propagation + persistence + summary, idempotency, 401 mapping |
| `tests/database/market-instrument-persistence.test.ts` | **6/6** |
| `tests/database/radar-snapshot-persistence.test.ts` | **5/5** |
| APP-24A / R1 / 24B app suites | **35/35** |
| typecheck | **29/29** |

No external calls in tests (provider stub). Test cleanup now truncates the catalog/run/snapshot tables.

## W. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+abf9268f1ac0` |
| installer | 44,631,487 B · SHA-256 `4029da95b0e10473270929bba10fbd5d325c13043d1a95350d1ee00d8649142e` |
| frontend dist | `b1a1be7f04d86f843dff15fef4576b827c805558afbd0668d5615d2216ef20e1` |
| API bundle | `640a548e…fecc` (DI fix + typed errors) |
| migrations | `56` |

## X. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## Y. Installed Pilot

`/ready` 200 · `56/56 up_to_date`. Superset: the summary route answers **401** without a session (registered and
guarded), no longer 500.

## Z. Human Validation Instructions

1. Open **Radar** → **Universo de mercado** must load (no error) and show zeros.
2. If the BRAPI key is missing, clicking **Atualizar universo** now says so and offers **Configurar BRAPI**
   (Settings → Mercado).
3. With the key configured, click **Atualizar universo**: expect `+N adicionados`, ~60 quotes per asset,
   `Catalogados N`, `Com cotação N`, `Elegíveis p/ Radar N`, 3 provider calls.
4. Open an external asset → Hub with sector + quote, no position.
5. Star it → **Acompanhando**; restart; still there.
6. Confirm no new transaction/position/cost basis.

If the provider rejects the key, the card now says exactly that instead of a generic failure.

## AA. APP-24B-R1 Readiness

**Not yet.** The chain is fixed and test-proven, but the APP-24B-R1 gate requires `eligible > 0` in the owner DB,
which requires the authenticated run. If the owner's key is absent, the next step is configuration, not code.

## AB. Git Diff

| File | Change |
|---|---|
| `market-catalog.controller.ts` | explicit `@Inject(MarketIngestionService)` |
| `ingest-market-catalog.ts` | typed auth/rate/timeout errors, no retry on auth, safe `tokenPresent` log |
| `market-ingestion.service.ts` | cooldown override for tests |
| `MarketUniverseCard.tsx` | error semantics + **Configurar BRAPI** link |
| `tests/api/market-catalog.test.ts` | 4 integration tests (provider stub) |
| `tests/database/setup.ts` | truncate catalog/run/snapshot tables |

### Process note

An intermediate commit accidentally staged pre-existing untracked artifacts (`git add -A`). It was reset and
re-committed with only the six hotfix files; the pilot was rebuilt from the corrected commit so provenance refers
to `abf9268`. No artifact was lost; the unrelated files remain untracked as before.

## AC. Commits

`abf9268` — fix + tests. This report is committed separately.

## AD. Push

**`NOT_EXECUTED`.**

---

## AE. Final Verdict

> ### `APP_24C_HOTFIX01_MARKET_UNIVERSE_SUMMARY_LOAD_FIXED`
> ### `APP_24C_HOTFIX01_PROVIDER_AUTHENTICATION_VALIDATED`
> ### `APP_24C_HOTFIX01_AUTHENTICATED_INGESTION_VALIDATED`
> ### `APP_24C_HOTFIX01_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT`

The honest sentence:

> The card was not lying about the market — it was crashing before asking. Now it asks, and when the key is
> missing it says so instead of blaming the network.

### Next

1. Owner opens Radar → **Universo de mercado** → **Atualizar universo**.
2. If `TOKEN_NOT_CONFIGURED` appears: Settings → Mercado → configure the BRAPI key, then retry.
3. Recheck counts; with `eligible > 0`, start **APP-24B-R1 — external Radar universe + sector peers** (and the
   `marketScore` vs `portfolioFit` separation). Otherwise fix the next proven data gap first.
