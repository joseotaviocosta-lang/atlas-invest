# PROJECT ATLAS — APP-24C-R2

# EXTERNAL MARKET COVERAGE EXPANSION

- **Phase:** `APP-24C-R2`
- **Mode:** Implementation + bounded pilot build. **No manual DB edit, no fabricated market data, no financial mutation.**
- **Owner DB:** `atlas_local` @ 5434
- **Migrations:** **60/60** (no new migration)
- **Executed at:** `2026-11-29T20:15–21:35-03:00`
- **Pilot build:** `0.4.0+ce4c4da23c3c`
- **Status:** implementation certified; **real coverage growth awaits the owner's human clicks**.

> ### `APP_24C_R2_EXTERNAL_COVERAGE_EXPANSION_IMPLEMENTED`
> ### `APP_24C_R2_SECTOR_COVERAGE_PRIORITY_IMPLEMENTED`
> ### `APP_24C_R2_WATCHLIST_INGESTION_PRIORITY_VALIDATED`
> ### `APP_24C_R2_PROGRESSIVE_COVERAGE_RESUMPTION_VALIDATED`
> ### `APP_24C_R2_FRESH_ASSET_SKIP_VALIDATED`
> ### `APP_24C_R2_PROVIDER_BUDGET_PRESERVED`
> ### `APP_24C_R2_ZERO_POSITION_CREATION_VALIDATED`
> ### `APP_24C_R2_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24C_R2_READY_FOR_HUMAN_VALIDATION`
> ### `APP_24C_R2_RADAR_UPDATE_ACTIONS_DISAMBIGUATED`

**Not yet emitted (require the owner's real clicks):**
`APP_24C_R2_REAL_SECTOR_PEER_COVERAGE_IMPROVED`,
`APP_24C_R2_EXTERNAL_COVERAGE_GROWTH_HUMAN_VALIDATED`.

---

## A. Executive Summary

The Atlas can already analyze external assets; R2 makes it **know a larger universe without losing control**.

The bounded ingestion core now:

1. discards the old fixed 20-item discovery ceiling and fetches a **200-instrument discovery window** in the same single list call;
2. keeps the **hard budget of 6 provider calls** per run (1 list + at most 5 single-symbol quotes on the current plan);
3. chooses candidates deterministically by **watchlist → never attempted → sector gap → retryable → incomplete → stale → others**;
4. uses **real provider/catalog sector metadata only** to find sectors with fewer than 2 eligible peers;
5. **skips fresh assets**, defers retried ones for 10 minutes, and **never requeues terminal symbols**;
6. reports explicit coverage deltas: new cataloged / quoted / eligible, sectors improved, sectors with peers, calls used/remaining;
7. renames the ambiguous `Atualizar universo` action to **`Atualizar cobertura do mercado`**, with an honest tooltip.

No position, transaction, lot, cost basis, tax record or portfolio state is touched. No migration was created.

## B. Baseline

| Metric | Value |
|---|---|
| Cataloged | **15** |
| With quote | **15** |
| Eligible for Radar | **15** |
| Pending | **0** |
| Never attempted | **1** (BBDC4, already fresh) |
| Sectors represented | **7** |
| Sectors with 2+ eligible peers | **3** |
| Last run | 18:33:57, 6 calls, +3 inserted, 2 updated |
| Transactions | **172** |
| Reconstructions | **1** |
| Lots | **3** |
| Migrations | **60/60** |

## C. Current Market Coverage

The catalog is small but clean: all 15 instruments are `SUFFICIENT_FOR_RADAR` (62 history days, quote within 5 days). The gap is **breadth**, not data quality.

## D. Sector Coverage Analysis

| Sector | Instruments | Eligible |
|---|---|---|
| Finance | 7 | 7 |
| Utilities | 2 | 2 |
| Retail Trade | 2 | 2 |
| Commercial Services | 1 | 1 |
| Consumer Durables | 1 | 1 |
| Consumer Non-Durables | 1 | 1 |
| Energy Minerals | 1 | 1 |

Only **3 of 7** sectors have 2+ peers. Four sectors still show “Sem pares suficientes neste setor para comparação.”

## E. Provider Constraints

- BRAPI is authenticated.
- The current plan **does not support batch quotes**; `market_provider_capabilities.batch_quote_supported = false` since 2026-11-28.
- Single-symbol mode is the main path.
- The list endpoint is one call and supports up to 2,000 items; R2 uses a **bounded 200-item window**, matching the catalog read API cap.
- No new provider, no scraping, no fallback.

## F. Candidate Queue Audit

The R1 queue was: watchlist → never attempted → retryable after cooldown → incomplete → others, with ticker as the final tie-break.

R2 keeps that spine and adds real sector-gap intelligence inside it. The candidate queue is computed from the 200-item discovery window, the catalog attempt metadata, and **real sector strings** from the provider/catalog.

## G. Priority Policy

| Priority | Meaning |
|---|---|
| 0 | Watchlisted external that is not fresh/sufficient |
| 1 | Never attempted (sector gaps first) |
| 2 | Sector with <2 eligible peers and candidate still not eligible |
| 3 | Retryable failure after cooldown |
| 4 | Other incomplete coverage |
| 5 | Stale/incomplete eligible needing only a quote refresh |
| 6 | Remaining candidates |

Tie-break: `sectorGap` (0 = sector has <2 eligible peers) then **ticker A-Z**. Same data always yields the same queue.

## H. Watchlist Priority

Proven by `app-24c-r2-external-coverage-expansion.test.ts`:
a watchlisted unquoted external is selected before a non-watchlisted never-tried external; without the watchlist flag, the never-tried candidate wins.

## I. Sector Gap Priority

Proven by the same suite:
a never-attempted candidate from a sector with one eligible peer is selected before a never-attempted candidate from a sector with three eligible peers, all other conditions equal.

## J. Freshness Policy

- A fresh (quote ≤1 day) and `SUFFICIENT_FOR_RADAR` asset consumes **zero provider calls**.
- The test proves a fresh asset is returned in `skippedFresh`, not in `selected`.
- Repeated refreshes with everything fresh produce **1 list call and no quote call** (idempotency test).

## K. Retry Policy

- A failed candidate is deferred for **10 minutes**.
- Before cooldown: `skippedCooldown`; after: eligible again (tested).
- Rate-limit, timeout, unavailability and auth **stop the remaining queue** for that run; no retry storm.

## L. Terminal Failure Policy

`SYMBOL_NOT_RETURNED`, `UNSUPPORTED_ASSET_TYPE` and `INVALID_PROVIDER_PAYLOAD` are terminal and never re-enter the normal queue. A pure test proves the terminal candidate is skipped and counted in `skippedTerminal`.

## M. Provider Capability Cache

Preserved: the batch refusal is cached per provider (`SINGLE_ONLY`). R2 only flips the capability to single on a **401/403 on a multi-symbol call**; a 429/timeout no longer mislabels the plan as batch-unsupported.

## N. Call Budget

Hard budget remains **6 calls per run**:
- **1** discovery list call (200 instruments);
- **up to 5** single-symbol quote calls on the current plan;
- batch mode would use up to 10 symbols per call, still inside the budget.

Every result reports `callsUsed`, `callsRemaining`, `attempted`, `succeeded`, `skipped`, `failed`, `providerMode` and failure reasons.

## O. Progression Across Runs

The run-level test uses 8 instruments:

| Run | Attempted | Inserted | Calls | Behavior |
|---|---|---|---|---|
| 1 | 5 | 5 | 6 | consumes the whole budget |
| 2 | 3 | 3 | 4 | advances to the remaining candidates, skips 5 fresh |
| 3 | 0 | 0 | 1 | all 8 fresh; only the list call |

No candidate from run 1 was repeated in run 2. Budget-exhausted candidates are reported explicitly, not silently dropped.

**Real multi-run progression is the owner's next step.**

## P. Eligibility Contract

Unchanged:

- `historyDays >= 60`;
- last quote within 5 days;
- `coverageState = SUFFICIENT_FOR_RADAR`;
- `status = ACTIVE`, `assetType = STOCK` for the external Radar;
- fresh = last quote within 1 day.

No eligibility was relaxed to make coverage grow.

## Q. Market Instrument Persistence

Existing schema only: `market_instruments` + `market_quotes` + `market_ingestion_runs` + `market_provider_capabilities`. Tickers are normalized (`trim().toUpperCase()`) and deduplicated before persistence. Attempt metadata (`last_attempt_at`, `last_success_at`, `last_failure_reason`, `attempt_count`) is preserved.

## R. Sector Peer Coverage

- New repository method `sectorCoverage()` uses **two aggregate group-by queries**, no N+1.
- Summary now exposes:
  - `sectorsTotal` (sectors represented in the catalog);
  - `sectorsWithPeers` (sectors with ≥2 eligible instruments);
  - `neverAttempted`, `terminal`.
- `sectorCoveragePercent` remains metadata completeness and is **explicitly separated** from peer utility in the UI.
- Asset Hub already reads the catalog list; the read limit was raised to **200**, matching the discovery window, so peers are complete without client pagination.

## S. Radar Integration

- The Radar’s external ranking remains a **bounded top-10 sample**; R2 does not turn it into an unlimited screener.
- Its catalog read was raised to 200 so the eligible count is truthful.
- Global order remains `marketScore` comparable; `portfolioFit` remains separate.
- Owned-score and external-score formulas were not changed.

## T. Attention Signal Integration

- APP-24D was not modified.
- New external coverage can still produce `EXTERNAL_DISCOVERY` through the existing dedup path.
- No new signal type, no threshold change, no signal spam.

## U. Today Integration

- Today was not redesigned.
- More eligible externals can improve discovery coverage through the existing contract.
- The attention filters (seen/dismissed/preferences/mutes) are untouched.

## V. UX Label Clarification

Resolved `RADAR_UPDATE_ACTIONS_SEMANTIC_AMBIGUITY` for this action:

- Radar primary CTA remains **`Atualizar análise`**.
- Coverage card secondary CTA is now **`Atualizar cobertura do mercado (até 5 novos)`**.
- Tooltip: “Busca até 5 novos instrumentos externos por execução (1 chamada de lista + cotações), sem criar posições.”
- The endpoint is unchanged.

## W. API Changes

`POST /market-ingestion/refresh` remains the single endpoint. The response is backward-compatible and adds:

`newCataloged`, `newQuoted`, `newEligible`, `sectorCoverageImproved`, `sectorsNowWithPeers`, `sectorsTotal`, `callsUsed`, `callsRemaining`, `providerMode`, `retryableRemaining`, `terminalRemaining`, `skippedTerminal`, `skippedCooldown`, `budgetSkipped`.

`GET /market-instruments/summary` adds: `sectorsTotal`, `sectorsWithPeers`, `neverAttempted`, `terminal`. Zod schemas remain strict.

## X. Schema / Migration

**No migration.** `schema.prisma` untouched; **60/60** still applied. No `db push`. No backup ceremony required.

## Y. Performance

Per refresh:

- 1 provider list call;
- 1 catalog lookup by tickers (`IN`, up to 200);
- 2 sector group-by queries (before/after coverage);
- up to 5 quote calls;
- 1 run append.

No N+1 over the candidate queue; no client-side queue computation.

## Z. Logging

Per run: token presence (boolean only), attempt limit, discovery limit, selected/attempted counts, inserted/updated, new eligible, sectors with peers/improved, skipped buckets, failures, calls used/6, mode, capability, stop reason. **No token, no financial values.**

## AA. Tests

New suite: `tests/api/app-24c-r2-external-coverage-expansion.test.ts` — **9 tests**:

1. watchlist priority;
2. sector gap priority;
3. fresh skip;
4. retry cooldown;
5. terminal skip;
6. deterministic ordering;
7. multi-run progression + call budget + idempotency;
8. explicit budget exhaustion;
9. eligibility contract.

Existing `tests/api/market-catalog.test.ts` — **6 tests** green, including financial invariants and the new summary fields. New assertions also cover zero opening-position creation. `tests/database/market-instrument-persistence.test.ts` — 6 tests green.

Downstream regressions also green:

- `tests/api/attention-preferences.test.ts` — 10 tests;
- `tests/database/attention-preference-persistence.test.ts` — 4 tests;
- `tests/database/attention-signal-persistence.test.ts` — 4 tests;
- `tests/app/app-24e-daily-briefing.test.tsx` + `tests/app/attention-rules.test.ts` — 17 tests.

> The full `pnpm test:api` run still reports **pre-existing, unrelated failures in tax suites** (e.g., `tax-cost-enrichment.test.ts`, reproduced in isolation before/independently of R2). Market, catalog, watchlist and R2 suites are green. This is recorded as an external baseline issue, not an R2 regression.

## AB. Financial Safety

Read-only owner DB after the build:

- transactions **172**;
- reconstructions **1**;
- lots **3**.

No new position, holding, transaction, lot, cost basis or tax row. The catalog and quote tables are the only writes of the feature.

## AC. Documentary Pending

Preserved: `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`.

## AD. Build

| Item | Value |
|---|---|
| Build ID | **`0.4.0+ce4c4da23c3c`** |
| Installer | `apps/atlas-app/src-tauri/target/release/bundle/nsis/Atlas_0.4.0_x64-setup.exe` |
| Installer SHA-256 | **`32b30fab125169ca2503444714abed141520c268609b5ae3f8d32a3edbcd221d`** |
| Installer size | 44,666,133 B |
| Stable installer | `release/0.4.0/Atlas_0.4.0_x64-setup.exe` **untouched** |
| Stable SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` |

Installer provenance: **PASS**. Workspace provenance: **PASS**.

## AE. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=installed` → **OK**. API bundle, frontend identity, build ID, commit, migrations (60) and companion all match.

## AF. Installed Pilot

Installed and launched at `%LOCALAPPDATA%\Atlas`.

| Check | Result |
|---|---|
| `/ready` | **200** |
| database | connected |
| migrations | **60/60 up_to_date** |
| runtime build ID | **`0.4.0+ce4c4da23c3c`** |
| provenance (installed) | **PASS** |
| stable installer | intact |

## AG. Human Validation Instructions

1. Open **Radar** in the installed Atlas.
2. Capture the before state in **Cobertura do mercado**: catalogados / com cotação / elegíveis / setores com 2+ ativos / pendentes.
3. Click **`Atualizar cobertura do mercado`** once. Expect:
   - about **+5 catalogados / +5 com cotação / +5 elegíveis**;
   - **1 list + 5 quote = 6 calls** (single-symbol plan);
   - the remaining queue shows as “aguardando orçamento”, not as failures.
4. Repeat the click **2–3 times** (after the 30s service cooldown). Each run must advance to **different** tickers; fresh assets must not be re-fetched.
5. Open an Asset Hub in a sector that previously had only one eligible peer:
   - **MRVE3** (Consumer Durables), **PETR4** (Energy Minerals),
   - **ABEV3** (Consumer Non-Durables), **COGN3** (Commercial Services).
   Check whether “Sem pares suficientes” became real peers; if the provider limit still leaves it empty, record it honestly.
6. Confirm **nothing financial changed** (positions, patrimony, cost, DARF).
7. Re-run the HV prompt with the real before/after metrics and the observed calls.

**The owner decides and clicks. Automation does not simulate these actions.**

## AH. Before / After Coverage Metrics

| Metric | Before | After (expected shape; owner fills) |
|---|---|---|
| Cataloged | **15** | +5 per run |
| With quote | **15** | +5 per run |
| Eligible | **15** | +5 per run |
| Sectors represented | **7** | grows with new sectors |
| Sectors with 2+ peers | **3** | grows when a gap sector reaches 2 |
| Pending | **0** | later partial/failure rows |
| Provider calls | 6/run | 6/run max |
| Transactions | **172** | **172** |
| Reconstructions | **1** | **1** |
| Lots | **3** | **3** |

## AI. Provider Errors / Limits

- Current plan: single-symbol only; **max 5 new symbols per run**.
- The discovery list is 200 items; it is a **window**, not a promise of full-market coverage.
- Previous rate-limit event (08:04) remains a provider-plan constraint; R2 stops the queue on 429 instead of hammering.
- No new provider call was made by this implementation phase itself.

## AJ. Git Diff

Code (implementation + tests):

- `apps/api/src/application/market-catalog/ingest-market-catalog.ts`
- `apps/api/src/application/portfolios/opportunity-radar/get-external-radar.use-case.ts`
- `apps/api/src/modules/market-catalog/market-catalog.controller.ts`
- `apps/atlas-app/src/features/assets/api.ts`
- `apps/atlas-app/src/features/assets/hooks.ts`
- `apps/atlas-app/src/features/assets/components/MarketUniverseCard.tsx`
- `packages/database/src/repositories/market-instrument.repository.ts`
- `tests/api/market-catalog.test.ts`
- `tests/api/app-24c-r2-external-coverage-expansion.test.ts`

Documentation: this report.

## AK. Commits

- `916eb8c` — `feat(APP-24C-R2): bounded external coverage window, sector-gap priority and coverage read model`
- `ce4c4da` — `fix(APP-24C-R2): count actually-created catalog rows in newCataloged`
- this report (docs only)

## AL. Push

**`NOT_EXECUTED`.**

## AM. Final Verdict

R2 is **implemented, tested, built, installed and honest**. It can grow coverage in bounded increments without repeating fresh work, without violating the provider budget and without touching the ledger.

The one thing it cannot do by itself is prove **real growth**: that requires the owner to click the new action. Until then, the growth and real-peer verdicts stay pending — not failed.

## AN. Recommended Next Phase

After the owner completes the human coverage run:

- **`APP-24B-R3`** — richer external discovery/screeners, now that the universe is wider; or
- **`APP-24E-R2`** — briefing personalization; or
- **`APP-24C-R3`** — further coverage only if the provider budget still supports safe expansion.

Do not advance automatically.
