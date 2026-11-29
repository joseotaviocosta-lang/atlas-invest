# PROJECT ATLAS — APP-24D-R1-HV01-SEEN-DISMISS-DIAG

# HUMAN SEEN / DISMISS STATE DIAGNOSTIC

- **Phase:** `APP-24D-R1-HV01-SEEN-DISMISS-DIAG`
- **Mode:** Read-only diagnostic. **Zero source changes, zero DB edits.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T18:40–18:50-03:00`

## Classification

> ### `APP_24D_R1_HV01_SEEN_DISMISS_BEHAVIOR_CORRECT`
> ### `APP_24D_R1_SEEN_STATE_HUMAN_VALIDATED`
> ### `APP_24D_R1_DISMISS_STATE_HUMAN_VALIDATED`
> ### `APP_24D_R1_DISMISS_HISTORY_PRESERVED_HUMAN_VALIDATED`
> ### `APP_24D_R1_SEEN_DISMISS_HUMAN_VALIDATED`
> ### `APP_24D_R1_ATTENTION_SIGNAL_CLICK_NAVIGATION_HUMAN_VALIDATED`

Seen and dismiss persisted exactly as designed. History was preserved. The behavior after clicking (signal stays
visible) is **expected**, because a seen signal remains in the list; only dismissed signals leave the normal list.

---

## A. Executive Summary

| Fact | Observed |
|---|---|
| signals generated | **38** (49 snapshots persisted by the real analysis) |
| seen | **1** (COGN3 `seen_at = 18:33:19`) |
| dismissed | **2** (COGN3 `18:34:15`, HYPE3 `18:34:17`) |
| rows preserved | **yes** (both dismissed rows still exist) |
| unread raw | **36** |
| preferences / mutes | 0 / 0 (defaults) |
| financial | 172 / 1 / 3 (untouched) |

## B. Human Evidence

Clicking **“Notícia principal sobre COGN3”** opened the Asset Hub; the signal remained listed. Another signal was
dismissed and disappeared from the normal list. The DB confirms both actions, including that COGN3 was also
dismissed after being seen.

## C. Owner Identity

Single owner portfolio `00000000-0000-4000-8000-000000000002`; signals are user-scoped to the owner principal.

## D. Build / Migration State

`0.4.0+8ecd0c68a563` · API `bf8355d6…5b35` · migrations **60/60** · `/ready` 200 (certified build).

## E. Attention Signal Inventory

38 rows: 6 `EXTERNAL_DISCOVERY` (ASAI3, BBDC4, BPAC11, ISAE4, ABEV3, CSAN3) and 32 `IMPORTANT_NEWS`. All with
unique `dedup_key`s (`external:<assetId>`, `news:<canonicalEventId>:<assetId>`). No score/highlight signals yet
(requires a second analysis with a real change).

## F. COGN3 Signal Identification

```
id      704d2fe8-a24a-45ef-9704-e7d41eb0646c
type    IMPORTANT_NEWS
asset   COGN3
title   Notícia principal sobre COGN3
created 2026-11-29 18:31:23.848-03
seen    2026-11-29 18:33:19.754-03
dismiss 2026-11-29 18:34:15.594-03
dedup   news:evt_...:a211...   (single row)
```

## G. Seen State Evidence

`seen_at IS NOT NULL` — **true**. The click handler (`AttentionBellButton.handleOpen`) calls
`POST /:id/seen` and then navigates; the API uses `AttentionSignalService.markSeen` →
`repository.markSeen` (`updateMany where id+userId+seenAt:null`). Persisted at 18:33:19.

## H. Dismissed Signal Identification

Two dismissed rows: COGN3 (seen then dismissed) and HYPE3 (`dismissed_at 18:34:17`, never seen). The most recent
dismissed_at is HYPE3, matching the “another signal” dismissed in the human report.

## I. Dismiss State Evidence

Both rows have `dismissed_at IS NOT NULL`; the list query filters `dismissedAt: null`, so they leave the normal
panel. `POST /:id/dismiss` → `repository.dismiss` sets the timestamp only.

## J. Row Preservation

`attention_signals` still contains 38 rows including both dismissed ones. No delete occurred. Nothing was
rewritten (`seen_at` preserved on COGN3).

## K. Unread Count Semantics

Backend count = `seenAt: null` **and** `dismissedAt: null` (plus preference/mute filters). Raw = **36**
(38 − 2 dismissed; COGN3 is dismissed, so excluded despite being seen). With no preferences/mutes, deliverable
unread = **36**.

## L. Bell Delivery Query

`AttentionBellButton` fetches `GET /api/v1/attention-signals` (seen: false filter not applied) — so **seen items
remain visible**, dismissed items are excluded by the repository. Today fetches `unread=true, limit 3`, so seen
items do not enter “O que mudou”.

## M. Seen Visibility Behavior

Expected: clicked → marks seen → **stays** in the list (history), no longer counts as unread. Confirmed by code and
DB. This is not a delivery gap.

## N. UI Visual Affordance

The bell renders seen items with a **slightly muted title color** (textSecondary vs textPrimary) and no explicit
unread dot/badge. Functional but weak. Recorded as UX debt (`ATTENTION_SEEN_STATE_VISUAL_AFFORDANCE_WEAK`); not a
state bug and not fixed here.

## O. Click Navigation

Human observed the Asset Hub opening for COGN3; the DB shows `seen_at` set at the same moment. The handler marks
seen and navigates; no extra writes.

## P. Dedup / Idempotency

38 rows, 38 distinct dedup keys; the click/dismiss did not create rows. The single COGN3 row carries both seen and
dismissed state.

## Q. Provider Boundary

Seen/dismiss only update `attention_signals`. No provider calls; no `market-ingestion` or radar refresh around
18:33–18:34 (only the earlier analysis at 18:31).

## R. Snapshot Boundary

`radar_snapshots = 49` from the explicit analysis; seen/dismiss created no snapshots.

## S. Financial Invariants

`transactions = 172`, `reconstruction = 1`, `lots = 3`. Unchanged.

## T. Diagnostic Classification

**A — `APP_24D_R1_HV01_SEEN_DISMISS_BEHAVIOR_CORRECT`.**

## U. Root Cause, if any

None (no gap). The only observation is the weak visual distinction between seen and unread.

## V. Test Gap, if any

The automated API tests already cover seen/dismiss (persistence, unread count, history, scope). The remaining
human-only gap is **visual affordance**, not state; no automated test was missing for the contract.

## W. UX Debt

- `ATTENTION_SEEN_STATE_VISUAL_AFFORDANCE_WEAK` — seen items could use an unread dot / opacity / “visto” label.
- `LEGACY_NOTIFICATION_CENTER_AND_ATTENTION_SIGNALS_COEXIST` — the `9+` badge is the legacy center; the two
  surfaces remain separate. Future UX unification phase.

## X. Source Changes

**NONE.**

## Y. Git Diff

Documentation only (this report).

## Z. Push

**`NOT_EXECUTED`.**

---

## AA. Final Verdict

> ### `APP_24D_R1_SEEN_STATE_HUMAN_VALIDATED`
> ### `APP_24D_R1_DISMISS_STATE_HUMAN_VALIDATED`
> ### `APP_24D_R1_DISMISS_HISTORY_PRESERVED_HUMAN_VALIDATED`
> ### `APP_24D_R1_SEEN_DISMISS_HUMAN_VALIDATED`
> ### `APP_24D_R1_ATTENTION_SIGNAL_CLICK_NAVIGATION_HUMAN_VALIDATED`

The honest sentence:

> Visto não é removido. O clique marcou leitura e abriu o ativo; o dispensar tirou da entrega sem apagar a história
> — exatamente como o contrato prometia.

## Human validation still open

`APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING` remains for: preferences, type disable, asset mute/unmute, restart and
Today delivery. Next steps: **Configurar alertas** → disable a type → save → mute an asset → new analysis → unmute →
restart → check Today.
