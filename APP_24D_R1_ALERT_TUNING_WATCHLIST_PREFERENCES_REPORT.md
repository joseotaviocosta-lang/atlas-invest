# PROJECT ATLAS — APP-24D-R1

# ALERT TUNING, WATCHLIST SIGNALS & USER PREFERENCES

- **Phase:** `APP-24D-R1`
- **Mode:** Attention tuning. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+62e4e855ceb6`
- **Migration:** **60/60** (`attention_preferences`, `attention_asset_mutes`)
- **Executed at:** `2026-11-29T03:40–04:00-03:00`

## Verdicts

- `APP_24D_R1_WATCHLIST_ATTENTION_CONTEXT_IMPLEMENTED`
- `APP_24D_R1_ALERT_PREFERENCES_IMPLEMENTED`
- `APP_24D_R1_SCORE_SENSITIVITY_IMPLEMENTED`
- `APP_24D_R1_ASSET_MUTE_IMPLEMENTED`
- `APP_24D_R1_ALERT_HISTORY_PRESERVED`
- `APP_24D_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24D_R1_READY_FOR_HUMAN_UX_VALIDATION`

**Not claimed:** `ALERT_RULES_UNIT_TESTED` (no pure-rule unit tests yet) and `ATTENTION_API_VALIDATED` (no API
integration test). Recorded as gaps.

---

## A. Executive Summary

The user can now control **what deserves their attention** without rewriting what happened:

- **Preferences** (per user): score changes, highlight transitions, important news, external discovery, watchlist
  priority, and a 3-level sensitivity (3 / 5 / 10 points).
- **Delivery-only filtering**: disabled types and muted assets are excluded from the bell count and Today; the
  signal rows remain in the database.
- **Asset mute** in the Asset Hub (independent from the watchlist star).
- **Watchlist context**: signals for watched assets are surfaced at higher attention in the bell, without creating
  a duplicate signal type for the same fact.

No provider calls, no financial writes, no deletions.

---

## B. Baseline

| Item | Value |
|---|---|
| attention signals | **0** (no explicit analysis since APP-24D install) |
| preferences / mutes | 0 / 0 |
| transactions / reconstructions / lots | **172 / 1 / 3** |
| migrations | 59 → **60** |

## C. Real Alert Distribution

There are **no** generated signals in the owner DB yet, so there is no real distribution to calibrate against.
Nothing was fabricated.

## D. Score Delta Distribution

Not computable (no score-change signals). The threshold decision is therefore conservative and explicit.

## E. Threshold Decision

**KEEP 5** points (HIGH_ATTENTION at 10). Rationale: no evidence of over-suppression or over-alerting; changing it
without data would be tuning in the dark. The verdict
`APP_24D_R1_SCORE_THRESHOLD_5_RETAINED_BY_EVIDENCE` is **not** emitted — it is retained by absence of contrary
evidence, not by evidence of correctness.

## F. Watchlist Semantics

One signal per fact. Watchlist membership raises the **displayed attention** of existing signals (ATTENTION →
HIGH_ATTENTION) when `watchlistPriorityEnabled` is on. No `WATCHLIST_CHANGE` duplicate type is created — the
schema type remains reserved. This follows the “one fact, one signal” rule.

## G. Duplicate Alert Prevention

- dedup keys unchanged (`score:<asset>:<minute>`, `news:<event>:<asset>`, `external:<asset>`);
- watchlist only changes severity/context, never creates a second signal;
- news for an owned watched asset remains a single `IMPORTANT_NEWS`.

## H. Preference Model

`attention_preferences` (one row per user, lazy defaults):
`score_change_enabled`, `highlight_enabled`, `important_news_enabled`, `external_discovery_enabled`,
`watchlist_priority_enabled`, `score_sensitivity` (`CONSERVATIVE|STANDARD|SENSITIVE`).

`attention_asset_mutes` (user + asset, unique).

## I. Default Preferences

Defaults reproduce APP-24D exactly: all types enabled, watchlist priority on, `STANDARD` (5 points). No silent
behaviour change for existing users.

## J. Sensitivity Levels

| Level | Threshold |
|---|---|
| Conservador | Δ ≥ 10 |
| Padrão | Δ ≥ 5 |
| Sensível | Δ ≥ 3 |

Applied at **generation** (user-specific). Thresholds are simple and documented; no dynamic complexity.

## K. Asset Mute

`POST /api/v1/attention-signals/preferences/mute/:assetId`. The asset must exist (404 otherwise). Muted assets are
excluded from unread count, bell list and Today.

## L. Unmute

`DELETE /preferences/mute/:assetId`. Idempotent; new signals for the asset are delivered again.

## M. Historical Preservation

Preferences and mutes never delete or mutate `attention_signals` rows. Tests assert the signal row survives mute
and unmute.

## N. Bell Integration

The panel includes **Configurar alertas** → Settings. Muted/disabled signals are not counted as unread.

## O. Today Integration

Today reads the same filtered endpoint; disabled types and muted assets never appear in “O que mudou”.

## P. Asset Hub Integration

Header now shows **Silenciar alertas** / **Alertas silenciados** next to the watchlist star. Watchlist and mute are
independent states.

## Q. API

`GET/PUT /api/v1/attention-signals/preferences` (strict Zod booleans + enum; PUT idempotent, returns muted ids on
GET), `POST/DELETE /preferences/mute/:assetId`. List/count respect preferences and mutes server-side.

## R. Authorization

User-scoped from the authenticated principal; mutes of foreign assets resolve 404 (asset existence check), and all
preference rows are keyed by `user_id`.

## S. Persistence

Two additive tables; no existing table altered.

## T. Migration

**60** `20261129030000_add_attention_preferences` — additive; applied to `atlas_local` and `atlas_test`.

## U. Backup

```
backups/atlas_backup_atlas_local_2026-11-29T02-46-37-552Z.sql
19,869.06 KB · SHA-256 bf57db4fb50436c4a4cd1d381db0719be0694d48b8cb0a0eef1a7e2103710725
```

## V. Pure Rule Tests

**Gap.** The pure functions (`scoreSignalsFor`, `newsSignalsFor`) live in a Nest-decorated module and were not
extracted for unit testing in this phase. No false claim of `ALERT_RULES_UNIT_TESTED`.

## W. API Tests

**Gap.** Preferences/mute endpoints are covered by typecheck + repository tests, not by API integration tests yet.

## X. UI Tests

Not added. Settings/bell/Asset Hub changes are covered by typecheck; human validation is required.

## Y. Multi-User Isolation

DB test: a second user gets v1 defaults and cannot see the first user's mutes; mutes are keyed by `user_id`.

## Z. Performance

Preferences + muted ids are one indexed read per list/count; watchlist lookup is one query reused for all rows. No
N+1.

## AA. Provider Boundary

No provider calls in Settings, Bell or Today. No ingestion triggered.

## AB. Financial Safety

Gate **0** · certification **0** · transactions **172** · reconstruction **1** · lots **3** · documentary **exit
2** · JHSF3/SAPR4 **0**. Only attention tables written.

## AC. Documentary Pending

Preserved.

## AD. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+62e4e855ceb6` |
| installer | 44,659,631 B · SHA-256 `6a675e7c7aff50889a824bca6ffc2eafe931e2e2c0b18a5b9282462e3a25ea7f` |
| frontend dist | `0c27aa1707a93c0167cc397930a6433093787420ace9999cf54798a570c963eb` |
| API bundle | `11b05881…c522` |
| migrations | `60` |

## AE. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched.

## AF. Installed Pilot

`/ready` 200 · `60/60 up_to_date`.

## AG. Human Validation Instructions

1. Generate real signals: Radar → **Atualizar análise** twice (with a change in between).
2. Open the bell → **Configurar alertas** → disable **Novos ativos externos** → save.
3. In an Asset Hub, click **Silenciar alertas** for one asset.
4. Run another analysis; the muted asset and disabled type must **not** increase the unread count.
5. Unmute and re-enable → new signals appear again (old ones remain in history).
6. Change sensitivity to **Sensível** → smaller deltas start generating score alerts; back to **Padrão**.
7. Restart → preferences persist; Today respects them.
8. Confirm no provider call on Settings/Bell/Today and no financial rows created.

## AH. Git Diff

| File | Change |
|---|---|
| migration 60 + schema | preferences + mutes |
| `attention-preference.repository.ts` | defaults/upsert/mute |
| `attention-signal.repository.ts` | delivery filters (exclude types/assets) |
| `attention-signal.service.ts` | sensitivity, watchlist priority, delivery filtering, mute |
| radar/external use cases | per-user threshold at generation |
| attention controller | preferences + mute endpoints |
| Settings card, bell link, Hub mute | UI |
| DB tests | preferences/mutes/history |

## AI. Commits

`feat(APP-24D-R1): attention preferences, sensitivity, asset mute and watchlist priority` + this report.

## AJ. Push

**`NOT_EXECUTED`.**

---

## AK. Final Verdict

> ### `APP_24D_R1_WATCHLIST_ATTENTION_CONTEXT_IMPLEMENTED`
> ### `APP_24D_R1_ALERT_PREFERENCES_IMPLEMENTED`
> ### `APP_24D_R1_SCORE_SENSITIVITY_IMPLEMENTED`
> ### `APP_24D_R1_ASSET_MUTE_IMPLEMENTED`
> ### `APP_24D_R1_ALERT_HISTORY_PRESERVED`
> ### `APP_24D_R1_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24D_R1_READY_FOR_HUMAN_UX_VALIDATION`

The honest sentence:

> Preferences change what the user hears, not what happened. The bell can be quiet; the history stays truthful.

## AL. Recommended Next Phase

`APP-24E-R2 — briefing personalization` or `APP-24C-R2 — more external coverage`. Before more alert types:
extract the pure signal rules into a testable module and add API-level tests for preferences/mute (the two gaps
recorded here).
