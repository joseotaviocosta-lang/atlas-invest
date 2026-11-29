# PROJECT ATLAS — APP-24D

# RADAR CHANGE ALERTS & ATTENTION SIGNALS

- **Phase:** `APP-24D`
- **Mode:** Attention layer. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+00d271cb7e4a`
- **Migration:** **59/59** (`attention_signals`)
- **Executed at:** `2026-11-28T21:00–21:10-03:00`

## Verdicts

- `APP_24D_ATTENTION_SIGNAL_MODEL_IMPLEMENTED`
- `APP_24D_RADAR_SCORE_CHANGE_ALERTS_IMPLEMENTED`
- `APP_24D_HIGHLIGHT_TRANSITION_ALERTS_IMPLEMENTED`
- `APP_24D_IMPORTANT_NEWS_ALERTS_IMPLEMENTED`
- `APP_24D_EXTERNAL_DISCOVERY_ALERTS_IMPLEMENTED`
- `APP_24D_NOTIFICATION_BELL_IMPLEMENTED`
- `APP_24D_TODAY_ATTENTION_INTEGRATION_IMPLEMENTED`
- `APP_24D_ALERT_IDEMPOTENCY_VALIDATED`
- `APP_24D_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24D_READY_FOR_HUMAN_UX_VALIDATION`

**Not claimed:** `APP_24D_WATCHLIST_ATTENTION_SIGNALS_IMPLEMENTED` — the `WATCHLIST_CHANGE` type exists in the
schema vocabulary, but v1 does not emit a distinct watchlist signal (see `H`/`I`).

---

## A. Executive Summary

Atlas now has a persistent attention layer generated **server-side on explicit analysis**:

| Signal | Trigger |
|---|---|
| `RADAR_SCORE_CHANGE` | marketScore delta ≥ 5 points between comparable snapshots (same model version) |
| `RADAR_ENTERED_HIGHLIGHT` | confidence moves to HIGH |
| `RADAR_LEFT_HIGHLIGHT` | confidence leaves HIGH |
| `IMPORTANT_NEWS` | PRIMARY news event for a Radar asset (one per canonical event + asset) |
| `EXTERNAL_DISCOVERY` | first external analysis of an eligible catalog asset |

Signals are append-only events with `seen_at`/`dismissed_at` as interaction state, a unique `dedup_key`, and a
header bell with unread count. The Today briefing prepends unread signals to “O que mudou”. No provider call, no
write to financial tables, no recommendation language.

---

## B. Baseline

| Item | Value |
|---|---|
| cataloged / eligible external | 11 / 5 |
| owned/external snapshots before this phase | 0 / 0 |
| attention signals | 0 (no explicit analysis since install) |
| transactions / reconstructions / lots | **172 / 1 / 3** |

## C. Alert Use Cases

Score change, highlight entry/exit, PRIMARY news, external discovery. Price-move alerts were deliberately not
implemented (§7).

## D. Alert Taxonomy

`RADAR_SCORE_CHANGE`, `RADAR_ENTERED_HIGHLIGHT`, `RADAR_LEFT_HIGHLIGHT`, `IMPORTANT_NEWS`,
`WATCHLIST_CHANGE` (reserved), `EXTERNAL_DISCOVERY`. Severity: `INFO`, `ATTENTION`, `HIGH_ATTENTION` (no
`CRITICAL`).

## E. Score Delta Threshold

`|Δ marketScore| ≥ 5` points; `HIGH_ATTENTION` at ≥ 10. Why 5: the score is 0–100 and the sample of snapshots is
still small; 5 points is a visible move without alerting every re-analysis. Documented, not tuned to look precise.
Threshold constants live in `attention-signal.service.ts`.

## F. Threshold Evidence

Snapshot history in the owner DB is still empty, so no empirical distribution exists. The conservative threshold is
explicit and can be tuned in APP-24D-R1 once real deltas accumulate. No fake precision.

## G. Highlight Transitions

Derived from persisted `confidence` on snapshots; only when the previous snapshot has the **same modelVersion**.
`HIGH → other` = left, `other → HIGH` = entered.

## H. News Alerts

Generated from the Radar engine’s effective news events (`PRIMARY` for the asset), max one per canonical event +
asset, dedup `news:<eventId>:<assetId>`. RELATED and MENTIONED do not create persistent alerts. News alerts are
created on explicit Radar analysis (the news is already fetched there) — no polling.

## I. Watchlist Alerts

The watchlist increases relevance in the UI (Today context) but **no separate watchlist signal is emitted** in v1.
Recorded as a gap; APP-24D-R1 can add watchlist-targeted signals without schema changes (the type is already
allowed).

## J. External Discovery Alerts

Generated on the first external analysis when no prior snapshot exists for the asset, dedup `external:<assetId>`.
The type is emitted once per asset; repeated analyses do not re-alert.

## K. Domain Model

`attention_signals(id, user_id, portfolio_id?, asset_id?, type, severity, title, summary, source_type,
source_event_id, dedup_key UNIQUE, occurred_at, created_at, seen_at, dismissed_at, model_version, metadata)`.

## L. Deduplication

Unique `dedup_key`:
`score|enter|leave:<assetId>:<analysis ISO minute>`, `news:<eventId>:<assetId>`, `external:<assetId>`.
`appendMany` uses `skipDuplicates`, so reprocessing is idempotent.

## M. Idempotency

Tested at the repository level: appending the same signal twice yields one row.

## N. Severity

Score magnitude drives ATTENTION/HIGH_ATTENTION; highlight entry = ATTENTION, exit = INFO; news = ATTENTION for
owned scope, INFO for external; discovery = ATTENTION. Severity is attention, not an investment rating.

## O. Seen State

`POST /:id/seen` sets `seen_at`; unread count excludes seen/dismissed. Clicking a signal marks it seen (no
“clear all on open”).

## P. Dismiss State

`POST /:id/dismiss` sets `dismissed_at`; the row is preserved (no hard delete, no purge in v1).

## Q. Notification Bell

New `AttentionBellButton` in the header (desktop + mobile) with unread badge, compact panel (title, summary, time,
severity), click → mark seen + Asset Hub, per-item dismiss. It sits next to the existing notification bell.

## R. Today Integration

The briefing prepends up to 3 unread signals to “O que mudou” (max 5 entries total). Opening Today generates
nothing; it only reads persisted signals.

## S. Asset Hub Navigation

Signal click navigates to `/assets/:assetId` when the signal has an asset; otherwise it only marks seen.

## T. API

`GET /api/v1/attention-signals?unread=&assetId=&type=&limit=`, `GET /count`, `POST /:id/seen`, `POST /:id/dismiss`.
JWT-protected, scoped by principal; foreign ids resolve 404 (service check).

## U. Authorization

All queries are filtered by `userId` from the authenticated principal; no userId in payloads.

## V. Persistence

One append-only table; `seen_at`/`dismissed_at` are interaction state (documented exception to append-only).

## W. Migration

**59** `20261128140000_add_attention_signals` — additive; applied to `atlas_local` and `atlas_test`.

## X. Backup

Pre-migration dump:

```
backups/atlas_backup_atlas_local_2026-11-28T23-36-18-392Z.sql
19,864.54 KB · SHA-256 a40cb2706f7433a63e8177aa98149bc3dc256abdade7de496afc4b6c5bdae50c
```

## Y. Tests

| Suite | Result |
|---|---|
| `tests/database/attention-signal-persistence.test.ts` | **4/4** — insert, dedup, seen, dismiss (history preserved), foreign user isolation, no ledger writes |
| Mobile shell (updated for consolidated Today) | 13/14 — 1 pre-existing PositionsTable failure (unchanged baseline) |
| Typecheck | **29/29** |

Gap: no automated unit test for the score/highlight rule functions (Nest-decorated module) and no API integration
test for the endpoints. Recorded; the repository behavior is covered and the build is typechecked.

## Z. Performance

Generation is O(items) in memory + one `createMany` per explicit analysis; no N+1, no provider calls.

## AA. Provider Boundary

Bell/Today only read persisted signals. No ingestion or analysis is triggered by opening them.

## AB. Financial Safety

Gate **0** · certification **0** · transactions **172** · reconstruction **1** · lots **3** · documentary **exit
2** · JHSF3/SAPR4 **0**. Attention writes touch only `attention_signals`.

## AC. Documentary Pending

Preserved.

## AD. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+00d271cb7e4a` |
| installer | 44,649,647 B · SHA-256 `58009d28ebca5ef9446f278b4696dc5cd75b5a7045920438320d519044694f59` |
| frontend dist | `1e9ad11e7ddfdd07f29b8afe9e1e235d619756de22afe6627d55d688485b8045` |
| API bundle | `ce79ea65…7872` |
| migrations | `59` |

## AE. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched.

## AF. Installed Pilot

`/ready` 200 · `59/59 up_to_date`.

## AG. Human Validation Instructions

1. Open Atlas → bell shows the current unread count (likely 0 initially).
2. Run **Atualizar análise** on the Radar: the first run creates baseline snapshots and `EXTERNAL_DISCOVERY`
   signals for eligible external assets; score/highlight signals appear on a **second** analysis with a real change.
3. Open the bell → click a signal → Asset Hub opens and the signal is marked seen (count decreases).
4. Dismiss one → it disappears from the list but remains in the DB.
5. Restart → seen/dismissed state persists.
6. Open **Hoje** → recent unread signals appear in “O que mudou” (max 3).
7. Confirm no provider call on Today/bell and no position/transaction created.

## AH. Git Diff

| File | Change |
|---|---|
| migration 59 + schema | attention signals table |
| `attention-signal.repository.ts` | append/list/count/seen/dismiss |
| `attention-signal.service.ts` | rules (threshold, transitions), news/discovery inputs, query methods |
| radar + external use cases | generation on explicit analysis |
| API module/controller | list/count/seen/dismiss |
| `AttentionBellButton` + AppLayout | bell UI |
| `DailyBriefing` | unread signals in “O que mudou” |
| tests | DB persistence + mobile-shell expectation update |

## AI. Commits

`feat(APP-24D): attention signals, generation on analysis, bell and Today integration` + this report.

## AJ. Push

**`NOT_EXECUTED`.**

---

## AK. Final Verdict

> ### `APP_24D_ATTENTION_SIGNAL_MODEL_IMPLEMENTED`
> ### `APP_24D_RADAR_SCORE_CHANGE_ALERTS_IMPLEMENTED`
> ### `APP_24D_HIGHLIGHT_TRANSITION_ALERTS_IMPLEMENTED`
> ### `APP_24D_IMPORTANT_NEWS_ALERTS_IMPLEMENTED`
> ### `APP_24D_EXTERNAL_DISCOVERY_ALERTS_IMPLEMENTED`
> ### `APP_24D_NOTIFICATION_BELL_IMPLEMENTED`
> ### `APP_24D_TODAY_ATTENTION_INTEGRATION_IMPLEMENTED`
> ### `APP_24D_ALERT_IDEMPOTENCY_VALIDATED`
> ### `APP_24D_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24D_READY_FOR_HUMAN_UX_VALIDATION`

The honest sentence:

> Atlas now says “something changed” — and stops there. No advice, no noise, no provider call; just a persistent,
> explainable reason to look.

## AL. Recommended Next Phase

`APP-24D-R1 — alert tuning & preferences`: watchlist-targeted signals, threshold tuning from real deltas, and
per-user mute/preferences. Do not add more alert types before validating volume.
