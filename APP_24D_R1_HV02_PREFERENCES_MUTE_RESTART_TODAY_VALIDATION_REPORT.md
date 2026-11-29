# PROJECT ATLAS — APP-24D-R1-HV02

# PREFERENCES, MUTE, RESTART & TODAY HUMAN VALIDATION

- **Phase:** `APP-24D-R1-HV02`
- **Mode:** Human validation + read-only inspection.
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T21:50–22:00-03:00`

## Status

> ### `APP_24D_R1_HV02_HUMAN_ACTION_REQUIRED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`

The owner has not yet saved alert preferences or muted an asset in this phase. The read-only baseline shows
`attention_preferences = 0` and `attention_asset_mutes = 0`; the API log records only reads and the previously
validated seen/dismiss actions. **No preference, mute, unmute, sensitivity or post-restart verification can be
claimed without the human actions.**

Nothing was fabricated, seeded or edited.

---

## A. Executive Summary

HV01 already proved seen/dismiss/navigation. HV02's remaining contract — user control over delivery — has no owner
evidence yet:

| Evidence | State |
|---|---|
| preferences row | **absent** (lazy defaults still apply) |
| mutes | **0** |
| sensitivity | default STANDARD (no row) |
| signals / unread raw | **38 / 36** |
| seen / dismissed | **1 / 2** (HV01) |
| transactions / recon / lots | **172 / 1 / 3** |
| migrations | **60/60** |

## B. Prior Human Validation

`SEEN`, `DISMISS`, `DISMISS_HISTORY_PRESERVED`, `CLICK_NAVIGATION` remain valid (COGN3 `seen_at`, COGN3/HYPE3
`dismissed_at`, rows preserved).

## C. Owner Baseline

38 signals (6 `EXTERNAL_DISCOVERY`, 32 `IMPORTANT_NEWS`), 49 snapshots, 36 unread, 1 seen, 2 dismissed,
0 preferences, 0 mutes. Financial invariants intact.

## D. Preference Defaults

Not observed in the UI by automation. The API would return v1 defaults (all types enabled, watchlist priority on,
`STANDARD`) without creating a row — the implementation contract.

## E. Preference Save

**NOT EXECUTED.** No row exists.

## F. External Discovery Disable

**NOT EXECUTED.** Toggle remains enabled by default.

## G. Delivery Filtering

Not observable without a saved preference; currently all 36 unread are deliverable (no filters).

## H. History Preservation

No preference/mute action occurred; all 38 rows remain (nothing deleted).

## I. Asset Selected for Mute

None selected.

## J. Mute Persistence

**NOT EXECUTED.** `attention_asset_mutes = 0`.

## K. Mute Delivery Filtering

**NOT EXECUTED.**

## L. Asset Unmute

**NOT EXECUTED.**

## M. Sensitivity Preference

**NOT EXECUTED.** No row; default `STANDARD`.

## N. Sensitivity Runtime Observation

`SENSITIVE_THRESHOLD_HUMAN_NOT_OBSERVED` (no real 3–4 point delta analysis).

## O. Final Preference State

No persisted preferences; defaults in effect.

## P. Today Integration

Not re-validated in this phase. With 36 unread and no filters, Today should show up to 3 signals in “O que mudou”;
human confirmation pending.

## Q. Restart

The app has been restarted since the signals were created (state persisted), but the **preference/mute** restart
contract cannot be tested without first saving them.

## R. Post-Restart Persistence

Signals/seen/dismissed persisted across restarts (38/1/2). Preferences/mutes: not applicable (none).

## S. Provider Boundary

The API log around the attention surfaces shows only `GET /attention-signals*` (304/200) — **no**
`market-ingestion/refresh` or `opportunity-radar/refresh` caused by the bell/settings. Sending PUT/mute is also
write-free for providers by design.

## T. Financial Invariants

`transactions 172`, `reconstruction 1`, `lots 3`. No financial writes.

## U. Documentary Pending

Preserved.

## V. UX Debts (unchanged, not fixed)

- `ATTENTION_SEEN_STATE_VISUAL_AFFORDANCE_WEAK`
- `LEGACY_NOTIFICATION_CENTER_AND_ATTENTION_SIGNALS_COEXIST`
- radar ambiguity “Atualizar análise” vs “Atualizar universo”

## W. Screenshots

None captured by automation (human-only).

## X. Owner DB Evidence

```json
{ "signals": 38, "unread_raw": 36, "seen": 1, "dismissed": 2,
  "prefs": 0, "mutes": 0, "ext_disc": 6, "snapshots": 49,
  "transactions": 172, "reconstructions": 1, "lots": 3 }
```

## Y. Bugs Found

None observed (nothing exercised).

## Z. Source Changes

**NONE.**

## AA. Git Diff

Documentation only (this report).

## AB. Commits

This report only.

## AC. Push

**`NOT_EXECUTED`.**

---

## AD. Final Verdicts

> ### `APP_24D_R1_HV02_HUMAN_ACTION_REQUIRED`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`

## AE. Remaining Non-Blocking Human-Unobserved Signal Types

`RADAR_SCORE_CHANGE`, `HIGHLIGHT_TRANSITION`, `SENSITIVE_THRESHOLD` — all require real market changes between
explicit analyses. Absence is not a failure.

## AF. Required human flow (then re-run this prompt)

1. Open **Sinais de atenção → Configurar alertas**; confirm the six defaults visually.
2. Disable **Novos ativos externos** and save.
   - Expect: `attention_preferences = 1` with only that flag false; the 6 historical `EXTERNAL_DISCOVERY` rows
     remain in the DB but leave unread/bell/Today; unread deliverable drops from 36 to 30.
3. Open a signaled asset (e.g., BBDC4) → **Silenciar alertas**.
   - Expect: `attention_asset_mutes = 1`; that asset's signals leave delivery; rows remain.
4. **Reativar** alerts for the same asset.
   - Expect: mute removed; seen/dismissed untouched; no new/duplicated signal.
5. Set sensitivity to **Sensível**; save; confirm DB `SENSITIVE`; restore **Padrão** at the end (unless you prefer
   to keep it).
6. Re-enable **Novos ativos externos** at the end.
7. Open **Hoje** → up to 3 unread deliverable signals, no dismissed/muted/disabled types, no duplicates.
8. Restart the app → preferences/mutes/seen/dismissed persist; badge and Today correct.
9. Confirm financial invariants remain 172 / 1 / 3.

After that, the HV02 verdicts (`§71`) and `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_COMPLETE` can be emitted from real
owner evidence.

## AG. Recommended Next Phase (after completion)

`APP-24C-R2 — external market coverage expansion` (benefits Radar, peers, discovery, watchlist, briefing and
signals simultaneously). Alternative: `APP-24E-R2 — briefing personalization`. No automatic advance.
