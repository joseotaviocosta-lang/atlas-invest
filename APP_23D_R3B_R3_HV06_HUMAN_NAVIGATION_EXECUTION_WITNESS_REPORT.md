# PROJECT ATLAS — APP-23D-R3B-R3-HV06

# HUMAN NAVIGATION EXECUTION WITNESS — NO CODE CHANGES · ZERO-WRITE

- **Phase:** `APP-23D-R3B-R3-HV06`
- **Mode:** Witness / certification. **Zero writes. Zero source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+94f0dcc6d399` (commit `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`)
- **Frontend fingerprint:** `9d290a64…` (full: `9d290a644be95698d739eada41d7d6b07800cb843983b2dd1d686ba7f3941974`)
- **Window:** `main`
- **Migration:** `53/53`
- **Executed at:** `2026-11-26T19:14–19:20-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3_HV06_PERFORMANCE_NOT_OPENED`

The human path did not happen. The instrumented frontend proves the app was opened, identified its build and
session, resolved the initial route, moved to `/today`, **and stopped there**. Rentabilidade was never mounted.

Per `§14`, `§42` and `§44`, the witness stops at the first missing stage. No workbench, filter, detail, or preview
diagnosis is reported, because those stages were never reachable.

No automation navigated, no preview was requested, no financial write occurred.

---

## A. Executive Summary

| Question (`§3`) | Answer |
|---|---|
| Did the user open the app on this build? | **yes** — session `cs-33bcf3e9-…`, build `0.4.0+94…`, window `main` |
| Is the trace bridge alive in that WebView? | **yes** — PING then PONG, 20 ms apart |
| Where is the app? | **`/today`** — the only route change recorded is `from=/ to=/today` |
| Did Rentabilidade mount? | **no** |
| Server corroboration | 0 `evidence-gaps`, 0 `transfer-evidence`, 0 `/preview`, 0 `/confirm` (non-mapping) |
| Owner database | 0 reconstructions, 172 transactions, 14 evidence rows — untouched |

The trace file has not grown since `18:04:49` local; the app kept polling the dashboard until `19:14:05` local.
The user remained on **Hoje** for over an hour.

This is exactly the state `§44` anticipates: *"Se o usuário ainda estiver em `/today`: o resultado CORRETO é
`APP_23D_R3B_R3_HV06_PERFORMANCE_NOT_OPENED`."*

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
```

| Entity | Value |
|---|---:|
| `transfer_cost_reconstructions` | **0** |
| reconstruction lots | **0** |
| `transactions` | **172** |
| `cost_basis_evidence` | **14** |
| `assets` | **52** |
| `fx_events` | **0** |
| migrations | **53** |

`§8` satisfied (exit 2 = exactly 0 reconstructions), so the witness was allowed to run.

## C. Installed Build

| Item | Value |
|---|---|
| runtime manifest `buildId` | `0.4.0+94f0dcc6d399` |
| commit | `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6` |
| `gitDirty` | `false` |
| `schemaExpectedMigrations` | `53` |
| `/health` | 200 |
| `/ready` | 200, `migrations { applied: 53, expected: 53, up_to_date }` |
| process | `atlas-app.exe` PID 29432, started `18:04:36` local |

The observed session belongs to this build; no later build was installed (`§9`).

## D. Frontend Identity

| Field | Value |
|---|---|
| frontend build (trace) | `build=0.4.0+94…` |
| fingerprint (trace) | `fnv=9d290a64…` |
| installed `frontend-identity.json` | `buildId 0.4.0+94f0dcc6d399`, `frontendSourceFingerprint 9d290a644be95698d739eada41d7d6b07800cb843983b2dd1d686ba7f3941974` |
| frontend vs runtime build | **MATCH** |

`§9` satisfied: identity valid, installed identity valid, match confirmed.

## E. Client Session

`cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965` — every navigation line in the trace carries this same session
(`§13`).

## F. Window

`win=main` on every line; `tauri.conf.json` label is `main`; single `atlas-app.exe` instance.

## G. Trace Bridge

```
21:04:39.243Z  CLIENT_TRACE_BRIDGE_PING  session=cs-33bcf3e9-…
21:04:39.263Z  CLIENT_TRACE_BRIDGE_PONG  session=cs-33bcf3e9-…
```

Bridge active in this exact WebView (`§9`).

## H. Initial Route

`CLIENT_INITIAL_ROUTE_RESOLVED route=/` at `21:04:39.230Z`, then
`CLIENT_ROUTE_CHANGED from=/ to=/today` at `21:04:45.589Z`.

From then on: no further route event. The app stayed on **Hoje**.

## I. Performance Stage

**ABSENT.** No `PERFORMANCE_ROUTE_MOUNTED`.

This is the first missing stage and the causal fact sufficient for this phase (`§14`, `§42`).

→ `APP_23D_R3B_R3_HV06_PERFORMANCE_NOT_OPENED`

## J. Workbench Stage

**Not evaluated** — `§14` requires stopping at the first missing stage. (Empirically absent as well: zero
`evidence-gaps` requests.)

## K. Transfer Filter Stage

Not evaluated, for the same reason.

## L. ITSA4 Detail Route

Not evaluated. Zero `transfer-evidence` requests.

## M. ITSA4 Detail Loaded

Not evaluated; no target to validate (`§18`), so no ticker can be attributed.

## N. Render Branch

Not evaluated — the route never mounted, so there is no branch to report (`§20`).

## O. Preview View Mount

Not evaluated.

## P. PREVIEW_UI_RENDERED

Not evaluated.

## Q. Raw Trace Sequence

Complete file content, unedited, same session:

```
CLIENT_TRACE_SESSION_STARTED   buildId=0.4.0+94f0dcc6d399 appVersion=0.4.0 source=tauri-shell
CLIENT_TRACE_BRIDGE_PING       session=cs-33bcf3e9-… build=0.4.0+94…
CLIENT_INITIAL_ROUTE_RESOLVED  session=cs-33bcf3e9-… route=/ routeHash=
CLIENT_WINDOW_SESSION_STARTED  session=cs-33bcf3e9-… win=main route=/
CLIENT_TRACE_APP_READY         session=cs-33bcf3e9-… stage=DESKTOP_LOCAL_OWNER
CLIENT_TRACE_BRIDGE_PONG       session=cs-33bcf3e9-…
CLIENT_ROUTE_CHANGED           session=cs-33bcf3e9-… from=/ to=/today
```

(Earlier lines belong to the previous build `0.4.0+d8510b9eb475` and were not used — `§13`.)

## R. Classifier Output

```
npx tsx scripts/verify-hv04-navigation-trace.ts
→ exit 2
→ APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED
```

| Field | Value |
|---|---|
| exit code | `2` |
| selected session | `cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965` |
| clientSessionId | same |
| buildId | `0.4.0+94…` (short) |
| fingerprint | `9d290a64…` |
| window | `main` |
| initial route | `/` |
| last observed stage | **Rota inicial** |
| first missing stage | **Rentabilidade montada** |

The classifier labels this stage with the HV05 verdict name (`§4` forbids changing the classifier in this phase);
semantically it is identical to this phase's `HV06_PERFORMANCE_NOT_OPENED` — same exit code, same stage
(`§42`).

## S. First Missing Stage

> **`PERFORMANCE_ROUTE_MOUNTED`** — Rentabilidade never mounted. Everything downstream is unreachable.

## T. Server Corroboration

| Request (non-mapping) | Count |
|---|---:|
| `GET …/performance/evidence-gaps` | **0** |
| `GET …/performance/transfer-evidence` | **0** |
| dashboard pollers (`valuation`, `integration-reviews`, `fiscal/*`, `macro`) | active until `22:14:05Z` |

Used only as cross-check (`§10`, `§24`); boot `[_RouterExplorer] Mapped …` lines excluded (`§25`).

## U. Preview POST Count

**0** real `POST …/preview`. Expected for a phase that ends before the click (`§26`).

## V. Confirm POST Count

**0** real `POST …/confirm`. `§27` satisfied.

## W. Owner Post-Check

`r3b-r3a-postwrite-gate.ts` → **exit 2**; 0 reconstructions, 0 lots, 172 transactions, 14 evidence rows, 52 assets,
0 FX, 53 migrations.

## X. JHSF3 / SAPR4

Both **0** reconstructions; original `TRANSFER_IN` rows intact (600 / 3300); cost `INCOMPLETE`; gaps
`EVIDENCE_PENDING`. Frozen.

## Y. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all --require-clean` → **exit 0**
(workspace, packaged, installer, installed — including `installed.frontendIdentity`).

## Z. Runtime Health

`GET /health` 200 · `GET /ready` 200 · migrations **53/53 up_to_date**.

## AA. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AB. Source Changes

**0** — no product source touched, no instrumentation added, no classifier modified, no UI fix (`§4`).

## AC. Git Status

- `HEAD` = `9c100fe8623639e696fb73170956e772ff957aa6`
- 0 modified tracked files
- Only artifact: this report.

## AD. Push

**`NOT_EXECUTED`.**

---

## AE. Final Verdict

> ## `APP_23D_R3B_R3_HV06_PERFORMANCE_NOT_OPENED`

### Not claimed

- `APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED`
- `APP_23D_R3B_R3_HV06_HUMAN_NAVIGATION_EXECUTION_VALIDATED`
- `APP_23D_R3B_R3_HV06_READY_FOR_HUMAN_PREVIEW_CLICK`
- `APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED`
- `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED`

### Confirmed (read-only)

- `APP_23D_R3B_R3_HV06_ZERO_OWNER_WRITE_VALIDATED`
- Build identity, installed identity and `MATCH` valid; bridge active; session and window singular.
- Provenance `--scope=all --require-clean` exit 0; `/ready` 53/53; stable installer untouched; JHSF3/SAPR4 frozen.

### Failure verdicts — none triggered

`…WORKBENCH_NOT_OPENED`, `…TRANSFER_FILTER_NOT_SELECTED`, `…TRANSFER_DETAIL_NOT_OPENED`,
`…TRANSFER_DETAIL_NOT_LOADED`, `…PREVIEW_VIEW_NOT_MOUNTED`, `…PREVIEW_UI_NOT_RENDERED`,
`…FRONTEND_BUILD_MISMATCH` — all beyond the first missing stage and therefore not diagnosed (`§42`).

### The honest sentence

> Nothing is left to build, instrument or infer. The frontend can already testify — and today it testified that
> the app spent more than an hour on **Hoje**.
>
> The witness is complete. The walk is not.

---

## AF. Next Human Action

No new phase, no new instrumentation. In the installed app (`0.4.0+94f0dcc6d399`, running):

1. **Carteira**
2. tab **Rentabilidade** → `PERFORMANCE_ROUTE_MOUNTED`
3. **Ver pendências históricas** → `EVIDENCE_WORKBENCH_ROUTE_MOUNTED`
4. filtro **Transferências** → `EVIDENCE_WORKBENCH_FILTER_SELECTED category=TRANSFERS`
5. **ITSA4 → Ver detalhes da transferência** → `TRANSFER_EVIDENCE_ROUTE_MOUNTED` →
   `TRANSFER_EVIDENCE_RENDER_BRANCH READY` → `TRANSFER_EVIDENCE_DETAIL_LOADED` →
   `TRANSFER_COST_PREVIEW_VIEW_MOUNTED` → `PREVIEW_UI_RENDERED`
6. **parar** antes de `Pré-visualizar reconstrução`

Then run:

```
npx tsx scripts/verify-hv04-navigation-trace.ts   → expect exit 0
npx tsx scripts/r3b-r3a-postwrite-gate.ts         → expect exit 2
```

Only after that: one manual click on **Pré-visualizar reconstrução**, then `npx tsx scripts/verify-hv02-trace.ts`.

The in-app **Diagnóstico da prévia** panel shows the same stages live (`Ambiente` / `Navegação` / `Preview`), so no
terminal is strictly required to see progress.
