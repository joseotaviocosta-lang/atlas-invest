# PROJECT ATLAS — APP-23D-R3B-R3-HV04

# WEBVIEW IDENTITY, WINDOW SESSION & LOADED BUNDLE VERIFICATION — ZERO-WRITE DIAGNOSTIC

- **Phase:** `APP-23D-R3B-R3-HV04`
- **Mode:** Diagnostic only. **Zero writes. Zero source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+d8510b9eb475` (commit `d8510b9eb4754df3d8df91b139c458b75df2ce7d`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Repository HEAD:** `aa09c41474b8f04798e3c4f84fac7e9e9b5018ab`
- **Executed at:** `2026-11-26T17:15–17:20-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3_HV04_PRECONDITION_NOT_MET`

`§1` requires an explicit human observation — *"o detalhe de ITSA4 está VISIVELMENTE aberto"* — while
`client-trace.log` lacks `PREVIEW_UI_RENDERED`. **That observation was not provided**, and the objective evidence
actively contradicts it: the session has **zero** `GET …/performance/evidence-gaps` and **zero**
`…/transfer-evidence` requests, so the workbench and the detail were never opened.

Per `§1` the phase stopped. No instrumentation was added, no hypothesis was invented, and the server/database were
left untouched.

The read-only inventory below nevertheless rules out the environment-level hypotheses (`§5`–`§7`, `§24`–`§27`),
because leaving those unverified would produce the same loop again.

---

## A. Executive Summary

| Question the phase would answer | Answer possible today? |
|---|---|
| Is one Atlas instance running? | **yes — exactly one** (PID 6996) |
| Is it the installed pilot, not a stale/dev build? | **yes** — `%LOCALAPPDATA%\Atlas\atlas-app.exe`, started `15:34:54` |
| Is there a second window/instance? | **no** |
| Is a browser on `localhost:3001` being mistaken for the app? | **no** |
| Is the WebView alive? | **yes** — it is driving the API polling (last request `20:19:25Z`) |
| Is the visible screen the ITSA4 detail? | **cannot be true** — the API never received `evidence-gaps` or `transfer-evidence` in the whole session |
| Does the trace bridge work? | **yes** — `CLIENT_TRACE_APP_READY` reached disk via `append_client_trace` |

So the identity hypotheses are not merely unproven — the strongest available evidence says the flow was never
entered. The phase therefore cannot diagnose "visible but untraced", because that state does not exist in this
runtime.

**One structural gap is real and worth naming** (`§29`): `/ready` proves the **API** build. Nothing in HV02 proves
which **frontend bundle** the visible window loaded — `CLIENT_TRACE_APP_READY` carries no build id, and the route is
empty at boot. HV04's proposed `frontendBuildFingerprint` + `data-atlas-build-id` + route trace is precisely what
would make a "visible but untraced" claim testable. It was **not** implemented because the precondition gate
forbids proceeding without the human observation.

---

## B. Preconditions

`§1` — two clauses required simultaneously:

| Clause | Status |
|---|---|
| explicit human statement that the ITSA4 detail is visibly open | **NOT PROVIDED** |
| `client-trace.log` without `PREVIEW_UI_RENDERED` | true (see `R`) |

First clause missing → **STOP**, verdict `HV04_PRECONDITION_NOT_MET`, per instruction *"Não inventar o problema."*

## C. Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
```

| Entity | Value |
|---|---:|
| reconstructions | **0** |
| reconstruction lots | **0** |
| `transactions` | **172** |
| `cost_basis_evidence` | **14** |
| `assets` | **52** |
| `fx_events` | **0** |
| migrations | **53** |

No financial confirmation exists, so `HV03_FINANCIAL_CONFIRMATION_ALREADY_OCCURRED` does not apply, and no
financial action was taken (`§4`).

## D. Installed Build

| Item | Value |
|---|---|
| `buildId` | `0.4.0+d8510b9eb475` |
| commit | `d8510b9eb4754df3d8df91b139c458b75df2ce7d` (`gitDirty: false`) |
| runtime manifest SHA | `df0b3bc10b190857…` |
| API bundle | `4ed2850a…8953cf` |
| frontend dist fingerprint (installer companion) | `247479a75ce64457…` (4 files) |
| `/health` | 200 |
| `/ready` | 200, `migrations { applied: 53, expected: 53, up_to_date }` |

## E. Process Inventory

| PID | Parent | Executable / name | Started | Note |
|---:|---:|---|---|---|
| **6996** | 13240 | `C:\Users\joseo\AppData\Local\Atlas\atlas-app.exe` | `15:34:54` | **the only Atlas instance** |
| 33640 | 6996 | `msedgewebview2.exe` | `15:34:54` | the app's WebView2 root |
| 20304 | 6996 | `node.exe` | `15:34:55` | local API sidecar |
| 14448 | 13876 | `msedgewebview2.exe` (tree of 6) | `18/11 14:46` | **unrelated** app, command line without Atlas |

No additional `atlas-app.exe`, no second API sidecar, no `atlas-news-monitor.exe` duplicate.

## F. Window Inventory

| PID | Title | Responding | Start |
|---:|---|---|---|
| 6996 | **Atlas** | `True` | `15:34:54` |

Exactly one top-level window. No second Atlas window; no hidden instance detected.

## G. WebView Inventory

- One WebView2 tree rooted at PID 33640, child of the Atlas process, created in the same second as the app.
- The tree is **alive**: the local API keeps receiving dashboard polls (last at `20:19:25Z`), which can only come
  from the renderer.
- A second WebView2 tree (PID 14448, 18/11) belongs to another application and its command line contains no Atlas
  path.

## H. Client Session Identity

**NOT IMPLEMENTED** (`§9`). HV02 provides only a per-attempt `previewTraceId` and a shell-level
`CLIENT_TRACE_SESSION_STARTED`. There is no `clientSessionId`/`CLIENT_WINDOW_CREATED`, because that is HV04 scope
and the phase stopped at the precondition.

What exists: one session marker for one window —
`ts=1795718097 … buildId=0.4.0+d8510b9eb475`.

## I. Frontend Build Identity

**NOT EXPOSED** (`§11`, `§30`). The client has no `frontendBuildFingerprint`; `CLIENT_TRACE_APP_READY` records no
build id (only `stage=DESKTOP_LOCAL_OWNER`) and `routeHash=` was empty at boot because the hash router resolves
after mount.

This is the one genuine finding of the phase: **the visible bundle cannot be proven from the client today.**
Everything we know about the frontend comes from the installer companion (`247479a7…`), not from the running window.

## J. API vs Frontend Build

| Layer | Proven by | Proven? |
|---|---|---|
| API / backend | `/ready`, runtime manifest, installed bundle hash `4ed2850a…` | **yes** |
| Frontend bundle in the visible window | nothing client-side | **no** |

`§29` ("do not assume the API id proves the UI id") is exactly the gap. It is cosmetic as long as the app is the
only instance from the expected path, but it becomes material the moment a stale window is suspected — which is why
HV04 exists.

## K. Runtime Manifest

`buildId 0.4.0+d8510b9eb475` · `gitCommit d8510b9e…` · `gitDirty false` · `schemaExpectedMigrations 53` ·
`apiBundleSha256 4ed2850a…` · `prismaSchemaSha256 e6c89300…`. Unchanged since HV02.

## L. DOM Build Marker

**NOT PRESENT** (`§31`). `data-atlas-build-id` / `data-atlas-client-session-id` do not exist in this build, so the
visible window's DOM cannot be inspected for identity without devtools.

## M. Route Trace

**NOT IMPLEMENTED** (`§15`). HV02 does not emit `CLIENT_ROUTE_CHANGED`; only the preview handler records the
current route (`PREVIEW_HANDLER_ENTERED … route=`), which requires a click that never happened.

Independent server-side proxy for "did the user navigate to the evidence surface": `GET …/evidence-gaps` — **0**
requests in the session.

## N. Transfer Evidence Route Mount

**NOT IMPLEMENTED** (`§17`) and **not observed**: the route's own data dependency
(`GET …/performance/transfer-evidence`) was never requested, so the route component was never mounted.

## O. Preview View Mount

**NOT IMPLEMENTED** separately; `PREVIEW_UI_RENDERED` (HV02) is the proxy and it is **absent**. Since the route
itself never mounted, the view could not have mounted either.

## P. Render Branch

**NOT IMPLEMENTED** (`§19`). No branch event exists; with no route mount there is no branch to classify.

## Q. Trace Bridge Health

**Indirectly PROVEN OK.** `CLIENT_TRACE_APP_READY` was written by the renderer through
`invoke('append_client_trace')` and is on disk (`client-trace.log`, `18:34:57Z`). So for the window that booted, the
bridge works. The explicit `CLIENT_TRACE_BRIDGE_PING`/`PONG` (`§20`) is HV04 scope and was not added.

`HV04_TRACE_BRIDGE_FAILURE` — cannot be triggered: the bridge already demonstrably wrote once.

## R. Trace File Path

`%LOCALAPPDATA%\Atlas\client-trace.log` — **214 bytes**, last write `15:34:57`, unchanged for the whole session:

```
ts=1795718097 event=CLIENT_TRACE_SESSION_STARTED buildId=0.4.0+d8510b9eb475 appVersion=0.4.0 source=tauri-shell
ts=2026-11-26T18:34:57.850Z event=CLIENT_TRACE_APP_READY trace=- routeHash= stage=DESKTOP_LOCAL_OWNER
```

No `client-trace.log.1` (rotation never needed). No split-path evidence: a single shell marker proves one writer
and one path.

`HV04_CLIENT_TRACE_PATH_MISMATCH` — not triggered.

## S. Multiple Instance Audit

**Ruled out.** One `atlas-app.exe`, one window, one API sidecar, one WebView root. The unrelated WebView2 tree
belongs to a different application and carries no Atlas path.

`MULTIPLE_APP_INSTANCES` / `HV04_MULTIPLE_WINDOW_SESSION_MISMATCH` — not triggered.

## T. Stale Process Audit

**Ruled out.** The running executable is the installed path, started `15:34:54` — 3 minutes after the HV02 installer
finished and immediately before the session marker (`15:34:57`). There is no pre-reinstall process left over.

`HV04_STALE_PROCESS_AFTER_REINSTALL` — not triggered.

## U. Reinstall Behavior

The HV02 install stopped the previous instance before installing (verified at the time: `Stop-Process` on
`atlas-app` + sidecar, then NSIS `/S`, then a fresh launch whose manifest reported the new `buildId`). No evidence of
a surviving old window.

## V. Loaded Bundle Audit

**Not possible from the client today** (`§34`) — no frontend build id is exposed. What is proven:

- installer companion: `buildId 0.4.0+d8510b9eb475`, frontend `247479a7…` (4 files), API bundle `4ed2850a…`;
- installed runtime manifest SHA `df0b3bc1…` equals the packaged one;
- `verify-build-provenance --scope=all` → **exit 0**.

So the artifact on disk is correct; **which bundle the window loaded is not independently proven.**

`HV04_STALE_OR_WRONG_FRONTEND_BUILD` — cannot be asserted either way; no evidence of mismatch.

## W. Cache / WebView2 Audit

- **No service worker** anywhere in `apps/atlas-app/src` (0 references).
- Assets are embedded in the executable (Tauri `resources`/embedded frontend) with content-hashed filenames
  (`index-<hash>.js`); the WebView loads them from the app protocol, not from a remote origin with long-lived
  caching.
- Vite emits hashed asset names per build; a stale `index.html` would have to come from the packaged exe itself.
- Conclusion: WebView2 HTTP-cache staleness is **structurally unlikely** here. It is not *proven* absent because
  proving it requires the DOM/devtools access that `§33` would introduce.

## X. Root Cause

**Not determinable — and not the right question yet.** The evidence says the ITSA4 detail was never opened in this
session (no `evidence-gaps`, no `transfer-evidence`, no `PREVIEW_UI_RENDERED`), while the app is a single, correct,
live instance.

Within the phase's taxonomy, the only honest classification is the precondition failure:

`APP_23D_R3B_R3_HV04_PRECONDITION_NOT_MET`

None of `HV04_NAVIGATION_ROUTE_NOT_CHANGED`, `HV04_ROUTE_COMPONENT_MOUNT_FAILURE`, `HV04_TRACE_BRIDGE_FAILURE`,
`HV04_STALE_OR_WRONG_FRONTEND_BUILD`, `HV04_MULTIPLE_WINDOW_SESSION_MISMATCH`,
`HV04_STALE_PROCESS_AFTER_REINSTALL`, `HV04_UNEXPECTED_RENDER_BRANCH`,
`HV04_CLIENT_TRACE_PATH_MISMATCH` is triggered by the evidence.

## Y. Fix

**None applied** (`§52`, `§34`). The phase stops at the precondition; no code was changed.

## Z. Tests

**NOT APPLICABLE** — no code changes, therefore no new tests (`§61`–`§71` target instrumentation that was not
built).

## AA. HV02 Regression

Not re-executed (0 source changes). Reference: 15/15 green; the live trace file still demonstrates the sink works.

## AB. HOTFIX-02 Regression

Not re-executed. Reference: 9/9 green.

## AC. HOTFIX-01 Regression

Not re-executed. Reference: 31/31 green.

## AD. BUILD-01 Regression

Not re-executed; provenance verified against the installed artifact (`AL`).

## AE. R3A / R3 Regression

Not re-executed. Reference: 5/5 and 4/4 green.

## AF. R3B Regression

Not re-executed. Reference: preview 5/5, policy 6/6, confirmation 4/4, API 3/3.

## AG. R15 Regression

Not re-executed. Reference: 7/7 + 3/3 green.

## AH. Fiscal Regression

Not re-executed. Reference: 829/829 with bounded workers; no tax file touched.

## AI. Typecheck

**NOT EXECUTED** — no source changes. Last green: 29/29.

## AJ. Architecture

Not re-executed. Last green: 15/15.

## AK. Pilot Build

**NOT EXECUTED** — no changes to package.

## AL. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all` → **exit 0** (workspace, packaged, installer, installed).

## AM. Owner Zero-Write Recheck

`r3b-r3a-postwrite-gate.ts` → **exit 2**; 0 reconstructions, 0 lots, 172 transactions, 14 evidence rows, 52 assets,
0 FX, 53 migrations.

Zero financial writes confirmed before and after the inspection.

## AN. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AO. Human Retest Instructions

The phase asks for one thing before any instrumentation:

1. Open Atlas (it is already running, single instance, PID 6996).
2. **Carteira → Rentabilidade** → **Ver pendências históricas** → **Transferências** → **ITSA4** →
   **Ver detalhes da transferência**.
3. **Keep that screen visible** and do not click preview.
4. Confirm, in this conversation, that the detail is visibly open.

If that is confirmed and `client-trace.log` still shows only two lines, the precondition is satisfied and HV04 can
proceed to build: `clientSessionId`, `CLIENT_WINDOW_CREATED`, `CLIENT_ROUTE_CHANGED`,
`TRANSFER_EVIDENCE_ROUTE_MOUNTED`, `TRANSFER_COST_PREVIEW_VIEW_MOUNTED`, unmount events, render branch,
`CLIENT_TRACE_BRIDGE_PING/PONG`, `frontendBuildFingerprint`, `data-atlas-build-id` / `data-atlas-client-session-id`,
and the build/session/route rows in the diagnostics panel.

**Alternative, if preferred:** authorise building that navigation instrumentation *now*, without the observation.
It is zero-write and would make the precondition measurable instead of declarative — the gate exists to avoid
chasing a phantom, and a route trace is precisely how a phantom is distinguished from a real mount failure.

## AP. Final Verdict

> ## `APP_23D_R3B_R3_HV04_PRECONDITION_NOT_MET`

### Confirmed (read-only)

- single Atlas instance (`6996`), installed path, window `Atlas`, responding;
- WebView alive (API polling) and the trace bridge proven by a written `CLIENT_TRACE_APP_READY`;
- no stale process, no second window, no browser on `localhost:3001`;
- build `0.4.0+d8510b9eb475`, provenance `--scope=all` exit 0, `/ready` 53/53;
- owner database untouched; stable installer intact; **0 source changes**.

### Claimed

- `APP_23D_R3B_R3_HV04_ZERO_OWNER_WRITE_VALIDATED` — 0 reconstructions, 0 lots, 172 transactions, 14 evidence
  rows, 52 assets, 0 FX, 53 migrations, before and after.

### Not claimed

`APP_23D_R3B_R3_HV04_WEBVIEW_IDENTITY_INSTRUMENTED`, `…_WEBVIEW_IDENTITY_VALIDATED`,
`…_READY_FOR_PREVIEW_RETEST`.

### The honest sentence

> The environment is not lying to us. One app, one window, one live WebView, one correct build — and not a single
> request into the evidence surface.
>
> The one thing we cannot yet prove is *which bundle the visible window loaded* — and that is exactly what HV04 was
> going to make provable. It needs the screen to be open first, or an explicit instruction to build the eye before
> the phenomenon.
