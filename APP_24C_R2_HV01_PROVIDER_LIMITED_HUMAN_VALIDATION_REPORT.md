# PROJECT ATLAS — APP-24C-R2-HV01

# PROVIDER-LIMITED HUMAN VALIDATION

- **Phase:** `APP-24C-R2-HV01`
- **Mode:** Read-only certification of the owner's real runs. **Zero source changes, zero DB edits, zero forced quotes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+ce4c4da23c3c`
- **Migrations:** **60/60**
- **Captured at:** `2026-11-30T09:19–09:25-03:00` (runs at 08:34–09:16)

## Status

> ### `APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`
> ### Classification: **`EXTERNAL_PROVIDER_RATE_LIMIT`** — not an implementation failure.

The owner's five real clicks proved **progressive discovery, sector-gap priority, fail-fast, budget preservation and retryable persistence**. They did **not** prove quote/eligibility growth, because the provider rate-limited the first quote call on every run.

---

## A. Executive Summary

| Evidence | Result |
|---|---|
| Cataloged | **15 → 20** (+5) |
| With quote | **15 → 15** (unchanged) |
| Eligible | **15 → 15** (unchanged) |
| Pending | **5** |
| Sectors represented | **7 → 10** |
| Sectors with 2+ eligible | **3** (unchanged) |
| New candidates per run | **1 different ticker**, no repeats |
| Calls per human run | **2 / 6** (1 list + 1 quote) |
| Rate-limit failures | **1 per run**, 5 runs |
| Fail-fast | queue stopped with **4 calls remaining** |
| Retryable rows | **5**, all `PROVIDER_RATE_LIMITED` |
| Terminal failures | **0** |
| Transactions / reconstructions / lots | **172 / 1 / 3** |
| Positions created by coverage | **0** |

The provider refused the quote endpoint, not the discovery endpoint. The Atlas kept discovering sectors and candidates, but **refused to promote any instrument without a real quote**.

## B. Human Baseline

- cataloged **15**, quoted **15**, eligible **15**
- sectors represented **7**, sectors with 2+ eligible **3**
- pending **0**, never attempted **1** (BBDC4)
- financial **172 / 1 / 3**
- migrations **60/60**

## C. Human Runs

The authoritative run log shows **five** explicit owner runs:

| # | Started (local) | Candidate attempted | New cataloged | New quoted | New eligible | Calls | Remaining | Result |
|---|---|---|---|---|---|---|---|---|
| 1 | 08:34:26 | **AALR3** | 1 | 0 | 0 | 2 | 4 | `PROVIDER_RATE_LIMITED` |
| 2 | 08:35:31 | **ALLD3** | 1 | 0 | 0 | 2 | 4 | `PROVIDER_RATE_LIMITED` |
| 3 | 08:38:15 | **ALPA4** | 1 | 0 | 0 | 2 | 4 | `PROVIDER_RATE_LIMITED` |
| 4 | 08:39:38 | **AMBP3** | 1 | 0 | 0 | 2 | 4 | `PROVIDER_RATE_LIMITED` |
| 5 | 09:16:52 | **ANIM3** | 1 | 0 | 0 | 2 | 4 | `PROVIDER_RATE_LIMITED` |

Each run attempted **exactly one** new candidate and stopped on the first quote refusal. The visual sequence reported by the owner (`15 → 16 → 17 → 19 → 20`) merged one step; the DB proves **five** runs and **+5** catalog rows.

## D. Catalog Growth

`15 → 16 → 17 → 18 → 19 → 20` — **+5**, one new instrument per run, all distinct:

- AALR3 (Health Services)
- ALLD3 (Technology Services)
- ALPA4 (Consumer Non-Durables)
- AMBP3 (Commercial Services)
- ANIM3 (Consumer Services)

All five are persisted with `coverage_state = NONE`, `history_days = 0`, `last_quote_date = NULL`, `attempt_count = 1`, `last_failure_reason = PROVIDER_RATE_LIMITED`.

**Catalog discovery works even when quotes fail.** This is discovery, not promotion.

## E. Quote Growth

**15 → 15.** Zero new quotes.

This is the expected consequence of the provider refusing the first quote call. No synthetic quote, no seeded close, no fake coverage was written.

## F. Eligibility Growth

**15 → 15.** None of the five new instruments became `SUFFICIENT_FOR_RADAR`.

The eligibility gate stayed closed: no quote → no history → no eligibility. This is the correct fail-closed behavior.

## G. Sector Diversity Growth

**7 → 10** sectors represented:

| Sector | Instruments | Eligible |
|---|---|---|
| Finance | 7 | 7 |
| Utilities | 2 | 2 |
| Retail Trade | 2 | 2 |
| Commercial Services | 2 | 1 |
| Consumer Non-Durables | 2 | 1 |
| Consumer Durables | 1 | 1 |
| Energy Minerals | 1 | 1 |
| Consumer Services | 1 | 0 |
| Health Services | 1 | 0 |
| Technology Services | 1 | 0 |

The new rows added real provider sector metadata (Health, Technology, Consumer Services) even without quotes. Diversity grew; peer utility did not.

## H. Sector Peer Coverage

**3 of 10** sectors have 2+ eligible instruments — unchanged from baseline.

The new sectors each have only one cataloged instrument and zero eligible. `Sem pares suficientes` remains honest for them. **No peer improvement is claimed.**

## I. Provider Rate Limit Evidence

Five consecutive runs, each with exactly **one** `PROVIDER_RATE_LIMITED` failure:

- `failureReasons: { PROVIDER_RATE_LIMITED: 1 }`
- `stopReason: PROVIDER_RATE_LIMITED`
- duration 250–976 ms
- no `PROVIDER_UNAVAILABLE`, no `PROVIDER_TIMEOUT`, no terminal errors

The provider limit is external to the Atlas. The discovery list call succeeded (200 instruments); the **quote** call was refused.

## J. Fail-Fast Evidence

Every run stopped immediately after the first refusal:

- `attempted: 0` (the quote never produced a result)
- `failed: 1` (the refused symbol, recorded)
- `callsUsed: 2`, `callsRemaining: 4`
- the remaining candidates were **not** called

No retry storm, no second quote attempt, no budget burn in a loop. This is the R2 fail-fast contract in production.

## K. Provider Budget Evidence

- Human runs: **2/6 calls** each.
- Previous healthy runs: **6/6** (e.g., 2026-11-29 18:33: 1 list + 5 singles).
- No run exceeded **6** calls.
- The 4 unused calls were deliberately left unused after fail-fast.

## L. Retryable State Evidence

Five rows persist `PROVIDER_RATE_LIMITED` with `attempt_count = 1`:

| Ticker | Sector | Last attempt |
|---|---|---|
| AALR3 | Health Services | 08:34:26 |
| ALLD3 | Technology Services | 08:35:31 |
| ALPA4 | Consumer Non-Durables | 08:38:15 |
| AMBP3 | Commercial Services | 08:39:38 |
| ANIM3 | Consumer Services | 09:16:52 |

The later runs also show `skippedCooldown` containing the earlier tickers (AALR3, ALLD3, ALPA4…), proving the cooldown is persisted and respected between runs. No ticker was retried inside the 10-minute window.

## M. Fresh Skip Evidence

The same **10 fresh** assets were reported as `skippedFresh` in **every** run:

`ISAE4, COGN3, MGLU3, PETR4, CSAN3, ITUB4, ITSA4, BPAC11, MOVI3, MRVE3`

Their `last_attempt_at` did **not** change during the five runs (still 2026-11-29 09:44/18:33). Fresh assets consumed **zero** calls. BBDC4 (never attempted) and the five older eligible assets remained pending/stale without being called because the new never-attempted candidate had higher priority and the run stopped early.

## N. Progressive Candidate Evidence

Each run attempted a **different** new ticker:

`AALR3 → ALLD3 → ALPA4 → AMBP3 → ANIM3`

No candidate was repeated. The catalog grew by one per run. **Sector-gap priority was visible in practice**: AALR3 (Health Services, 0 eligible peers) was selected ahead of BBDC4 (Finance, 7 eligible peers), even though BBDC4 was also never attempted. The queue is not simply alphabetical and is not stuck on the same names.

## O. Owner DB State

```
cataloged 20 · quoted 15 · eligible 15 · pending 5
neverAttempted 1 (BBDC4) · retryable 5 · terminal 0
sectors 10 · sectorsWithPeers 3
```

Pending rows: AALR3, ALLD3, ALPA4, AMBP3, ANIM3 — all `NONE`, zero history, rate-limited.

## P. Ingestion Run History

The last five runs are the human runs above. The previous healthy runs remain:

| Started | Calls | Inserted | Updated | Quotes | Result |
|---|---|---|---|---|---|
| 2026-11-29 18:33 | 6 | 3 | 2 | 303 | OK |
| 2026-11-29 09:44 | 6 | 0 | 5 | 298 | OK |
| 2026-11-28 09:02 | 6 | 2 | 2 | 236 | OK |

The R2 discovery window is visible in the human runs: `discovered: 200`, `requested: 200`. The old runs used the previous 20-item window. The window change is real and effective.

## Q. Financial Invariants

- transactions **172**
- reconstructions **1**
- lots **3**

Exactly the baseline. No ledger write, no cost-basis change, no tax row.

## R. Position Safety

None of the five new catalog instruments has a transaction:

| Ticker | Transactions |
|---|---|
| AALR3 | 0 |
| ALLD3 | 0 |
| ALPA4 | 0 |
| AMBP3 | 0 |
| ANIM3 | 0 |

`annual_opening_position_inputs = 0`. No position or holding was created by discovery.

## S. Build / Migration State

| Item | Value |
|---|---|
| Installed build | **`0.4.0+ce4c4da23c3c`** |
| `/ready` | **200** |
| migrations | **60/60 up_to_date** |
| stable installer | **intact** `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` |
| source changes | **0** |

## T. Human Verdicts

> ### `APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`
> ### `APP_24C_R2_PROGRESSIVE_CATALOG_DISCOVERY_HUMAN_VALIDATED`
> ### `APP_24C_R2_SECTOR_DIVERSITY_DISCOVERY_HUMAN_VALIDATED`
> ### `APP_24C_R2_PROVIDER_RATE_LIMIT_HUMAN_VALIDATED`
> ### `APP_24C_R2_FAIL_FAST_ON_RATE_LIMIT_HUMAN_VALIDATED`
> ### `APP_24C_R2_RETRYABLE_STATE_HUMAN_VALIDATED`
> ### `APP_24C_R2_PROVIDER_BUDGET_HUMAN_VALIDATED`
> ### `APP_24C_R2_ZERO_POSITION_CREATION_HUMAN_VALIDATED`
> ### `APP_24C_R2_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`

## U. Pending Human Gates

Kept open — **not failures**:

- `APP_24C_R2_EXTERNAL_COVERAGE_GROWTH_HUMAN_VALIDATED` — needs quoted > 15 and eligible > 15 in the owner DB.
- `APP_24C_R2_REAL_SECTOR_PEER_COVERAGE_IMPROVED` — needs `sectorsWith2PlusAssets > 3` or an Asset Hub that previously had no peer showing real peers.
- `APP_24C_R2_RETRYABLE_RESUMPTION_HUMAN_VALIDATED` — needs an old retryable to be resumed after cooldown/provider recovery and succeed.

## V. Provider Limitation Classification

**`EXTERNAL_PROVIDER_RATE_LIMIT`** — not `IMPLEMENTATION_FAILURE`.

The Atlas did exactly what a provider-limited system should do:

- kept discovering real catalog entries;
- did not promote any instrument without a quote;
- preserved the pending queue;
- respected the rate limit;
- stopped early instead of wasting the call budget;
- stored retryable state.

## W. Source Changes

**NONE.** No code, schema, migration or test change in this phase.

## X. Git Diff

Documentation only (this report).

## Y. Commits

This report only.

## Z. Push

**`NOT_EXECUTED`.**

---

## AA. Final Verdict

> ### `APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`

R2 is **functionally validated under external provider limitation**. Discovery, sector diversity, fail-fast, budget discipline, retryable persistence, position safety and financial immutability are proven by the owner's real runs.

Useful coverage growth and real peer improvement remain **unproven**, because the provider did not deliver a single quote for the new candidates.

## AB. Next Retry Condition

- Wait for a real provider release window. **Do not guess its duration.**
- Execute **one** explicit human run of `Atualizar cobertura do mercado (até 5 novos)`.
- Capture before/after:
  - `newQuoted > 0`;
  - `newEligible > 0`;
  - `sectorsWith2PlusAssets`;
  - whether an old retryable resumed after cooldown.
- If the provider is still rate-limited, stop and wait again. No consecutive clicking.

Only then can the pending growth/peer/resumption verdicts be emitted.

## AC. Recommended Next Phase

The external limitation does not have to block the whole roadmap. Options:

- **`APP-24B-R3`** — richer external discovery/screeners using the coverage already available;
- **`APP-24E-R2`** — briefing personalization.

Do not advance automatically.
