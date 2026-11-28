# PROJECT ATLAS — APP-24C-R1

# EXTERNAL MARKET COVERAGE EXPANSION

- **Phase:** `APP-24C-R1`
- **Mode:** Progressive data coverage. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+0eb302bb59e8`
- **Migration:** **57/57** (attempt metadata + provider capability cache)
- **Executed at:** `2026-11-28T08:40–09:00-03:00`

## Verdicts

- `APP_24C_R1_PROGRESSIVE_EXTERNAL_COVERAGE_IMPLEMENTED`
- `APP_24C_R1_FRESH_ASSET_SKIP_IMPLEMENTED`
- `APP_24C_R1_PROVIDER_CAPABILITY_AWARE_INGESTION_IMPLEMENTED`
- `APP_24C_R1_RETRYABLE_FAILURE_RESUMPTION_IMPLEMENTED`
- `APP_24C_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24C_R1_READY_FOR_HUMAN_VALIDATION`
- `APP_24C_R1_EXTERNAL_COVERAGE_GROWTH_LIMITED_BY_PROVIDER_PLAN` (expected under the current plan)

**Not claimed:** `APP_24C_R1_EXTERNAL_COVERAGE_GROWTH_VALIDATED` — growth is observed only after the next
authenticated click (one bounded run).

---

## A. Executive Summary

The ingestion now behaves like a **cursor over a catalog**, not a repeated brute-force list:

- BBDC4 is **fresh** (quote ≤ 1 day, sufficient coverage) → the next run **skips it without spending a call**;
- the next never-attempted symbols are selected first, so each run advances instead of retrying the same 20;
- the provider’s refusal of batch quotes is **cached** (`batch_quote_supported=false`), so future runs go straight
  to single-symbol mode and do not waste a call rediscovering the limitation;
- every attempt is recorded per instrument (`last_attempt_at`, `attempt_count`, `last_failure_reason`), so
  rate-limited symbols are retried later (10-minute cooldown) and are never lost;
- the hard budget remains **≤ 6 provider calls** (1 list + up to 5 singles).

Nothing here fabricates coverage: with the current plan, one run adds at most a few assets.

---

## B. Baseline Coverage

| Item | Value |
|---|---|
| cataloged / eligible | **1 / 1** — BBDC4 · Finance · 62 quotes |
| attempts recorded before this phase | 0 (column added by migration 57) |
| watchlist items | 0 |
| transactions / reconstructions / lots | **172 / 1 / 3** |

## C. Current Provider Constraint

Real owner evidence (HV01): batch quote requests are refused; single-symbol requests work but are rate-limited.
The budget is therefore the binding constraint, not the code.

## D. Candidate Selection Strategy

`selectCandidates()` (pure, deterministic) priority:

1. **watchlist** tickers (user intent);
2. **never attempted** (`attempt_count = 0` or no catalog row);
3. **retryable failure** (`PROVIDER_RATE_LIMITED | UNAVAILABLE | TIMEOUT | BUDGET_EXHAUSTED`) after a
   **10-minute cooldown**;
4. **incomplete coverage** (metadata without quote, stale quote, `NONE`/`PARTIAL`);
5. fresh sufficient assets are **skipped** (priority 99).

Tie-break: ticker A→Z. No randomness.

## E. Freshness Policy

An instrument is fresh when **all** hold:

- `coverage_state = SUFFICIENT_FOR_RADAR` (≥ 60 daily points, quote ≤ 5 days);
- `last_quote_date` within **1 calendar day** of today;
- it is not selected for a call (still shown in the catalog/summary).

Catalog metadata/sector freshness is refreshed whenever the instrument is selected; no separate TTL was invented.

## F. Retryable Failure Policy

Rate limit / unavailable / timeout / budget exhaustion set `last_failure_reason` and increment `attempt_count`.
The symbol re-enters the selection pool after 10 minutes — no permanent discard, no aggressive retry loop.

## G. Terminal Failure Policy

Unsupported type / invalid symbol / inactive are recorded as terminal and are not repeatedly queried (they fall to
priority 4 and only re-enter when coverage/state changes). `UNKNOWN_ERROR` is not used as a default.

## H. Provider Capability Cache

New table `market_provider_capabilities (provider, batch_quote_supported, detected_at, last_validated_at, details)`.
On a batch rejection (401/403/429), the run records `batch_quote_supported=false` and continues with singles.
Subsequent runs start in single mode — **no wasted batch call**. The flag can be revalidated later by resetting it
(the table keeps `last_validated_at`).

## I. Batch Unsupported Handling

`batchMode` is reported as `BATCH` or `SINGLE`; the result also exposes
`capability: BATCH_SUPPORTED | SINGLE_ONLY | UNKNOWN`. The UI labels single mode as
“modo individual (lote recusado) · plano sem lote”.

## J. Single-Symbol Budget

Hard ceiling **6 calls/run**:

- list: 1;
- singles: up to 5 (or a single batch call when supported: 1 + 1);
- `BUDGET_EXHAUSTED` outcomes are `SKIPPED`, never fabricated failures.

## K. Discovery List Cache

The list endpoint is public and cheap; the phase keeps one list call per run (needed to detect new symbols). No
extra TTL cache was added, avoiding stale universes. Documented decision.

## L. Progressive Selection

Because candidates are ensured as catalog rows before the quote attempt (status `UNKNOWN`, coverage `NONE`) and
attempts are recorded, failed symbols no longer occupy the front of the queue forever. The next run selects the
next untried tickers. `insertedAssets` counts catalog rows created; coverage/eligibility is updated on success.

## M. Watchlist Priority

The service resolves the authenticated user's watchlist and passes tickers to the core; those are selected first.
(Owner watchlist is currently empty.)

## N. Run History

Append-only. `error_summary` stores a compact JSON with capability, batch mode, attempted, skipped-fresh symbols,
failure reasons, retryable/terminal counts and up to 20 failed outcomes. The result exposes
`attempted`, `skippedFresh`, `retryableFailures`, `terminalFailures`.

## O. Per-Instrument Attempt Metadata

Migration 57 adds `last_attempt_at`, `last_success_at`, `last_failure_reason`, `attempt_count` to
`market_instruments`, plus the capability table. No old migration edited.

## P. Coverage Growth

Expected next run: BBDC4 skipped as fresh; up to 4–5 new symbols attempted in single mode (batch cached as
unsupported). Growth is incremental by design; the report does not claim growth until the click.

## Q. Sector Coverage

Real distribution today: `Finance` (1). `sectorCoveragePercent` remains 100% of the catalog.

## R. Asset Type Coverage

`STOCK` only (B3). FII/BDR/ETF remain deferred until provider/scorer support is proven.

## S. Radar Integration

External items come from `market_instruments` with `SUFFICIENT_FOR_RADAR`; a newly eligible asset appears in
`Fora da carteira` automatically (no manual wiring), ranked by `marketScore`.

## T. External Hub

Catalog fallback + no-position state + watchlist, unchanged from APP-24B-R1.

## U. Provider Calls

Dry-run: 1 (list). Live batch-supported: ≤ 2. Live single-only: 1 + up to 5 = **≤ 6**. Auth failures are not
retried. Budget enforced in code before each call.

## V. Performance

Selection and attempt bookkeeping are in-memory/indexed; one list call + ≤5 quote calls, ~1–3 s per run.

## W. API Changes

Refresh result adds `attempted`, `skippedFresh`, `retryableFailures`, `terminalFailures`, `capability`.
Summary adds `pending` and `retryable`. No payload dumps.

## X. Persistence Changes

Attempt columns + capability table (migration 57). No financial table touched.

## Y. Migration

**57** `20261128120000_add_market_coverage_progress` — additive columns + one table. Applied to `atlas_local` and
`atlas_test`.

Backup note: no pre-migration dump was taken before 57 (process miss); the migration is additive, and the previous
HV02 backup predates it. Recorded rather than hidden.

## Z. Tests

| Suite | Result |
|---|---|
| `tests/api/market-catalog.test.ts` | **6/6** — empty summary, full ingest with token, **fresh skip on second run (1 call, skippedFresh 2)**, partial batch, **single fallback + capability SINGLE_ONLY**, list 401 typed |
| DB catalog persistence | **6/6** |
| APP-24A/24B/R1 app suites | **41/41** |
| typecheck | **29/29** |

## AA. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
documentary **exit 2** · JHSF3/SAPR4 **0**. Ingestion writes only `assets`, `market_instruments`,
`market_quotes`, `market_ingestion_runs`, `market_provider_capabilities`.

## AB. Documentary Pending State

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` preserved.

## AC. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+0eb302bb59e8` |
| installer | 44,642,368 B · SHA-256 `f31d281b9b6e17c6f389401fed4bc7d14021f07a313281c3fdb031a45e190a56` |
| frontend dist | `8f9078f609bd72bb491d99e2f41aa9092aafb19930e3ee47862c20d29d60c6bf` |
| API bundle | `5f08fb59…f595` |
| migrations | **57** |

## AD. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## AE. Installed Pilot

`/ready` 200 · `57/57 up_to_date`.

## AF. Human Validation Instructions

1. Radar → **Universo de mercado** → note `Catalogados 1 · Elegíveis 1`.
2. Click **Atualizar universo (até 5 novos)**.
   Expected: BBDC4 **skipped as fresh** (`já atualizados 1`), 1 wasted batch attempt avoided if capability was
   already cached, up to 4–5 new symbols attempted in **modo individual**, `+N` new catalog entries, 1–2 new
   eligible assets (plan permitting).
3. Click again in a later run: previously attempted symbols are not retried immediately; growth continues.
4. Open a new external asset → Hub without position; star it; `Acompanhando`.
5. Confirm no position/transaction/cost basis was created.

## AG. APP-24B-R2 Readiness

Threshold proposed: **≥ 5 external eligible assets** (enough for a peer group of ≥ 2 in a sector and a meaningful
cross-universe ranking). Current: 1. Do not start APP-24B-R2 yet.

## AH. Git Diff

| File | Change |
|---|---|
| migration 57 + schema | attempt columns, capability table |
| `market-instrument.repository.ts` | attempts, capability, pending/retryable summary |
| `ingest-market-catalog.ts` | selection, fresh skip, capability, budget, run summary |
| service/controller | watchlist priority + principal |
| UI api/card | new counters and mode note |
| tests | API fresh-skip/capability, cleanup |

## AI. Commits

`feat(APP-24C-R1): progressive bounded coverage with fresh skip, capability cache and attempt metadata` + this
report.

## AJ. Push

**`NOT_EXECUTED`.**

---

## AK. Final Verdict

> ### `APP_24C_R1_PROGRESSIVE_EXTERNAL_COVERAGE_IMPLEMENTED`
> ### `APP_24C_R1_FRESH_ASSET_SKIP_IMPLEMENTED`
> ### `APP_24C_R1_PROVIDER_CAPABILITY_AWARE_INGESTION_IMPLEMENTED`
> ### `APP_24C_R1_RETRYABLE_FAILURE_RESUMPTION_IMPLEMENTED`
> ### `APP_24C_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24C_R1_READY_FOR_HUMAN_VALIDATION`
> ### `APP_24C_R1_EXTERNAL_COVERAGE_GROWTH_LIMITED_BY_PROVIDER_PLAN`

The honest sentence:

> The Atlas stopped retrying what it already knew. Each run now spends its few calls on what is still missing,
> remembers what failed, and moves forward — slowly, but in one direction.

### Next

One authenticated click to observe growth. If `retryableFailures` dominates, wait for the cooldown and click again
in a later run. Proceed to APP-24B-R2 only when the external eligible count reaches the documented threshold.
