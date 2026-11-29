# PROJECT ATLAS — APP-24D-R1-HARDENING

# ATTENTION RULES + PREFERENCES API CERTIFICATION

- **Phase:** `APP-24D-R1-HARDENING`
- **Mode:** Tests + focal refactor for testability. **Zero financial changes, zero migrations.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T03:10–03:30-03:00`

## Verdicts

- `APP_24D_R1_ALERT_RULES_UNIT_TESTED`
- `APP_24D_R1_ATTENTION_PREFERENCES_API_VALIDATED`
- `APP_24D_R1_ASSET_MUTE_API_VALIDATED`
- `APP_24D_R1_ATTENTION_MULTI_USER_ISOLATION_VALIDATED`
- `APP_24D_R1_ATTENTION_ANTI_ENUMERATION_VALIDATED`
- `APP_24D_R1_ALERT_HISTORY_PRESERVATION_VALIDATED`
- `APP_24D_R1_ATTENTION_IDEMPOTENCY_RECERTIFIED`
- `APP_24D_R1_ZERO_PROVIDER_CALLS_VALIDATED`
- `APP_24D_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24D_R1_HARDENING_CERTIFIED`
- `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING` (owner DB still has 0 signals)

---

## A. Executive Summary

The previously open gaps are closed:

1. the pure attention rules were **extracted** from the Nest service into a dependency-free module and covered by
   **9 unit tests** (thresholds, direction, model version, missing baseline, highlight transitions, news, watchlist);
2. the preferences/mute/seen/dismiss contract is covered by **10 real API tests** on the test database, through the
   same esbuild-transformed wiring the packaged app uses (the environment where the earlier DI bugs hid);
3. the existing attention DB suites remain green (**8/8**), plus the briefing suites.

No new alert types, no provider calls, no writes to financial tables, no schema change.

---

## B. Baseline

| Item | Value |
|---|---|
| migrations | **60/60** |
| owner signals / preferences | 0 / 0 |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| threshold | default 5 · conservative 10 · sensitive 3 |

## C. Open Gaps (before)

- pure rule tests — **closed**;
- API tests for preferences/mute — **closed**;
- human signal validation — **still pending** (owner has no real signals).

## D. Pure Rule Inventory

New `apps/api/src/application/attention/attention-signal-rules.ts` (no Nest, no DB, no I/O):

`SCORE_CHANGE_THRESHOLD`, `scoreSignalsFor`, `newsSignalsFor`, `applyWatchlistPriority`.
The service now imports them; behavior is unchanged (verified by the existing suites + typecheck).

## E. Score Threshold Tests

| Case | Result |
|---|---|
| 70→73 @ sensitive (3) | alert |
| 70→74 @ default (5) | no alert |
| 70→75 @ default | alert |
| 70→79 @ conservative (10) | no alert |
| 70→80 @ conservative | alert |
| 70→70 | no alert |

## F. Model Version Tests

Different `modelVersion` → no score/highlight signals. Missing previous snapshot or previous `marketScore=null`
→ baseline only (no delta alert).

## G. Highlight Transition Tests

`MEDIUM→HIGH` = entered; `HIGH→MEDIUM` = left; `HIGH→HIGH` = no transition alert.

## H. Severity Tests

`|Δ| ≥ 10` → `HIGH_ATTENTION`; 5–9 → `ATTENTION`; highlight entry = ATTENTION, exit = INFO. Direction (`subiu` /
`caiu`) preserved while the threshold is absolute.

## I. Watchlist Context Tests

`applyWatchlistPriority` raises ATTENTION → HIGH_ATTENTION for watched assets **without adding rows** (single fact,
one signal). Disabled preference leaves severity unchanged.

## J. Preference Filtering Tests

API-level: with `externalDiscoveryEnabled=false` and a muted asset, both signals disappear from the unread list and
the count, while the DB rows remain.

## K. Asset Mute Tests

Mute → 200, duplicate mute → one row, `mutedAssetIds` exposed in GET preferences; unmute → 200, repeated unmute →
200 (idempotent, documented contract); unknown asset → 404.

## L. History Preservation

After mute and after dismiss the `attention_signals` rows persist (asserted by direct DB count). `seen_at` and
`dismissed_at` are the only mutated fields, and only on their own endpoints.

## M. API GET Preferences

Authenticated → 200 with defaults; **no row created** by reading (lazy defaults). Unauthenticated → 401.

## N. API PUT Preferences

Valid strict payload → 200 and persisted; same payload twice → 200, still one row; invalid sensitivity → 400;
unknown field → 400; unauthenticated → 401.

## O. Mute API

`POST /preferences/mute/:assetId` → 200; repeat → 200/one row; nonexistent asset → 404.

## P. Unmute API

`DELETE /preferences/mute/:assetId` → 200; repeat → 200 (idempotent); row removed.

## Q. Seen API

`POST /:id/seen` → 200, `seen_at` set; unread count decreases. Foreign user → 404.

## R. Dismiss API

`POST /:id/dismiss` → 200, `dismissed_at` set, row preserved; foreign user → 404.

## S. Multi-User Isolation

User A's PUT/mute does not affect User B's GET (defaults remain). DB test also proves mutes are per user.

## T. Anti-Enumeration

Muting an unknown asset → 404. Seen/dismiss of another user's signal → 404 (service searches only the caller's
signals).

## U. Dedup / Idempotency

Same `dedup_key` appended twice → 1 row (API test + DB test); the existing news/score/dicovery keys are unchanged.

## V. Controller DI Audit

`AttentionSignalsController` uses `@Inject(AttentionSignalService)` explicitly. No implicit constructor injection.

## W. Service DI Audit

`AttentionSignalService` uses explicit `@Inject` for the signal repo, preference repo, watchlist repo and asset repo
— the packaged esbuild bundle resolves all of them.

## X. Provider Boundary

The API test stubs `global.fetch` and asserts **zero calls** across preferences/mute/seen/dismiss. No Radar refresh
is triggered.

## Y. Financial Safety

API test asserts `transactions`, reconstructions and lots unchanged. Gate **0**, certification **0**, documentary
**exit 2**; owner DB transactions **172**.

## Z. Documentary Pending

Preserved.

## AA. Migrations

None — 60/60.

## AB. Existing Regression Tests

Attention DB **4/4**, preferences/mutes DB **4/4**, briefing **8/8**, consolidated Today suites remain green.

## AC. New Unit Tests

`tests/app/attention-rules.test.ts` — **9/9** (pure, no DB).

## AD. New API Tests

`tests/api/attention-preferences.test.ts` — **10/10** (real Nest app + test DB + auth + supertest).

## AE. Typecheck

**29/29**.

## AF. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+8ecd0c68a563` |
| installer | 44,652,703 B · SHA-256 `0e7b341351d04b6e505f662face6224fb654900afe843a9cdf6a0bfb081e70d0` |
| frontend dist | `9273feda46b3fdda55af9d7c922e4ae7a160705213e738e1b3dba2e2899af60a` |
| API bundle | `bf8355d6…5b35` (rules extraction) |
| migrations | `60` |

## AG. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched.

## AH. Owner Signal State

`attention_signals = 0`, `attention_preferences = 0`, transactions **172**. No fabricated signals in the owner DB.

## AI. Human Validation Pending

`APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING` — automated test data is **not** owner evidence. The human flow
(two explicit analyses, bell, mute, sensitivity, restart) remains outstanding.

## AJ. Git Diff

| File | Change |
|---|---|
| `attention-signal-rules.ts` (new) | pure rules extracted (no behavior change) |
| `attention-signal.service.ts` | imports rules, uses `applyWatchlistPriority` |
| `tests/app/attention-rules.test.ts` | 9 unit tests |
| `tests/api/attention-preferences.test.ts` | 10 API tests |
| `tests/app/app-24e-daily-briefing.test.tsx` | mock the attention hook (test-only fix) |

## AK. Commits

`test(APP-24D-R1-HARDENING): pure attention rules + preferences API certification, extract testable rules` + this
report.

## AL. Push

**`NOT_EXECUTED`.**

---

## AM. Final Verdict

> ### `APP_24D_R1_ALERT_RULES_UNIT_TESTED`
> ### `APP_24D_R1_ATTENTION_PREFERENCES_API_VALIDATED`
> ### `APP_24D_R1_ASSET_MUTE_API_VALIDATED`
> ### `APP_24D_R1_ATTENTION_MULTI_USER_ISOLATION_VALIDATED`
> ### `APP_24D_R1_ATTENTION_ANTI_ENUMERATION_VALIDATED`
> ### `APP_24D_R1_ALERT_HISTORY_PRESERVATION_VALIDATED`
> ### `APP_24D_R1_ATTENTION_IDEMPOTENCY_RECERTIFIED`
> ### `APP_24D_R1_ZERO_PROVIDER_CALLS_VALIDATED`
> ### `APP_24D_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24D_R1_HARDENING_CERTIFIED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`

The honest sentence:

> The alert system can now be trusted before it is trusted with louder alerts: thresholds proven, scope proven,
> silence proven not to erase history.

### Next

1. Human signal validation (two explicit analyses; bell; preferences; mute; restart).
2. Then **APP-24C-R2** (external coverage) or **APP-24E-R2** (briefing personalization), explicitly chosen.
