# PROJECT ATLAS — APP-24D-R1-HV02-FINAL-CERT

# POST-RESTART OWNER STATE CERTIFICATION

- **Phase:** `APP-24D-R1-HV02-FINAL-CERT`
- **Mode:** Read-only certification. **Zero source changes, zero DB edits.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T23:00–23:10-03:00`

## Status

> ### `APP_24D_R1_ALERT_PERSISTENCE_HUMAN_VALIDATED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_COMPLETE`
> ### `APP_24D_R1_COMPLETE`

The restart is proven (new API process booted at 19:57:39; new client session at 19:57:35), and every piece of the
attention state survived it: preferences, final sensitivity, mutes, seen, dismissed, full history, Today delivery
and financial invariants.

---

## A. Executive Summary

| Evidence | Post-restart |
|---|---|
| preferences row | **1** — all toggles on · sensitivity **STANDARD** (restored 19:58:06) |
| active mutes | **0** (SNEL11 unmuted, history intact) |
| signals | **231** (legitimate growth from 174 via explicit analyses after restart) |
| seen / dismissed | **3 / 2** (unchanged, preserved) |
| types | discovery 10 · news 51 · score 103 · entered 36 · left 31 |
| Today (observed) | VGIP11 +6.9 · HYPE3 +18.4 · HYPE3 entrou — matching real rows |
| sensitive threshold | validated by real 3.0 / 3.7-point signals generated while SENSITIVE was active |
| provider | only explicit radar refreshes; no automatic ingestion |
| financial | **172 / 1 / 3** |

## B. Build Identity

`0.4.0+8ecd0c68a563` · API `bf8355d6…5b35` · migrations 60. No stale install.

## C. Post-Restart Health

`/ready` 200 · database connected · `60/60 up_to_date`. API process restarted at 19:57:39; client session started
at 19:57:35 (build `0.4.0+8e`, fingerprint `8f367693`).

## D. Preference Persistence

One row for the owner, surviving the restart: `score=true, highlight=true, important_news=true,
external_discovery=true, watchlist_priority=true`.

## E. Final Sensitivity

**STANDARD** (restored at 19:58:06, after the restart). The owner’s real final preference is recorded, not a
suggested one.

## F. Final Toggle State

All five toggles enabled — the recommended final state (external discovery re-enabled).

## G. Asset Mute Persistence

`attention_asset_mutes = 0`. SNEL11 was muted earlier (human evidence) and unmuted; no active mute remains after
restart.

## H. Signal History Count

**231** rows (min 18:31, max 19:58). Growth from 174 is legitimate: four explicit radar analyses after the restart
(19:58:04/11/27/35) produced new signals. Nothing was deleted.

## I. Signal Type Distribution

| Type | Count |
|---|---|
| `EXTERNAL_DISCOVERY` | 10 |
| `IMPORTANT_NEWS` | 51 |
| `RADAR_SCORE_CHANGE` | 103 |
| `RADAR_ENTERED_HIGHLIGHT` | 36 |
| `RADAR_LEFT_HIGHLIGHT` | 31 |

## J. Seen Persistence

3 rows with `seen_at` (COGN3 18:33, SNEL11 18:51, JHSF3 18:56) — unchanged after restart.

## K. Dismiss Persistence

2 rows with `dismissed_at` (COGN3, HYPE3) — rows preserved, no resurrection.

## L. SNEL11 History / Unmute Persistence

3 signals remain (score + two news; one seen). No active mute. Unmute persisted.

## M. Raw vs Deliverable Unread

Raw unread `227` (no seen/dismissed filters); deliverable unread = **227** (all types enabled, no mutes,
seen/dismissed excluded). The badge shows `9+`, so the exact number is visually masked — expected.

## N. Today Signal Selection

Human evidence at the post-restart screen: VGIP11 +6.9, HYPE3 +18.4, HYPE3 entered. The corresponding rows exist
with `created_at 19:58:11`. The briefing selects up to **3** deliverable unread signals ordered by occurrence; the
later analysis at 19:58:35 added newer signals, so a subsequent Today render would show those instead — expected
behavior, not duplication.

## O. VGIP11 Evidence

`RADAR_SCORE_CHANGE` “VGIP11 subiu 6.9 pontos no score de mercado” (19:58:11). Delta above the STANDARD threshold.

## P. HYPE3 Score Evidence

`RADAR_SCORE_CHANGE` “HYPE3 subiu 18.4 pontos no score de mercado” (19:58:11). An earlier analysis had the opposite
move (−18.4, 18:58) — different snapshot pair, different dedup key minute.

## Q. HYPE3 Highlight Evidence

Separate `RADAR_ENTERED_HIGHLIGHT` “HYPE3 entrou em destaque no Radar” at the same analysis minute. Distinct type and
dedup key from the score change — two real facts, not duplication.

## R. Dedup Semantics

Keys are `TYPE:<assetId>:<analysisMinute>` for radar facts, `news:<canonicalEventId>:<assetId>` for news and
`external:<assetId>` for discovery. HYPE3’s two facts have different types/keys; no duplicate semantic events.

## S. Provider Boundary

After the restart, the only provider activity was the owner’s explicit `POST /opportunity-radar/refresh` calls at
19:58:04/11/27/35. No `market-ingestion/refresh` occurred automatically; opening Today/bell/settings produced only
`GET /attention-signals*`.

## T. Financial Invariants

`transactions 172`, `reconstruction 1`, `lots 3`. Untouched.

## U. Documentary Pending

Preserved.

## V. UX Debts (not fixed)

`ATTENTION_SEEN_STATE_VISUAL_AFFORDANCE_WEAK` · `LEGACY_NOTIFICATION_CENTER_AND_ATTENTION_SIGNALS_COEXIST` ·
`RADAR_UPDATE_ACTIONS_SEMANTIC_AMBIGUITY`.

## W. Source Changes

**NONE.**

## X. Git Diff

Documentation only (this report).

## Y. Commits

This report only.

## Z. Push

**`NOT_EXECUTED`.**

---

## AA. Final Verdicts

> ### `APP_24D_R1_ALERT_PERSISTENCE_HUMAN_VALIDATED`
> ### `APP_24D_R1_TODAY_ATTENTION_HUMAN_VALIDATED`
> ### `APP_24D_R1_SCORE_SENSITIVITY_PREFERENCE_HUMAN_VALIDATED`
> ### `APP_24D_R1_SENSITIVE_THRESHOLD_HUMAN_VALIDATED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_COMPLETE`
> ### `APP_24D_R1_COMPLETE`

### Why the sensitive threshold is validated

While sensitivity was **SENSITIVE** (18:57→19:58), the engine generated signals for deltas that STANDARD would
suppress:

- `BRCR11 subiu 3.0 pontos` (18:58:10)
- `SOJA3 subiu 3.7 pontos` (18:58:17)

Those rows are real and persisted — proof that the Δ ≥ 3 threshold was active at generation time. No
`SENSITIVE_THRESHOLD_HUMAN_NOT_OBSERVED` remains.

## AB. Non-Blocking Observations

- The badge renders `9+`, masking the exact count (36→227); not a defect.
- The first Today render after the last analysis naturally shifts to the newest 3 signals.

## AC. Recommended Next Phase

`APP-24C-R2 — external market coverage expansion` (improves Radar, peers, discovery, watchlist, briefing and
signals at once). Alternative: `APP-24E-R2 — briefing personalization`. No automatic advance.

---

### The closing sentence

> After closing and reopening Atlas, the owner found the same real state: the same preferences, the same silence,
> the same history, and not one financial fact moved.
