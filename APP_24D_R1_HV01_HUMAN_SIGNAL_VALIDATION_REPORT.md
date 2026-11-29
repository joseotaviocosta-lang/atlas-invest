# PROJECT ATLAS — APP-24D-R1-HV01

# HUMAN SIGNAL VALIDATION

- **Phase:** `APP-24D-R1-HV01`
- **Mode:** Human validation (read-only). **Zero source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563` (certified hardening build)
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T12:30–12:35-03:00`

## Status

> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`
> ### `APP_24D_R1_HV01_HUMAN_ACTION_REQUIRED`

The owner has not executed an explicit Radar analysis since the certified build was installed, so **no real
attention signal exists**. Nothing was seeded, edited or fabricated; no validation verdict is claimed.

---

## A. Executive Summary

Pre-gate is green, but the human evidence does not exist yet:

| Measure | Value |
|---|---|
| build | `0.4.0+8ecd0c68a563` |
| `/ready` | 200 · 60/60 |
| `attention_signals` | **0** (unread 0 · seen 0 · dismissed 0) |
| `attention_preferences` | **0** |
| `attention_asset_mutes` | **0** |
| radar snapshots (owned / external) | **0 / 0** |
| transactions / reconstructions / lots | **172 / 1 / 3** |

Without snapshots and analyses, the alert surfaces have nothing real to show. The owner must perform the flow
below before any certification can be emitted.

## B. Build Identity

| Artifact | Value |
|---|---|
| buildId | `0.4.0+8ecd0c68a563` |
| installer | `0e7b341351d04b6e505f662face6224fb654900afe843a9cdf6a0bfb081e70d0` |
| frontend dist | `9273feda46b3fdda55af9d7c922e4ae7a160705213e738e1b3dba2e2899af60a` |
| API bundle | `bf8355d6…5b35` |
| migrations | 60 |

## C. Owner Baseline

`attention_signals = 0`, preferences `0`, mutes `0`, snapshots `0`, transactions **172**, reconstruction **1**,
lots **3**. ITSA4 untouched; JHSF3/SAPR4 without reconstruction; documentary pending preserved.

## D. Initial Bell State

Expected with 0 signals: **no badge**. This was not observed by automation (the app UI is human-only); the DB
confirms there is nothing to count.

## E. First Explicit Radar Analysis

**NOT EXECUTED.** The owner must open **Radar → Atualizar análise**.

## F. Signals Created

None. No signal was created by automation, by seed or by editing the database.

## G. External Discovery

Not generated (no analysis). The first analysis with eligible external assets is expected to create one
`EXTERNAL_DISCOVERY` per asset.

## H. Idempotency Recheck

Not applicable yet (no signals). Covered by the certified API/DB tests, but **not** by owner evidence.

## I. Score Change Observation

`RADAR_SCORE_CHANGE_HUMAN_NOT_OBSERVED` — requires a real marketScore delta ≥ 5 between two comparable analyses.

## J. Highlight Transition Observation

`HIGHLIGHT_TRANSITION_HUMAN_NOT_OBSERVED` — requires a real HIGH↔non-HIGH change.

## K. Bell UX

Not exercised by a human yet.

## L. Seen

Not exercised. (Seen requires clicking a real signal.)

## M. Dismiss

Not exercised.

## N. Preferences

No row exists; defaults are lazy. Not exercised.

## O. Type Disable

Not exercised.

## P. Asset Mute

No mute exists. Not exercised.

## Q. Asset Unmute

Not exercised.

## R. Sensitivity

Not exercised. (`SENSITIVE_THRESHOLD_HUMAN_NOT_OBSERVED`.)

## S. Today Integration

Hoje opens without signals; nothing to display. No provider call is triggered by opening it (by design).

## T. Restart Persistence

No state to persist yet (0 signals, 0 preferences).

## U. Provider Boundary

No provider call was triggered by automation. Opening Today/Bell/Settings is read-only by design (certified).

## V. Owner DB Evidence

```
signals 0 · unread 0 · seen 0 · dismissed 0
preferences 0 · mutes 0 · snapshots 0 · external_snapshots 0
transactions 172 · reconstructions 1 · lots 3 · migrations 60
```

## W. Financial Invariants

Unchanged: **172 / 1 / 3**. No financial mutation occurred (no writes at all).

## X. Documentary Pending

`APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY` preserved.

## Y. Screenshots

None captured by automation (human-only surfaces). The owner should capture: initial bell, Radar analysis, bell
with signal, seen state, preferences screen, Asset Hub mute state, Today with signal, post-restart.

## Z. Bugs Found

None observed (nothing exercised). No product defect is claimed.

## AA. Source Changes

**NONE.** Only this report was added.

## AB. Git Diff

Documentation only (`APP_24D_R1_HV01_HUMAN_SIGNAL_VALIDATION_REPORT.md`).

## AC. Commits

This report only.

## AD. Push

**`NOT_EXECUTED`.**

---

## AE. Final Verdict

> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`
> ### `APP_24D_R1_HV01_HUMAN_ACTION_REQUIRED`

### Human flow required (one pass)

1. Open Atlas; confirm the bell shows **no badge**.
2. Open **Radar → Atualizar análise** (first analysis). Expected: baselines + `EXTERNAL_DISCOVERY` for eligible
   external assets (one per asset).
3. Run **Atualizar análise** again. Expected: no duplicate discovery; score/highlight signals only if a real
   change happened.
4. Open the bell; click a signal (opens Asset Hub; count decreases).
5. Dismiss another signal (disappears; history preserved).
6. **Configurar alertas** → turn off **Novos ativos externos** → save.
7. Run another analysis. Expected: no new external-discovery delivery.
8. Asset Hub of a signaled asset → **Silenciar alertas**; run an analysis; muted asset does not increase unread.
   Then **unmute**.
9. Set sensitivity to **Sensível** only if a real 3–4 point delta occurs; restore **Padrão**.
10. Open **Hoje** → up to 3 unread signals in “O que mudou”; no duplicates; muted/disabled absent.
11. Restart the app; confirm seen/dismissed/preferences/mutes persist and the unread count is correct.
12. Confirm transactions/reconstruction/lots remain **172 / 1 / 3**.

After the pass, run the same owner-DB inspection used here; the next phase can then emit the `§64`–`§72` verdicts.

## AF. Remaining Human-Unobserved Signal Types

`RADAR_SCORE_CHANGE`, `RADAR_ENTERED_HIGHLIGHT`, `RADAR_LEFT_HIGHLIGHT` — all depend on real market changes
between explicit analyses. `IMPORTANT_NEWS` and `EXTERNAL_DISCOVERY` are expected on the first analyses if the
engine produces news/discoveries.

## AG. Recommended Next Phase

After human validation: **APP-24C-R2 — external market coverage expansion** (improves Radar, peers, external
discovery, briefing, watchlist and signals at once). Alternative: **APP-24E-R2 — briefing personalization**. Do not
start automatically.
