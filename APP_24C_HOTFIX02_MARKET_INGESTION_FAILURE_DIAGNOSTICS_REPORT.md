# PROJECT ATLAS — APP-24C-HOTFIX-02

# MARKET INGESTION ITEM FAILURE DIAGNOSTICS & REAL PROVIDER CONTRACT

- **Phase:** `APP-24C-HOTFIX-02`
- **Mode:** Diagnostics + taxonomy. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+181b44b969c8`
- **Migration:** **56/56** (no new migration)
- **Executed at:** `2026-11-28T22:00–22:30-03:00`

## Verdicts

- `APP_24C_HOTFIX02_INGESTION_FAILURE_TAXONOMY_IMPLEMENTED`
- `APP_24C_HOTFIX02_PARTIAL_SUCCESS_VALIDATED`
- `APP_24C_HOTFIX02_MARKET_INGESTION_FAILURES_EXPLAINED` (batch-level rejection; exact HTTP status now instrumented)
- `APP_24C_HOTFIX02_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT` (owner DB still 0; one authenticated click remains)

Not claimed: `REAL_PROVIDER_CONTRACT_VALIDATED` (the exact provider status was discarded by the previous build; the
new build records it), `EXTERNAL_MARKET_COVERAGE_ESTABLISHED`, `READY_FOR_APP_24B_R1`.

---

## A. Executive Summary

The 20 failures were **not 20 independent item failures**. They were **two batch-level provider rejections**
counted as ten failures each:

```
run 5c925d50… · LIVE · limit 20 · discovered 20 · requested 20
inserted 0 · updated 0 · quotes 0 · skipped 0 · failed 20
providerCalls 3 · duration 970 ms · tokenPresent=true
error_summary:
  QUOTE_BATCH_FAILED:BBDC4|BBAS3|…|ABEV3
  QUOTE_BATCH_FAILED:SBSP3|ITUB4|…|ASAI3
```

The old core wrapped each batch in `try { … } catch { failed += batch.length }` and **threw away the provider
status**. That is why the UI showed an opaque “20 falhas”: the real error (401/403/429/5xx) never left the batch
loop.

HOTFIX-02 replaces that with:

- **per-symbol outcomes** (`INSERTED | UPDATED | SKIPPED | FAILED`) and typed **reason codes**;
- **auth/rate failures are not item failures**: on a batch rejection the core switches once to **bounded
  single-symbol calls** (still ≤6 provider calls), which also disambiguates “plan doesn’t allow batches” from
  “token is invalid”;
- **partial success**: a batch returning 8 of 10 persists 8 and marks 2 `SYMBOL_NOT_RETURNED`;
- **safe per-call logs** (`kind`, `status`, symbol count, duration) and aggregate `failureReasons`;
- **UI breakdown** by reason (“18× sem cotação”, “2× símbolo não retornado”, …) plus a **Configurar BRAPI** path
  when the provider rejects the key.

---

## B. Human Evidence

Human run in the installed app (build `0.4.0+abf9268f1ac0`):

- summary loads (HOTFIX-01 fixed the DI crash);
- pressing **Atualizar universo** completes in ~1 s with `providerCalls=3`;
- result: `catalogados 0 · com cotação 0 · elegíveis 0 · adicionados 0 · cotações 0 · falhas 20`.

`api.log` for the same run:

```
catalog ingestion start tokenPresent=true limit=20 dryRun=false
catalog ingestion: discovered=20 requested=20 inserted=0 updated=0 quotes=0 skipped=0 failed=20 calls=3
```

## C. Current Run Baseline

| Field | Value |
|---|---|
| runId | `5c925d50-f33e-40a3-af25-5b899817dbd6` |
| mode | LIVE |
| requestedLimit | 20 |
| discovered / requested | 20 / 20 |
| providerCalls | 3 (1 list + 2 batches, **no retries**) |
| duration | 970 ms |
| tokenPresent | true |
| inserted / updated / quotes | 0 / 0 / 0 |
| failed | 20 (both batches) |

## D. Provider HTTP Contract

Evidence-based inference:

- 3 calls and no retry ⇒ the provider answered with a **typed HTTP error** (the core retries only network/5xx);
- <1 s for two batches ⇒ not a timeout;
- `tokenPresent=true` ⇒ the request **did** carry `Authorization: Bearer …`.

The exact status (401 vs 403 vs 429) was **not recorded** by the old build. HOTFIX-02 now logs:

```
provider call kind=QUOTE_BATCH status=<code> symbols=10 durationMs=<ms>
```

and fails fast on 401/403/429 without retrying. That is the one remaining fact the next authenticated click will
settle.

## E. Provider Response Shape

The list endpoint is proven (`200`, `stocks[]` with `stock`, `name`, `sector`, `subsector`, `close`). The quote
endpoint shape used by the core is `{ results: [{ symbol, regularMarketPrice, historicalDataPrice[] }] }`, with a
strict array check (otherwise `INVALID_PROVIDER_PAYLOAD`). The new tests use this exact shape.

## F. Symbol Normalization

No blind normalization. Request symbols are URI-encoded individually and joined with literal commas (the encoding
bug that produced `%2C` was already fixed). Matching uses exact case-insensitive equality on `symbol`; a missing
symbol becomes `SYMBOL_NOT_RETURNED` for that symbol only.

## G. Quote Field Mapping

- history: `historicalDataPrice[].date` (unix seconds) + `.close` (> 0 only);
- latest: `regularMarketPrice` (> 0 only) appended as today when it is newer than the last history point;
- no price and no history ⇒ `QUOTE_MISSING`;
- zero/negative values are rejected, never persisted.

## H. Asset Type Mapping

`STOCK` only (B3), matching the list endpoint used. Other classes stay deferred.

## I. Identity Mapping

Provider `stock` → `assets(ticker, exchange='BVMF')` (unique key) → `market_instruments(asset_id)`. Same ticker on
another exchange remains a distinct asset (tested in APP-24C).

## J. Persistence Path

`provider response → normalizeQuoteResult → upsertInstrument → recordQuotes → coverageFor → outcome`.
Each item is isolated; one persistence error yields `PERSISTENCE_ERROR` for that symbol only.

## K. Eligibility Path

`SUFFICIENT_FOR_RADAR` = quote ≤ 5 days **and** ≥ 60 daily points. A persisted asset that is not yet eligible is
`INSERTED` with reason `ELIGIBILITY_DATA_INCOMPLETE` — **never** `FAILED` (tested).

## L. Failure Taxonomy

Closed set used by the core/API:

`PROVIDER_UNAUTHORIZED`, `PROVIDER_RATE_LIMITED`, `PROVIDER_TIMEOUT`, `PROVIDER_UNAVAILABLE`,
`SYMBOL_NOT_RETURNED`, `QUOTE_MISSING`, `INVALID_PROVIDER_PAYLOAD`, `PERSISTENCE_ERROR`,
`ELIGIBILITY_DATA_INCOMPLETE`, `UNSUPPORTED_ASSET_TYPE`, `BUDGET_EXHAUSTED`, `UNKNOWN_ERROR`.

`UNKNOWN_ERROR` is a last resort; the tests assert concrete codes for every scenario.

## M. Per-Symbol Outcomes (current owner run, reclassified)

The old build did not store per-symbol rows; its run summary identifies the two batches. Reconstructed from the
persisted `error_summary`:

| Symbol | Batch | Outcome in old run | Class |
|---|---|---|---|
| BBDC4, BBAS3, B3SA3, ISAE4, COGN3, MGLU3, PETR4, CSAN3, VAMO3, ABEV3 | 1 | FAILED | batch-level provider rejection |
| SBSP3, ITUB4, ITSA4, BPAC11, RENT3, POMO4, MOVI3, VALE3, MRVE3, ASAI3 | 2 | FAILED | batch-level provider rejection |

No symbol produced a quote-missing or persistence error — the loop never reached normalization.

## N. Aggregate Failure Breakdown

New response/UI: `failureReasons: { PROVIDER_UNAUTHORIZED: 20 }` (or `SYMBOL_NOT_RETURNED: 2`, etc.) and a run
`error_summary` JSON with the same breakdown plus the first failed outcomes. For the current run the aggregate is
“20 batch-level failures”, not 20 distinct causes.

## O. Partial Success Behavior

Tested: 3 requested, provider returns 2 ⇒ **2 inserted**, `failed=1`, `SYMBOL_NOT_RETURNED=1`, no batch abort.
Valid items are committed even when siblings fail.

## P. UI Feedback

`Universo de mercado` now renders, per reason, `N× <label>` (e.g. `2× símbolo não retornado`,
`20× não autorizado`), plus `X chamadas · Y s` and, when applicable, `modo individual (lote recusado)`.
When the provider rejects the key, an explicit line + **Configurar BRAPI** link appears (instead of a generic
“20 falhas”).

## Q. API Response Changes

`POST /market-ingestion/refresh` now returns:
`outcomes[]`, `failureReasons{}`, `batchMode` (`BATCH | SINGLE_FALLBACK`), `providerError`
(`PROVIDER_UNAUTHORIZED | … | null`). Counts unchanged. No secrets.

## R. Persistence Changes

No schema change: the breakdown is stored as compact JSON in the existing `error_summary` (≤1000 chars). Runs stay
append-only.

## S. Migration

None (56 remains). No old migration edited.

## T. Tests

`tests/api/market-catalog.test.ts` — **6/6**:

1. empty summary → `200` zeros (regression for the DI crash);
2. full success with token header + persistence + summary;
3. idempotent second run;
4. **partial batch** (3 requested, 2 returned) → 2 inserted + `SYMBOL_NOT_RETURNED=1`;
5. **batch refused → single-symbol fallback** → all inserted, `batchMode=SINGLE_FALLBACK`, calls ≤ 6;
6. list 401 → typed `PROVIDER_UNAUTHORIZED` (422).

Provider calls are stubbed; no external calls in tests. DB 11/11 (catalog + snapshots), app 35/35, typecheck 29/29.

## U. Real Provider Validation

Pending **one authenticated click** in the installed build. The new log will show the exact `status` of the batch
call and either:
- single-symbol calls succeed ⇒ the provider plan rejects batches (the fallback establishes coverage); or
- single-symbol calls also 401/403 ⇒ the configured key is invalid/expired (UI now says so and links Settings).

## V. Catalog Count

**0** (unchanged).

## W. Quote Count

**0** (unchanged).

## X. Eligible Count

**0** (unchanged) ⇒ APP-24B-R1 gate not met.

## Y. External Asset Hub Validation

Blocked by zero catalog entries; the fallback path (`GET /market-instruments/:assetId`) is unchanged and covered
by the catalog tests.

## Z. Financial Safety

Gate **0** · certification **0** (`failed: []`) · transactions **172** · reconstruction **1** · lots **3** ·
documentary **exit 2** (2 artifacts) · JHSF3/SAPR4 **0**. No financial table written by ingestion.

## AA. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+181b44b969c8` |
| installer | 44,643,177 B · SHA-256 `a92837512de4383a13bf20cc01ca703dff8a474c08590bcbd783eb4819ff98df` |
| frontend dist | `13908baaa9e77510fe47f08c0539599a68af578c74a3dbb91d952dc1dafdf797` |
| API bundle | `3300e02b…7de0f` (taxonomy + fallback) |
| migrations | `56` |

## AB. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` untouched.

## AC. Human Validation

1. Radar → **Atualizar universo** (once).
2. Expected outcomes:
   - provider accepts singles ⇒ `+N adicionados`, `Elegíveis N`, note “modo individual (lote recusado)”;
   - provider rejects everything ⇒ `20× não autorizado` + **Configurar BRAPI** (no more opaque failure).
3. `api.log` will contain `provider call kind=QUOTE_BATCH status=…` and `QUOTE_SINGLE status=…` (no token).
4. Open an external asset → Hub without position; star it; restart; persists.
5. Confirm no transaction/position was created.

## AD. APP-24B-R1 Readiness

**Not yet** — requires `eligible > 0` in the owner DB. The blocker is now observable in one click:
provider plan/permission vs invalid key.

## AE. Git Diff

| File | Change |
|---|---|
| `ingest-market-catalog.ts` | outcomes, reasons, per-call status logs, auth fail-fast, single-symbol fallback, partial success, run JSON |
| `features/assets/api.ts` | ingestion response DTO extended |
| `MarketUniverseCard.tsx` | reason breakdown chips + auth CTA |
| `tests/api/market-catalog.test.ts` | partial + fallback tests (6 total) |

## AF. Commits

`181b44b` — taxonomy/fallback. This report is committed separately.

## AG. Push

**`NOT_EXECUTED`.**

---

## AH. Final Verdict

> ### `APP_24C_HOTFIX02_INGESTION_FAILURE_TAXONOMY_IMPLEMENTED`
> ### `APP_24C_HOTFIX02_PARTIAL_SUCCESS_VALIDATED`
> ### `APP_24C_HOTFIX02_MARKET_INGESTION_FAILURES_EXPLAINED`
> ### `APP_24C_HOTFIX02_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24C_EXTERNAL_COVERAGE_STILL_INSUFFICIENT`

The honest sentence:

> “20 falhas” was never a diagnosis. It was two rejected batches wearing twenty nametags. Now every symbol has an
> outcome, every rejection has a reason, and the next rejected batch will say exactly which wall it hit.

### Next

One authenticated click, then read the run outcome:
- `SINGLE_FALLBACK` with inserted > 0 → coverage established, proceed to APP-24B-R1;
- `PROVIDER_UNAUTHORIZED` on singles → configure/replace the BRAPI key (Settings → Mercado), then retry.
