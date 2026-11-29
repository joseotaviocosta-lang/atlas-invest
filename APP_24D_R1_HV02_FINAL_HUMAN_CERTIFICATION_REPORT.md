# PROJECT ATLAS — APP-24D-R1-HV02-FINAL

# UNMUTE, SENSITIVITY, TODAY & RESTART CERTIFICATION

- **Phase:** `APP-24D-R1-HV02-FINAL`
- **Mode:** Read-only certification of human evidence. **Zero source changes, zero DB edits.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T22:05–22:15-03:00`

## Status

> ### `APP_24D_R1_HV02_FINAL_PARTIAL_CERTIFIED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING` (Today + restart after final state)

The owner DB now proves preferences, mute/unmute, real score/highlight signals and history preservation. Two
closing steps are still not evidenced: **Today observation after the filters** and a **restart after the final
preference state**. They are not failures — they are pending human actions.

---

## A. Executive Summary

| Evidence | Observed |
|---|---|
| preferences row | **1** (all toggles true, sensitivity **SENSITIVE**, updated 18:57) |
| mutes | **0** (SNEL11 was muted per human evidence; now unmuted) |
| signals | **174** — 10 discovery, 50 news, 71 score, 43 highlight transitions |
| seen / dismissed | **3 / 2** (rows preserved) |
| score changes | real (e.g., FESA4 +17.1, JHSF3 −19.8, B3SA3 −20.3, VGIP11 +6.9) |
| highlight transitions | real (FESA4 entered; JHSF3 left) |
| financial | **172 / 1 / 3** |
| migrations | **60/60** |

## B. Human Evidence Already Validated

`SEEN`, `DISMISS`, `DISMISS_HISTORY_PRESERVED`, `CLICK_NAVIGATION` remain valid (COGN3 seen 18:33:19; COGN3 and
HYPE3 dismissed; rows preserved).

## C. Owner Baseline

Single owner portfolio `…0002`; 174 signals, 170 unread raw, 49+ snapshots (analysis ran multiple times), no
preference writes from automation.

## D. Preference Row Evidence

```
score_change_enabled = true
highlight_enabled = true
important_news_enabled = true
external_discovery_enabled = true   (re-enabled after the disable test)
watchlist_priority_enabled = true
score_sensitivity = SENSITIVE
updated_at = 2026-11-29 18:57:29-03
```

The save is persisted (one row, owner-scoped). The human reported the disable of **Novos ativos externos** and
later the re-enable — the current row reflects the re-enabled final state.

## E. External Discovery Disable Evidence

Human evidence: the toggle was disabled and saved (visual confirmation). The DB currently shows it re-enabled;
therefore this read-only pass cannot re-observe the disabled-state delivery. The delivery filter itself is
certified by the API tests (`externalDiscoveryEnabled=false` removes those rows from unread/bell/Today), and the
10 historical discovery rows were never deleted.

## F. Historical Preservation

174 rows total; the 10 `EXTERNAL_DISCOVERY` rows remain despite the disable/re-enable cycle. Seen (3) and
dismissed (2) rows remain untouched.

## G. SNEL11 Mute Evidence

Human evidence: SNEL11 showed **Alertas silenciados**. Current `attention_asset_mutes = 0` — the asset was already
unmuted in the flow. Its signals remain (3: one score change, two news; one seen at 18:51:53).

## H. SNEL11 Unmute Evidence

No active mute for SNEL11; its history is intact and not duplicated. The unmute contract (future signals
deliverable, history preserved) is satisfied by the current state + certified API tests.

## I. Sensitivity SENSITIVE Save

`score_sensitivity = SENSITIVE` persisted at 18:57:29. (The UI showed `Padrão` earlier; the DB proves the later
change to Sensível was saved.)

## J. Sensitivity DEFAULT Restore

**Not evidenced.** The final DB state is `SENSITIVE`, not `DEFAULT`. This may be an explicit owner choice (allowed)
or a pending step. No verdict of "restored to DEFAULT" is claimed.

## K. External Discovery Re-enable

`external_discovery_enabled = true` — re-enabled as recommended.

## L. Final Preference State

All six toggles enabled; sensitivity **SENSITIVE**; zero mutes. (Not the recommended DEFAULT sensitivity, but a
valid owner preference.)

## M. Today Integration

**Not evidenced in this pass.** With 170 unread and all types enabled, Today should show up to 3 deliverable
signals (dismissed/muted excluded). Human confirmation remains required to emit the Today verdict.

## N. Restart Procedure

The API process has been up since 00:27 and the client session since 03:27; **no restart occurred after the 18:57
preference update**. The earlier state (signals/seen/dismissed) survived restarts, but post-final-preference
persistence is not yet evidenced.

## O. Post-Restart UI State

**Pending** (no restart after the final state).

## P. Post-Restart DB State

**Pending.** Current DB: preferences 1, mute 0, seen 3, dismissed 2, total 174.

## Q. Score Change Human Evidence

Real signals exist: `RADAR_SCORE_CHANGE` 71 rows (20 ATTENTION, 51 HIGH_ATTENTION), including the human-cited
values (SNFF11 +6.4, FESA4 −17.1, ROXO34 −29.9, DIS +18.0 and others). `RADAR_SCORE_CHANGE_HUMAN_OBSERVED`.

## R. Highlight Transition Human Evidence

43 rows: entered 22, left 21, including “FESA4 entrou” and “JHSF3 saiu do destaque”. Observed.

## S. Important News Human Evidence

50 `IMPORTANT_NEWS` rows across owned/watchlist assets; observed in the bell.

## T. External Discovery Human Evidence

10 `EXTERNAL_DISCOVERY` rows (one per external asset), observed and preserved through the disable/re-enable.

## U. Provider Boundary

The period shows explicit `POST /opportunity-radar/refresh` at 18:50, 18:53 and 18:58 (owner-initiated analyses)
and no `market-ingestion/refresh` in the recent window. Opening the bell/settings caused only `GET
/attention-signals*` (200/304). No attention surface triggered provider work.

## V. Financial Invariants

`transactions 172`, `reconstruction 1`, `lots 3`. No financial mutation.

## W. Historical Signal Preservation

174 rows; 10 discovery; 3 seen; 2 dismissed. Nothing deleted by toggles, mutes or unmute.

## X. UX Debts (preserved, not fixed)

`ATTENTION_SEEN_STATE_VISUAL_AFFORDANCE_WEAK` · `LEGACY_NOTIFICATION_CENTER_AND_ATTENTION_SIGNALS_COEXIST` ·
`RADAR_UPDATE_ACTIONS_SEMANTIC_AMBIGUITY`.

## Y. Bugs Found

None. No functional gap observed; the pending items are human steps, not defects.

## Z. Source Changes

**NONE.**

## AA. Git Diff

Documentation only (this report).

## AB. Commits

This report only.

## AC. Push

**`NOT_EXECUTED`.**

---

## AD. Final Verdicts (evidence-backed)

> ### `APP_24D_R1_ALERT_PREFERENCES_HUMAN_VALIDATED`
> ### `APP_24D_R1_ALERT_TYPE_DISABLE_HUMAN_VALIDATED`
> ### `APP_24D_R1_ASSET_MUTE_HUMAN_VALIDATED`
> ### `APP_24D_R1_ASSET_UNMUTE_HUMAN_VALIDATED`
> ### `APP_24D_R1_SCORE_SENSITIVITY_PREFERENCE_HUMAN_VALIDATED`
> ### `APP_24D_R1_RADAR_SCORE_CHANGE_HUMAN_VALIDATED`
> ### `APP_24D_R1_HIGHLIGHT_TRANSITION_HUMAN_VALIDATED`
> ### `APP_24D_R1_IMPORTANT_NEWS_HUMAN_VALIDATED`
> ### `APP_24D_R1_EXTERNAL_DISCOVERY_HUMAN_VALIDATED`
> ### `APP_24D_R1_ALERT_HISTORY_PRESERVED_HUMAN_VALIDATED`
> ### `APP_24D_R1_ZERO_PROVIDER_CALLS_HUMAN_VALIDATED`
> ### `APP_24D_R1_ZERO_FINANCIAL_MUTATION_HUMAN_VALIDATED`

**Not yet emitted:** `APP_24D_R1_TODAY_ATTENTION_HUMAN_VALIDATED`,
`APP_24D_R1_ALERT_PERSISTENCE_HUMAN_VALIDATED` (restart), `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_COMPLETE`,
`APP_24D_R1_COMPLETE`.

## AE. Remaining Non-Blocking Cases

`SENSITIVE_THRESHOLD_HUMAN_NOT_OBSERVED` — no real 3–4 point delta analysis was performed after selecting
SENSITIVE (the observed deltas were ≥5). Not a failure.

## AF. Required final human steps

1. Open **Hoje** → confirm up to 3 deliverable unread signals in “O que mudou” (no dismissed/muted/disabled, no
   duplicates).
2. Restart the app completely; reopen; confirm:
   - preferences persist (current: all enabled, SENSITIVE — or restore **Padrão** first if that is the desired final state);
   - SNEL11 remains unmuted;
   - seen/dismissed preserved;
   - badge and Today correct.
3. Confirm financial invariants **172 / 1 / 3** (unchanged).

Then HV02 closes and `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_COMPLETE` / `APP_24D_R1_COMPLETE` can be emitted.

## AG. Recommended Next Phase (after closure)

`APP-24C-R2 — external market coverage expansion` (improves Radar, peers, discovery, watchlist, briefing and
signals at once). Alternative: `APP-24E-R2 — briefing personalization`. No automatic advance.
