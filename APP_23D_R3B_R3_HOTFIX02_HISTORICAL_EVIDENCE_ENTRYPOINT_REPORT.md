# PROJECT ATLAS — APP-23D-R3B-R3-HOTFIX-02

# HISTORICAL EVIDENCE ENTRYPOINT DISCOVERABILITY — ZERO-WRITE UX FIX

- **Phase:** `APP-23D-R3B-R3-HOTFIX-02`
- **Mode:** UI discoverability only. **Zero financial writes. Zero backend changes.**
- **Owner DB:** `atlas_local` @ 5434 — `transfer_cost_reconstructions = 0` before and after
- **Build installed:** `0.4.0+90f3ec0ac2d3` (commit `90f3ec0ac2d34e5be7e3b630c72dcb7fb44d33c3`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Executed at:** `2026-11-26T13:45–14:20-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_DISCOVERABILITY_FIXED`
- `APP_23D_R3B_R3_HOTFIX02_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R3_HOTFIX02_BUILD_PROVENANCE_VALIDATED`
- `APP_23D_R3B_R3_HOTFIX02_READY_FOR_HUMAN_RETEST`

`APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED` requires the visual human confirmation and is **not**
claimed.

No failure code was triggered (`UNAUTHORIZED_OWNER_WRITE`, `FINANCIAL_SCOPE_VIOLATION`,
`EXISTING_ENTRYPOINT_REGRESSION`).

---

## A. Executive Summary

Three consecutive certification attempts ended with `HUMAN_CONFIRMATION_NOT_FOUND`. The audit evidence was
unambiguous: no `evidence-gaps`, no `transfer-evidence`, no `preview`, no `confirm` — the flow was never entered,
even with the app open for hours.

The only path to the R3A workbench lived **inside a collapsed disclosure** (`Por que esta rentabilidade é
parcial?`), and that disclosure renders its children only when opened. A reviewer who does not know the path
cannot find it, and nothing on the Rentabilidade screen indicates it exists.

**This phase makes the path visible, without making the financial action automatic:**

- a new **primary entrypoint card** directly under the TWR/XIRR cards:
  `Pendências históricas` · `Revisar pendências` · **Ver pendências históricas →**
- shown **only when there are real confidence gaps** (derived from `twrConfidenceGaps`, never hardcoded);
- the original link inside the disclosure is **preserved and functional**;
- **both** entrypoints consume the **same** `evidenceGapHref` value (identical destination);
- the disclosure is **not** auto-expanded, and nothing navigates automatically.

| What changed | Files |
|---|---|
| New presentational entrypoint | `HistoricalEvidenceEntrypoint.tsx` (new, 79 lines) |
| Disclosure content extracted for testability | `ConfidenceGapsDetail.tsx` (new) |
| Wiring + shared href | `PerformanceSection.tsx` (+16/−54) |
| Tests | `app-23d-r3b-r3-hotfix02-evidence-entrypoint.test.tsx` (new, 9 tests) |

**No** domain, server, migration, replay, confidence, tax or persistence file changed. The API bundle hash is
byte-identical to the previous build (`4ed2850a…`), which is independent proof that the backend did not move.

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
```

| Check | Value |
|---|---:|
| `transfer_cost_reconstructions` | **0** |
| reconstruction lots | **0** |
| `transactions` | **172** |
| `cost_basis_evidence` | **14** |
| `assets` | **52** |
| `fx_events` | **0** |
| migrations | **53** |

Zero-write precondition satisfied; the phase proceeded.

## C. Repeated Human Navigation Evidence

Installed runtime session before this phase (`12:16:40` → `16:38:56` local):

| Endpoint | Requests |
|---|---:|
| `GET …/performance/evidence-gaps` | **0** |
| `GET …/performance/transfer-evidence` | **0** |
| `POST …/transfer-evidence/:gapId/preview` | **0** |
| `POST …/transfer-evidence/:gapId/confirm` | **0** |
| dashboard polls (`valuation`, `integration-reviews`, `fiscal/*`, `macro`) | **~82–83 each** |
| transfer-evidence log lines | **3** — all `[_RouterExplorer] Mapped … route` at boot |

The application was healthy and busy; the evidence surface was never reached.

## D. Current Entrypoint (before)

```
Carteira → Rentabilidade
  └─ Card TWR / XIRR
  └─ Disclosure ▸ "Por que esta rentabilidade é parcial?"   ← collapsed by default
        └─ reasons list
        └─ a "Ver pendências históricas"                    ← the only path
```

The disclosure component renders its panel only when expanded, so the link does not exist in the DOM until the
user opens it. There was no visible affordance on the screen.

## E. Discoverability Problem

| Property | Before | Why it matters |
|---|---|---|
| Visible without interaction | **no** | the user must guess that a "why" disclosure hides navigation |
| Label mentions evidence | **no** | the toggle talks about partiality, not about documents |
| Keyboard reachable | yes (but inside a closed panel) | unreachable in practice until expanded |
| Signal that action exists | none | no icon, badge or hint |

This is a pure information-architecture defect — the safety flow was correct and hidden.

## F. UX Decision

| Option | Decision |
|---|---|
| Auto-expand the disclosure | **rejected** (`§17`) — changes the reading rhythm and still buries the action |
| Auto-navigate to the workbench | **rejected** (`§16`) — navigation must remain a human act |
| Add a visible card with an explicit link | **adopted** |
| Move the link out of the disclosure | **rejected** (`§6`) — old path must keep working |
| New workbench implementation | **rejected** (`§8`) — reuse R3A |

The card sits between the metric cards and the disclosure: below the primary numbers, above the explanation —
visible on first paint, not competing with TWR.

## G. New Primary Entrypoint

`HistoricalEvidenceEntrypoint` — pure presentational component (no hooks, no fetching, no mutation):

```tsx
<Card>
  <h4>Pendências históricas</h4>
  <Badge variant="neutral">Revisar pendências</Badge>
  <p>Veja os dados históricos que ainda limitam a confiança desta rentabilidade.</p>
  <a href={evidenceGapHref} data-testid="evidence-entrypoint-primary"
     style={{ minHeight: '44px', … }}>
    Ver pendências históricas
  </a>
</Card>
```

Rendered when `twrConfidenceGaps.length > 0` — i.e. derived from the real confidence payload, never a literal.

## H. Existing Disclosure Preservation

`PerformanceSection` still renders the same `Disclosure` with the same title and `testId`. Its content was
extracted into `ConfidenceGapsDetail` (same markup, same `data-testid`s) so it can be rendered and tested without
opening the disclosure. **No behaviour change**: still collapsed, still expandable, still containing
`Ver pendências históricas`.

Verified: `aria-expanded="false"` on first render; `data-testid="view-evidence-gaps"` present when rendered.

## I. Routing

`evidenceGapsHref(gapTraceId?)` is the single source of the destination:

```
null/undefined → "#/portfolio/evidence-gaps"
"evg_…"        → "#/portfolio/evidence-gaps?gap=evg_…"
```

`PerformanceSection` computes `evidenceGapHref` **once** and passes it to both `HistoricalEvidenceEntrypoint` and
`ConfidenceGapsDetail`. Identity is therefore structural, not coincidental.

`App.tsx` declares exactly **one** `portfolio/evidence-gaps` route (asserted in tests) → no duplicated workbench.

## J. Gap Count Semantics

**No numeric badge is displayed.** The `14 pendências` total lives in the workbench and would require an extra
`GET /performance/evidence-gaps` on the performance screen; the confidence payload carries only the reasons for
the selected period (1M ≠ 1Y), so showing that number as a global count would be misleading. Per `§12`
("if available without additional cost") the count is omitted; the badge reads **"Revisar pendências"**
(`§13` allows this). Documented deliberately rather than approximated.

## K. Accessibility

| Requirement | Implementation |
|---|---|
| Keyboard navigable | native `<a href>` — Tab + Enter, no custom handlers |
| Clear label | visible text `Ver pendências históricas` |
| Role | implicit link role |
| Not colour-only | border + text label + neutral badge |
| Touch target | `min-height: 44px` |
| Screen reader | text content only; no `aria-hidden`, no `tabindex="-1"` |
| Never a financial action | no confirm/acknowledgement controls in this component |

## L. Layout

Flex row with `flexWrap: 'wrap'` and `minWidth: 0` on the text block: on narrow viewports the link wraps below the
copy instead of overflowing. Same `Card` primitive and tokens as the rest of the section; no fixed widths, no
horizontal scroll.

## M. No Financial Semantic Change

TWR values, confidence status, reasons, XIRR unavailability, benchmark handling and the series chart are untouched.
The only new state is a checkbox-free anchor. `tests/app/app-23d-r3-confidence-ui.test.tsx` (4/4) still passes
unchanged.

## N. No Backend Change

`git diff` for this phase touches only `apps/atlas-app/src/features/portfolio/components/**` and one app test.
Independent proof: the packaged API bundle is byte-identical to the previous build —
`4ed2850a2b1f0891ef1e66feaaf7799e34ac6fb63563b915753c04fcea8953cf`.

---

## O. Test — Partial State (§27)

`shows a visible entrypoint when TWR confidence is PARTIAL` — asserts `evidence-entrypoint`,
`evidence-entrypoint-primary`, `Pendências históricas`, `Ver pendências históricas`, `Revisar pendências` and the
microcopy. ✅

UNAVAILABLE with gaps also renders it (`§11`). ✅

## P. Test — Primary Entrypoint (§28)

The rendered anchor carries `href="#/portfolio/evidence-gaps?gap=evg_…"`, i.e. the canonical R3A route. ✅

## Q. Test — Existing Entrypoint (§29)

`keeps the existing disclosure entrypoint working` — the disclosure exists, is collapsed
(`aria-expanded="false"`), and its content (rendered through `ConfidenceGapsDetail`) still contains
`data-testid="view-evidence-gaps"` + the explanatory note. ✅

## R. Test — Same Destination (§30)

`routes both entrypoints to the identical R3A workbench destination` — the primary link's href equals the
disclosure link's href exactly (`#/portfolio/evidence-gaps?gap=evg_3e4ae2299545c8e8`). ✅

Also asserted: `evidenceGapsHref` fallback returns the canonical route without a gap hint.

## S. Test — Keyboard (§33)

The entrypoint is a real `<a href>`, no `tabindex="-1"`, textual label, `min-height:44px`. ✅

Additional tests: no financial confirmation control is rendered (`§18`, `§32`); exactly one
`portfolio/evidence-gaps` route in `App.tsx` and the workbench route keeps `to="/portfolio"` (`back-to-portfolio`)
for sane back navigation (`§34`, `§20`, `§35`). ✅

## T. R3A Regression

`tests/app/app-23d-r3a-workbench.test.tsx` 5/5 PASS. Workbench untouched.

## U. R3 Regression

`tests/app/app-23d-r3-confidence-ui.test.tsx` 4/4 PASS. Confidence semantics untouched.

## V. HOTFIX-01 Regression

`tests/app/app-23d-r3b-r3-hotfix01-confirmation-gate.test.tsx` 31/31 PASS. Confirmation gate untouched.

## W. BUILD-01 Regression

`tests/build/build-provenance.test.ts` **18/18 PASS**; `verify-build-provenance --scope=all` → **exit 0** on the
new artifact (see `AC`).

## X. R15 Regression

`app-23c-r4a-r15-foreign-performance-history-ux` 7/7 and `app-23c-r4a-r15-hotfix01-entrypoint` 3/3 PASS.

## Y. Typecheck

`pnpm typecheck` → **29/29 tasks successful**.

## Z. Architecture

`tests/architecture/dependency-boundaries.test.ts` → **15/15 PASS**. New components import only `@atlas/ui`
tokens and local UI primitives.

## AA. Owner Zero-Write Recheck

After all tests, build and reinstall:

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
transactions 172 · cost_basis_evidence 14 · reconstructions 0 · lots 0
assets 52 · fx_events 0 · migrations 53
```

`APP_23D_R3B_R3_HOTFIX02_UNAUTHORIZED_OWNER_WRITE` — not triggered.

## AB. Pilot Build

`pnpm build:pilot` (clean tree, commit `90f3ec0ac2d3`) — every gate PASS.

| Step | Duration |
|---|---:|
| clean generated package output | 0.1 s |
| prisma generate | 5.3 s |
| build `packages/database` (+ sidecar) | 22.9 s |
| verify workspace provenance | 0.5 s |
| package desktop runtime | 195.0 s |
| tauri build (frontend + NSIS) | 430.5 s |
| write installer provenance | 0.5 s |
| verify installer provenance | 0.3 s |
| **TOTAL** | **655.2 s** |

(Machine was under external CPU load; build times are not a regression signal.)

Built frontend contains the new marker (`dist/assets/index-2YPheIvQ.js` → `evidence-entrypoint-primary`).

## AC. Provenance Gate

`npx tsx scripts/verify-build-provenance.ts --scope=all` → **exit 0**.

| Scope | Result |
|---|---|
| workspace | source/output fingerprints + Prisma schema PASS |
| packaged | commit, migrations 53, API bundle, package chain, buildId PASS |
| installer | `c6c29902…`, runtime manifest `6c2b2150…`, frontend `165c0ffb…`, buildId PASS |
| installed | manifest sha, API bundle `4ed2850a…`, buildId, commit, migrations, companion PASS |

## AD. Pilot Reinstall

Silent NSIS `/S` → **exit 0**. Installed manifest: `buildId 0.4.0+90f3ec0ac2d3`, `gitDirty false`,
`schemaExpectedMigrations 53`.

## AE. Runtime Health

| Probe | Result |
|---|---|
| `GET /health` | 200 |
| `GET /ready` | 200, `database: connected`, `migrations { applied: 53, expected: 53, up_to_date }` |
| reconstruction count after startup | **0** |

## AF. Stable Installer Integrity

| Check | Expected | Observed |
|---|---|---|
| `release/0.4.0/Atlas_0.4.0_x64-setup.exe` | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AG. Git Diff

`90f3ec0` — **4 files, +460 / −54**:

| File | Change |
|---|---|
| `…/components/HistoricalEvidenceEntrypoint.tsx` | **new** — visible primary action |
| `…/components/ConfidenceGapsDetail.tsx` | **new** — disclosure content extracted (same markup) |
| `…/components/PerformanceSection.tsx` | render primary entrypoint; shared `evidenceGapHref` |
| `tests/app/app-23d-r3b-r3-hotfix02-evidence-entrypoint.test.tsx` | **new** — 9 tests |

No `apps/api`, `packages/*`, migration, schema or engine file.

## AH. Commit

`90f3ec0ac2d34e5be7e3b630c72dcb7fb44d33c3`

## AI. Push

**`NOT_EXECUTED`.**

---

## AJ. Human Retest

The point of this phase is that the next instruction set should not require memory:

1. Open Atlas (`0.4.0+90f3ec0ac2d3`, already running).
2. **Carteira → Rentabilidade**.
3. **Do not expand** `Por que esta rentabilidade é parcial?`.
4. The card **Pendências históricas · Revisar pendências · Ver pendências históricas** is visible.
5. Click it → the R3A workbench opens (`#/portfolio/evidence-gaps?gap=…`).
6. Filter **Transferências** → open **ITSA4** → **Ver detalhes da transferência**.
7. Click **Pré-visualizar reconstrução**.
8. Stop here if only validating discoverability (no acknowledgement needed).

Success signal: an authenticated `POST …/transfer-evidence/:gapId/preview` appears in
`%LOCALAPPDATA%\Atlas\api.log`.

Continuing to the write remains optional and manual (`§49`): acknowledgement → confirm → second modal → receipt,
then `npx tsx scripts/r3b-r3a-postwrite-gate.ts` (expect `0`) → run the R3A-R2 certification.

## AK. Final Verdict

> ### `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_DISCOVERABILITY_FIXED`
> ### `APP_23D_R3B_R3_HOTFIX02_ZERO_OWNER_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3_HOTFIX02_BUILD_PROVENANCE_VALIDATED`
> ### `APP_23D_R3B_R3_HOTFIX02_READY_FOR_HUMAN_RETEST`

Not claimed: `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED` — it requires the human to see and use the
entrypoint.

### Failure codes — none triggered

`APP_23D_R3B_R3_HOTFIX02_UNAUTHORIZED_OWNER_WRITE`,
`APP_23D_R3B_R3_HOTFIX02_FINANCIAL_SCOPE_VIOLATION`,
`APP_23D_R3B_R3_HOTFIX02_EXISTING_ENTRYPOINT_REGRESSION`.

### Note on the tax suite (transparency)

During `pnpm test:tax-engine` the pre-existing fuzz budget test
`annual-tax-reporting-fuzz.test.ts` failed its own wall-clock assertion (`expected 55836 to be less than 45000`).
It passes in isolation (11.6 s) and the **full suite passes 829/829 with `--maxWorkers=4`** — i.e. it is CPU
oversubscription from 79 heavy fuzz files in parallel, on a machine also running unrelated workloads. No tax file
was touched by this phase and no test was modified.

### The honest sentence

> The safety flow was never wrong; it was **unfindable**.
>
> Now the way in is on the screen, in words, above the fold — and the financial act still requires a deliberate
> human sequence, exactly as before.

---

## Appendix — Commands (all read-only except the build/install)

| Purpose | Command |
|---|---|
| Owner gate (start/end) | `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → exit 2 |
| New tests | `npx vitest run --config vitest.app.config.ts …hotfix02…` (9) |
| App regressions | 68 tests across 9 files |
| UI view-models | 11 tests |
| Build provenance | 18 tests |
| Architecture | 15 tests |
| DB persistence | 5 tests (`atlas_test`) |
| API confirm | 3 tests (`atlas_test`) |
| Tax | `--maxWorkers=4` → 829/829 |
| Typecheck | `pnpm typecheck` (29/29) |
| Build | `pnpm build:pilot` (655.2 s, all gates PASS) |
| Install | `Atlas_0.4.0_x64-setup.exe /S` → 0 |
| Provenance | `--scope=all` → exit 0 |
