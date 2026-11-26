# PROJECT ATLAS — APP-23D-R3B-R3-HV04-R1

# FRONTEND SESSION, ROUTE & MOUNT OBSERVABILITY — ZERO-WRITE

- **Phase:** `APP-23D-R3B-R3-HV04-R1`
- **Mode:** Observability only. **Zero financial writes. Zero financial logic changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+94f0dcc6d399` (commit `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Executed at:** `2026-11-26T17:30–18:10-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3_HV04_R1_FRONTEND_OBSERVABILITY_IMPLEMENTED`
- `APP_23D_R3B_R3_HV04_R1_FRONTEND_BUILD_IDENTITY_VALIDATED`
- `APP_23D_R3B_R3_HV04_R1_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R3_HV04_R1_READY_FOR_HUMAN_NAVIGATION_TRACE`

Not claimed: `…FRONTEND_NAVIGATION_TRACE_VALIDATED` — the human has not yet walked to the transfer detail on this
build (the live trace shows the app sitting on `/today`).

---

## A. Executive Summary

The frontend is no longer a black box inferred from `/ready`. It now carries and reports its own identity, session,
window, route and mount state — and the installed pilot already proves it works.

**Live evidence from the freshly installed build** (`client-trace.log`, unedited):

```
ts=1795727078 event=CLIENT_TRACE_SESSION_STARTED buildId=0.4.0+94f0dcc6d399 appVersion=0.4.0 source=tauri-shell
… event=CLIENT_INITIAL_ROUTE_RESOLVED session=cs-33bcf3e9-… build=0.4.0+94… fnv=9d290a64… win=main route=/
… event=CLIENT_WINDOW_SESSION_STARTED session=cs-33bcf3e9-… build=0.4.0+94… fnv=9d290a64… win=main route=/
… event=CLIENT_TRACE_APP_READY session=cs-33bcf3e9-… stage=DESKTOP_LOCAL_OWNER
… event=CLIENT_TRACE_BRIDGE_PING session=cs-33bcf3e9-…
… event=CLIENT_TRACE_BRIDGE_PONG session=cs-33bcf3e9-…
… event=CLIENT_ROUTE_CHANGED session=cs-33bcf3e9-… from=/ to=/today route=/today
```

That closes the three ambiguities that made HV01–HV04 circular:

| Was unprovable | Now proven by |
|---|---|
| which frontend bundle is loaded | `build=0.4.0+94…` + `fnv=9d290a64…`, matching the installed `frontend-identity.json` |
| whether the trace bridge works in that WebView | `CLIENT_TRACE_BRIDGE_PING` → `CLIENT_TRACE_BRIDGE_PONG` (a real write + flush) |
| whether the user navigated at all | `CLIENT_ROUTE_CHANGED from=/ to=/today` — the app is on *Hoje*, not on Rentabilidade |

The classifier already returns the precise stage:

```
APP_23D_R3B_R3_HV04_R1_WORKBENCH_NOT_OPENED   (exit 2)
last observed: Rota inicial · first missing: Rentabilidade montada
```

**No financial action occurred.** The API bundle hash is byte-identical to the previous build (`4ed2850a…`),
independent proof that no backend/financial code moved.

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
```

`reconstructions 0 · lots 0 · transactions 172 · evidence 14 · assets 52 · fx_events 0 · migrations 53`.
Re-verified after build/install (`AP`).

## C. Why Declarative Preconditions Were Removed

HV04 required the human to *state* that the ITSA4 screen was open, which cannot be verified and produced a deadlock.
HV04-R1 replaces the declaration with measurement: the frontend now reports its own route and component mounts, so
"the screen was open" becomes an event in a file.

`§4` satisfied: no declarative precondition is used in this phase.

## D. Client Session Model

- `CLIENT_SESSION_ID` (`cs-<uuid>`) generated once per window/process, never persisted, never reused.
- Emitted on **every** trace line as `session=` (bounded, non-sensitive).
- `CLIENT_WINDOW_SESSION_STARTED` records session, build, window label and route at boot.

Observed: `cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965`.

## E. Window Identity

| Item | Value | Source |
|---|---|---|
| Tauri window label | **`main`** | `tauri.conf.json` → `app.windows[0].label` (not invented) |
| Title | `Atlas` | same config, confirmed by `Get-Process` |
| PID | 6996 → new instance after install | process inventory |
| Multi-instance | **none** — single `atlas-app.exe` | `Win32_Process` inventory |

`§33`/`§35` satisfied: label is the real configured one; single-instance confirmed empirically.

## F. Frontend Build Identity

| Field | Value |
|---|---|
| `frontendBuildId` | `0.4.0+94f0dcc6d399` |
| `frontendSourceFingerprint` | `9d290a644be95698d739eada41d7d6b07800cb843983b2dd1d686ba7f3941974` |
| source files | 240 |
| commit | `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6` |
| dirty | `false` |

Injected at build time by `vite.config.ts` from `runtime/frontend-identity.json`, which
`scripts/package-desktop-runtime.ts` writes from the **same** `fingerprintRecipes(appSourceRecipes)` used by the
BUILD-01 manifest. The renderer never infers it from the API.

## G. Backend Build Identity

| Layer | Value | Proof |
|---|---|---|
| API bundle | `4ed2850a…8953cf` (unchanged) | manifest + installed hash |
| runtime manifest | `0.4.0+94f0dcc6d399` | installed manifest SHA `6513c7cf…` |
| `/ready` | 200, migrations 53/53 | live probe |

`§11` satisfied: backend identity and frontend identity are separate, independently verifiable facts.

## H. Build Match

The diagnostics panel compares the embedded frontend build with the runtime build fetched from
`invoke('runtime_get_diagnostics')` and renders `MATCH` / `MISMATCH` / `UNKNOWN`. A mismatch emits
`CLIENT_BUILD_MISMATCH` (classifier exit 9).

Current artifact: both sides are `0.4.0+94f0dcc6d399` → `MATCH`.

## I. Frontend Fingerprint

Deterministic SHA-256 over the app + `packages/ui` source trees (same normalisation as BUILD-01: sorted relative
paths, CRLF→LF, `dist`/`node_modules`/caches excluded). Stored in `runtime/frontend-identity.json`, embedded in the
bundle, exposed in the DOM (short form) and in every trace line (`fnv=9d290a64…`).

**Note on truncation:** trace lines carry the short form (`0.4.0+94…`, `9d290a64…`) per `§32`; the full value is in
`frontend-identity.json` and the manifest, and provenance compares the full strings.

## J. Provenance Integration

- `runtime-manifest.json` now has a `frontend` block (buildId, commit, dirty, source fingerprint, file count,
  migrations, generatedAt).
- `--scope=packaged` validates: identity file present, `buildId` == manifest buildId, commit match, and the identity
  fingerprint == **recomputed** workspace source fingerprint (so a post-package source change is caught).
- `--scope=installed` validates the installed identity file against the packaged manifest.
- New failure code `FRONTEND_BUILD_MISMATCH` (exit 5), covered by a fixture test (§42).

## K. DOM Markers

On boot the app sets on `<html>`:

```
data-atlas-build-id="0.4.0+94f0dcc6d399"
data-atlas-frontend-fingerprint="9d290a64…"
data-atlas-client-session-id="cs-…"
data-atlas-window-label="main"
```

Implemented in `applyDomIdentityMarkers` (unit-tested with a fake target); no tokens, no full fingerprints.

## L. Trace Bridge

- On boot: `CLIENT_TRACE_BRIDGE_PING` → `invoke('append_client_trace')` → on success `CLIENT_TRACE_BRIDGE_PONG`.
- State exposed as `ativo` / `indisponível` in the panel.
- Events emitted before the bridge is ready are queued (bounded at **50**) and flushed on PONG, so the initial route
  is never lost (`§51`–`§53`).
- A failure sets `CLIENT_TRACE_BRIDGE_UNAVAILABLE` (classifier exit 8) without breaking the UI.

Observed live: PING at `21:04:39.243Z`, PONG at `21:04:39.263Z`.

## M. Initial Route Resolution

`CLIENT_INITIAL_ROUTE_RESOLVED` is emitted by `RouteObservability` once the router resolves, carrying `route` and
`routeHash` — no more empty `routeHash` as the only session clue. Observed: `route=/`.

## N. Route Trace

`CLIENT_ROUTE_CHANGED` on every hash-route change with `from`/`to`. Observed live:
`from=/ to=/today` at `21:04:45.589Z`.

## O. Performance Route

`PERFORMANCE_ROUTE_MOUNTED` / `…_UNMOUNTED` emitted by `PerformanceSection` (mounts only when the **Rentabilidade**
tab renders). Not yet observed — the app is on `/today`.

## P. Evidence Workbench Route

`EVIDENCE_WORKBENCH_ROUTE_MOUNTED` / `…_UNMOUNTED` in `PortfolioEvidenceGapsRoute`, with portfolio/gap prefixes.

## Q. Transfer Filter

`EVIDENCE_WORKBENCH_FILTER_SELECTED { category: TRANSFERS }` when the **Transferências** filter is chosen. Not yet
observed.

## R. Transfer Detail Route

`TRANSFER_EVIDENCE_ROUTE_MOUNTED` / `…_UNMOUNTED` in `TransferEvidenceRoute`, with `gap`, `ticker`, portfolio prefix.

## S. Detail Data Loaded

`TRANSFER_EVIDENCE_DETAIL_LOADED` once per gap when the branch reaches `READY` (gap, ticker, `status=200` intent).
No payload is logged.

## T. Preview View Mount

`TRANSFER_COST_PREVIEW_VIEW_MOUNTED` / `…_UNMOUNTED` in `TransferCostPreviewView`, in addition to the existing
`PREVIEW_UI_RENDERED` (preserved, `§24`).

## U. Render Branch Trace

`TRANSFER_EVIDENCE_RENDER_BRANCH` with `branch=LOADING|ERROR|NOT_FOUND|READY`, emitted **only on change** (`§26`,
`§27`), so no per-render spam.

## V. Unmount Trace

Route, workbench and preview-view unmount events exist to detect instant remount/redirect loops.

## W. Diagnostic Panel

`Diagnóstico da prévia` now has three sections:

**Ambiente** — Frontend build · Runtime build · Build match · Sessão do cliente · Janela · Rota atual · Trace local ·
Fingerprint (short).

**Navegação** — Rentabilidade montada · Workbench montado · Transferências selecionado · Detalhe montado · Detalhe
carregado · Preview view montada · Preview UI renderizada.

**Preview** — the HV02 stages, last error and the last 8 sanitised lines.

Owner/pilot only (`runtimeMode === 'DESKTOP_LOCAL_OWNER'`); nothing rendered in web mode.

## X. Multiple Instance Audit

Single `atlas-app.exe` (one WebView2 root, one API sidecar). No second window, no browser on `localhost:3001`, no
Tauri single-instance plugin (documented; not needed for the owner desktop flow).

## Y. Installed Executable Identity

`C:\Users\joseo\AppData\Local\Atlas\atlas-app.exe`, launched from the NSIS install; runtime payload in
`…\Atlas\_up_\runtime` (bundle + manifest + frontend identity). No dev build, no stale path.

## Z. Loaded Frontend Bundle Proof

The chain is now closed on both ends:

```
installed frontend-identity.json  (9d290a64…, build 0.4.0+94f0dcc6d399)
        │  embedded by vite at build time
        ▼
running WebView trace  fnv=9d290a64…  build=0.4.0+94…
        ▲
installer companion frontend dist 84faa30b…  ← provenance --scope=all PASS
```

A stale window would show a different `build=`/`fnv=` in `client-trace.log` — exactly the signal that was missing.

## AA. Navigation Classifier

`npx tsx scripts/verify-hv04-navigation-trace.ts` reads `client-trace.log` (+ `.1`) and reports the stage table,
session, build, fingerprint, last observed stage, first missing stage and verdict. Pure classifier in
`scripts/lib/navigation-trace.ts` (unit-tested).

Current output:

| Stage | Observed |
|---|---|
| Sessão da janela | YES |
| Bridge do trace | YES |
| Rota inicial | YES |
| Rentabilidade montada | NO |
| Workbench montado | NO |
| Transferências selecionado | NO |
| Detalhe montado | NO |
| Detalhe carregado | NO |
| Preview view montada | NO |
| Preview UI renderizada | NO |

`→ APP_23D_R3B_R3_HV04_R1_WORKBENCH_NOT_OPENED (exit 2)`

## AB. Classifier Exit Codes

| Code | Meaning |
|---:|---|
| 0 | navigation chain validated (preview view rendered) |
| 2 | workbench never opened |
| 3 | transfer filter not selected |
| 4 | transfer detail route not opened |
| 5 | detail route mounted but no render branch |
| 6 | detail data never loaded |
| 7 | preview view not mounted/rendered |
| 8 | trace bridge unavailable |
| 9 | frontend build mismatch |

## AC. Tests

| Suite | Result |
|---|---|
| `app-23d-r3b-r3-hv04-r1-observability.test.tsx` | **16/16** — session uniqueness, line enrichment, forbidden fields, identity comparison, DOM markers, route diff, classifier (all 9 exit paths) |
| `build-provenance.test.ts` | **19/19** — includes the new frontend-mismatch fixture (§42) |

The harness has no DOM, so effect-driven mounts are verified through the pure helpers they call plus the live pilot
trace (above). This limitation is explicit, not hidden.

## AD. HV02 Regression

15/15 PASS (test adjusted to assert the absence of *fingerprint values*, since the panel now has a "Fingerprint"
label).

## AE. HOTFIX-02 Regression

9/9 PASS.

## AF. HOTFIX-01 Regression

31/31 PASS.

## AG. BUILD-01 Regression

19/19 PASS + `--scope=all` exit 0.

## AH. R3A / R3 Regression

5/5 and 4/4 PASS.

## AI. R3B Regression

Preview 5/5, policy 6/6, confirmation 4/4, API confirm 3/3, DB persistence 5/5 PASS.

## AJ. R15 Regression

7/7 + 3/3 PASS.

## AK. Fiscal Regression

79 files / 829 tests PASS (`--maxWorkers=4`). No tax file touched.

## AL. Typecheck

`pnpm typecheck` → **29/29**; standalone `tsc` over the new scripts → **0 errors**.

## AM. Architecture

`dependency-boundaries` → **15/15 PASS**. New code imports React, `@atlas/ui`, `@tauri-apps/api/core` and local
modules only.

## AN. Pilot Build

`pnpm build:pilot` (clean tree, `94f0dcc6d399`) — all gates PASS.

| Artifact | Value |
|---|---|
| buildId | `0.4.0+94f0dcc6d399` |
| installer | 44,303,724 B · SHA-256 `ecc138db6064f3794dc2408330fbafe1f746627fd5797fdd9bf3f4e3cf391a94` |
| frontend dist | `84faa30b1e527f5d…` (4 files) |
| frontend identity | `9d290a64…` (240 files) |
| runtime manifest SHA | `6513c7cfce5bd2d9…` |
| API bundle | `4ed2850a…8953cf` — **unchanged** (no backend change, `§74`) |

## AO. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all` → **exit 0**, including the new
`installed.frontendIdentity` check.

## AP. Owner Zero-Write Recheck

`r3b-r3a-postwrite-gate.ts` → **exit 2**; 0 reconstructions, 0 lots, 172 transactions, 14 evidence rows, 52 assets,
0 FX, 53 migrations — before and after.

## AQ. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AR. Git Diff

Commit `94f0dcc` — **19 files, +1109 / −66** (2 new renderer modules, 1 new classifier lib + CLI, 2 new/updated test
files, wiring in 7 renderer files, packaging + provenance). No API/DTO/engine/migration change; the API bundle hash
is unchanged.

## AS. Commits

`94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`
(`feat(APP-23D-R3B-R3-HV04-R1): frontend identity, session, route and mount observability`)

This report is committed separately.

## AT. Push

**`NOT_EXECUTED`.**

---

## AU. Human Retest

The app is installed and running (`0.4.0+94f0dcc6d399`), currently on **Hoje**. The instrumentation needs only a
normal walkthrough — no special mode:

1. **Carteira → Rentabilidade** → expect `PERFORMANCE_ROUTE_MOUNTED`.
2. **Ver pendências históricas** → `EVIDENCE_WORKBENCH_ROUTE_MOUNTED`.
3. Filter **Transferências** → `EVIDENCE_WORKBENCH_FILTER_SELECTED category=TRANSFERS`.
4. **ITSA4 → Ver detalhes da transferência** → `TRANSFER_EVIDENCE_ROUTE_MOUNTED` +
   `TRANSFER_EVIDENCE_RENDER_BRANCH branch=LOADING` → `READY` + `TRANSFER_EVIDENCE_DETAIL_LOADED` +
   `TRANSFER_COST_PREVIEW_VIEW_MOUNTED` + `PREVIEW_UI_RENDERED`.
5. Stop before clicking preview.

Then:

```
npx tsx scripts/verify-hv04-navigation-trace.ts   → expect exit 0
```

Open **Diagnóstico da prévia** at any time to see Ambiente/Navegação/Preview live — including `Build match` and
`Trace local: ativo`.

Optional cross-check of the visible bundle: `data-atlas-build-id` / `data-atlas-frontend-fingerprint` on `<html>`
should read `0.4.0+94f0dcc6d399` / `9d290a64…`.

## AV. Final Verdict

> ### `APP_23D_R3B_R3_HV04_R1_FRONTEND_OBSERVABILITY_IMPLEMENTED`
> ### `APP_23D_R3B_R3_HV04_R1_FRONTEND_BUILD_IDENTITY_VALIDATED`
> ### `APP_23D_R3B_R3_HV04_R1_ZERO_OWNER_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3_HV04_R1_READY_FOR_HUMAN_NAVIGATION_TRACE`

### Failure verdicts — none triggered

`…UNAUTHORIZED_OWNER_WRITE`, `…FINANCIAL_SCOPE_VIOLATION`, `…FRONTEND_PROVENANCE_INVALID`,
`…TRACE_BRIDGE_FAILURE`, `…FRONTEND_BUILD_MISMATCH` (live), `…WORKBENCH_NOT_OPENED` (that is the human-stage
verdict, not a defect — recorded by the classifier as the current state).

### The honest sentence

> For the first time the frontend can testify about itself: which bundle, which session, which window, which route,
> which component mounted — and whether its own trace bridge is alive.
>
> The pilot already proves the bridge and the route tracing work. What remains is the walk: the app is on *Hoje*,
> and the evidence screen has not been visited yet.
