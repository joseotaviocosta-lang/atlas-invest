# PROJECT ATLAS — APP-23D-R3B-R3-HV05

# HUMAN NAVIGATION TRACE CERTIFICATION — RENTABILIDADE → WORKBENCH → ITSA4 DETAIL

- **Phase:** `APP-23D-R3B-R3-HV05`
- **Mode:** Certification. **Zero writes. Zero product-source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+94f0dcc6d399` (commit `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Executed at:** `2026-11-26T18:25–18:32-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED`

The human navigation did not start. The client trace — the instrumented frontend itself — shows the app being
opened, identifying its build and session, resolving the initial route, redirecting to `/today`, and then **nothing
else**. Rentabilidade was never mounted.

Per `§11`, the phase stops at the first missing stage. No preview was requested (0 `/preview`), and that is expected
and correct for this phase (`§22`).

---

## A. Executive Summary

This is the first phase in the whole sequence whose conclusion does **not** depend on a human statement or on an
empty server log. The frontend testifies:

| Question | Answer from the trace |
|---|---|
| Which frontend build is loaded? | `0.4.0+94…` / `fnv=9d290a64…` — matches the installed identity |
| Which session/window? | `cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965` / `main` |
| Is the trace bridge alive? | yes — `PING` then `PONG` |
| Where is the user? | `/today` (`from=/ to=/today`), and only that |
| Did Rentabilidade mount? | **no** |
| Did the workbench / ITSA4 detail / preview view mount? | **no** |
| Any preview or confirm request? | **none** (0 real requests; 12 log matches are boot route mappings) |

So the chain stops one stage earlier than HV04-R1's previous run — at the *navigation*, not at the instrumentation.

**No financial write occurred**, no product code changed, and the packaged API bundle is byte-identical
(`4ed2850a…`).

---

## B. Owner Gate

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

`§4` satisfied (exit 2), so the certification phase was allowed to run.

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

## D. Frontend Identity

| Field | Value |
|---|---|
| `frontendBuildId` | `0.4.0+94f0dcc6d399` |
| `frontendSourceFingerprint` | `9d290a644be95698d739eada41d7d6b07800cb843983b2dd1d686ba7f3941974` |
| trace short form | `build=0.4.0+94…` · `fnv=9d290a64…` |
| installed `frontend-identity.json` | identical buildId/commit/fingerprint |
| build match (frontend vs runtime) | **MATCH** (`0.4.0+94f0dcc6d399` on both sides) |

`§5`/`§24`/`§27` satisfied: identity is explicit, matching, and carried on every trace line.

## E. Client Session

`cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965` — a single session for the whole trace (all navigation lines share it,
`§8`).

## F. Window Identity

`win=main` on every line; `tauri.conf.json` declares `windows[0].label = "main"`; exactly one `atlas-app.exe` and
one window in the process inventory.

## G. Trace Bridge

```
21:04:39.243Z CLIENT_TRACE_BRIDGE_PING  session=cs-33bcf3e9-…
21:04:39.263Z CLIENT_TRACE_BRIDGE_PONG  session=cs-33bcf3e9-…
```

PING → PONG in the same session proves a real write + flush through the Tauri command. `§26` satisfied.

## H. Initial Route

`CLIENT_INITIAL_ROUTE_RESOLVED route=/` at `21:04:39.230Z`, followed by
`CLIENT_ROUTE_CHANGED from=/ to=/today` at `21:04:45.589Z`.

The app's real route is `/today` (HashRouter → `#/today`).

## I. Performance Route

**NOT OBSERVED.** No `PERFORMANCE_ROUTE_MOUNTED`.

`PerformanceSection` is mounted only when the **Rentabilidade** tab inside `/portfolio` renders. The server
corroborates: zero `GET …/performance/*` in the session apart from the dashboard pollers.

→ `§11` verdict: `APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED`.

## J. Evidence Workbench

**NOT OBSERVED.** No `EVIDENCE_WORKBENCH_ROUTE_MOUNTED`, and zero `GET …/performance/evidence-gaps` requests
(non-mapping) in `api.log`.

## K. Transfer Filter

**NOT OBSERVED.** No `EVIDENCE_WORKBENCH_FILTER_SELECTED`.

## L. Transfer Detail Route

**NOT OBSERVED.** No `TRANSFER_EVIDENCE_ROUTE_MOUNTED`, and zero `GET …/performance/transfer-evidence` requests.

## M. Transfer Detail Data

**NOT OBSERVED.** No `TRANSFER_EVIDENCE_DETAIL_LOADED`.

## N. Render Branch

**NOT OBSERVED.** No `TRANSFER_EVIDENCE_RENDER_BRANCH` — the route never mounted, so there is no branch to report
(`§16`).

## O. Preview View Mount

**NOT OBSERVED.** No `TRANSFER_COST_PREVIEW_VIEW_MOUNTED`.

## P. PREVIEW_UI_RENDERED

**NOT OBSERVED.**

## Q. Trace Sequence

Actual sequence (verbatim, same session):

```
CLIENT_TRACE_SESSION_STARTED        (tauri-shell, buildId=0.4.0+94f0dcc6d399)
CLIENT_INITIAL_ROUTE_RESOLVED       route=/
CLIENT_WINDOW_SESSION_STARTED       session=cs-33bcf3e9-… win=main route=/
CLIENT_TRACE_APP_READY              stage=DESKTOP_LOCAL_OWNER
CLIENT_TRACE_BRIDGE_PING            session=cs-33bcf3e9-…
CLIENT_TRACE_BRIDGE_PONG            session=cs-33bcf3e9-…
CLIENT_ROUTE_CHANGED                from=/ to=/today
```

Expected sequence (`§9`) diverges at step 5 (`PERFORMANCE_ROUTE_MOUNTED`).

## R. First Missing Stage

> **`PERFORMANCE_ROUTE_MOUNTED`** (Rentabilidade), immediately after the route reached `/today`.

## S. Navigation Classifier

```
npx tsx scripts/verify-hv04-navigation-trace.ts
→ APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED
→ exit 2
```

| Stage | Observed |
|---|---|
| Sessão da janela | YES |
| Bridge do trace | YES |
| Rota inicial | YES |
| Rentabilidade montada | **NO** |
| Workbench montado | NO |
| Transferências selecionado | NO |
| Detalhe montado | NO |
| Detalhe carregado | NO |
| Preview view montada | NO |
| Preview UI renderizada | NO |

**Classifier refinement (audit tooling only):** HV05 `§11` distinguishes "Rentabilidade never opened" from
`§12` "Rentabilidade opened, workbench did not". The classifier previously collapsed both into
`WORKBENCH_NOT_OPENED`; it now emits `HV05_PERFORMANCE_NOT_OPENED` first. Two tests were added/adjusted
(17/17 green). No product source changed.

## T. ITSA4 Target Validation

**NOT_APPLICABLE** — no detail was loaded, so no ticker can be attributed. `APP_23D_R3B_R3_HV01_WRONG_TRANSFER_PREVIEWED`
cannot be triggered.

Canonical target remains transfer `a994483b-f884-4d17-86cf-4e9b58b2038e`, gap `evg_3e4ae2299545c8e8`.

## U. Server Corroboration

| Request | Count |
|---|---:|
| `GET …/performance/evidence-gaps` | **0** |
| `GET …/performance/transfer-evidence` | **0** |
| `POST …/preview` | **0** |
| `POST …/confirm` | **0** |
| dashboard pollers (`valuation`, `integration-reviews`, `fiscal/*`, `macro`) | active, last at `21:28:50Z` |

The `12` raw matches for `/preview|/confirm` in `api.log` are all `[_RouterExplorer] Mapped …` boot lines;
non-mapping count = **0**.

`§22` satisfied: the absence of `POST /preview` is expected, not a failure.

## V. Owner Zero-Write Recheck

`r3b-r3a-postwrite-gate.ts` → **exit 2**; 0 reconstructions, 0 lots, 172 transactions, 14 evidence rows, 52 assets,
0 FX, 53 migrations — before and after the inspection.

## W. JHSF3 Freeze

reconstructions **0**; `TRANSFER_IN 04dd37d7…` (600) intact; cost `INCOMPLETE`; gap `EVIDENCE_PENDING`.

## X. SAPR4 Freeze

reconstructions **0**; `TRANSFER_IN aa9fae27…` (3300) intact; cost `INCOMPLETE`; gap `EVIDENCE_PENDING`.

## Y. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all` → **exit 0** (workspace, packaged, installer, installed —
including `installed.frontendIdentity`).

## Z. Runtime Health

`GET /health` 200 · `GET /ready` 200 · migrations **53/53**.

## AA. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AB. Git Status

- `HEAD` = `5deeefcc4bd22be7888a7ceee75b81180fd7311e` (HV04-R1 report)
- Product source changes: **0**
- Audit-tooling changes: `scripts/lib/navigation-trace.ts` (stage precedence) + one test file — committed
  separately from this report.
- Working tree clean after commits.

## AC. Push

**`NOT_EXECUTED`.**

---

## AD. Human Navigation Verdict

### Returned

> ## `APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED`

### Not claimed

`APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED`,
`APP_23D_R3B_R3_HV05_HUMAN_NAVIGATION_VALIDATED`,
`APP_23D_R3B_R3_HV05_READY_FOR_HUMAN_PREVIEW_CLICK`,
`APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED`,
`APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED`.

### Confirmed (read-only)

- `APP_23D_R3B_R3_HV05_ZERO_OWNER_WRITE_VALIDATED` — zero reconstructions, 172 transactions, 14 evidence rows,
  52 assets, 0 FX, 53 migrations; JHSF3/SAPR4 untouched.
- Frontend build identity **validated** and match `MATCH`; trace bridge **active**; session and window identified.
- Provenance `--scope=all` **exit 0**; `/ready` 53/53; stable installer intact.

### Failure verdicts — none triggered

`…TRANSFER_FILTER_NOT_SELECTED`, `…TRANSFER_DETAIL_NOT_OPENED`, `…TRANSFER_ROUTE_MOUNT_FAILURE`,
`…TRANSFER_DETAIL_LOAD_FAILURE`, `…PREVIEW_VIEW_MOUNT_FAILURE`, `…FRONTEND_BUILD_MISMATCH`,
`…TRACE_BRIDGE_FAILURE` — all unreachable because the chain stops at the first navigation step.

### The honest sentence

> The instrumentation is no longer the suspect. It works, it identifies itself, and it says exactly where the app
> is: `/today`.
>
> The evidence screen has still never been opened in a recorded session. That is the only remaining fact between
> this phase and the first real financial write.

---

## AE. Next Manual Step

No new navigation phase. The walk has to happen in the installed app (`0.4.0+94f0dcc6d399`, running):

1. **Carteira** (bottom/side nav).
2. **Rentabilidade** tab → expect `PERFORMANCE_ROUTE_MOUNTED`.
3. **Ver pendências históricas** → `EVIDENCE_WORKBENCH_ROUTE_MOUNTED`.
4. Filter **Transferências** → `EVIDENCE_WORKBENCH_FILTER_SELECTED category=TRANSFERS`.
5. **ITSA4 → Ver detalhes da transferência** → `TRANSFER_EVIDENCE_ROUTE_MOUNTED` → `…DETAIL_LOADED` →
   `TRANSFER_COST_PREVIEW_VIEW_MOUNTED` → `PREVIEW_UI_RENDERED`.
6. **Stop** — do not click preview.

Then re-run `npx tsx scripts/verify-hv04-navigation-trace.ts` (expect **exit 0**). The in-app
**Diagnóstico da prévia** panel shows the same stages live, including `Build match` and `Trace local: ativo`.

After HV05 passes, the only remaining human step is the preview click itself, followed by
`npx tsx scripts/verify-hv02-trace.ts`.
