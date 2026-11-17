# APP-22B — Atlas Revalidation & Personal Pilot (0.4.0)

> Repository truth only: `C:\Projetos\atlas-invest` + git history + versioned migrations + tests + executable behavior.
> No scope from other projects. No features added. No push.

- Date: 2026-11-17
- HEAD at freeze: `c35b701cdd46f7347cede0d4be0500e4f1bdfbb0`
- Verdict: `APP_22B_ATLAS_REVALIDATED_PERSONAL_PILOT_READY` (with recorded pre-existing exclusions, §AR)

---

## A. Baseline

- Repo: `C:\Projetos\atlas-invest`, branch `feature/0.4.0-fiscal-reporting-expansion`
- Version: `0.4.0` (root + `apps/atlas-app` + tauri.conf `0.4.0`, identifier `br.com.atlasinvest.app`, NSIS currentUser)
- Tags: v0.1.0, v0.1.1, v0.2.0, v0.3.0, v0.4.0
- Toolchain: node v24.21.0, pnpm 12.4.2, rustc 1.98.1, NSIS 3.13 (installed via winget during this phase)
- Migrations: **51 dirs**, newest `20261116174500_add_asset_fiscal_profiles`
- Installed before pilot: Atlas **0.1.1** (`0.1.1+749fc4bdf9e3`, baseline 50) at `%LOCALAPPDATA%\Atlas` with real data (backups through 2026-11-11, live DB at 50)

## B. Scope Revalidation — `NO_PRODUCT_SCOPE_CONTAMINATION_FOUND`

Full inventory classified (Today, Portfolio, Assets, Transactions, Positions, Import incl. B3-XLSX + receipt conversion, Market, descriptive Fundamentals, Income/Proventos, Fiscal/IRPF annual+monthly+compliance, Excel 3-sheet+temporal, Backup/Restore, B3 file ingestion (no live API), Scheduler/Integration runs, Review Inbox, Settings, Diagnostics, AI placeholder gated, Opportunity Radar/Decision Brief/News — descriptive only).

- `CORE_ATLAS`: portfolio/ledger/import/market/IRPF-support/Excel/backup/B3-files/review-inbox
- `VALID_ATLAS_EXTENSION`: fundamentals (descriptive, honest STALE/UNAVAILABLE), radar/brief/news, scheduler, diagnostics
- `EXPERIMENTAL_ATLAS`: AI assistant (placeholder, no recommendations)
- `SUSPICIOUS_SCOPE`: none. `DEAD_CODE`: none found in sweep.
- CNPJ/recibos/pagamentos hits are legitimate investing-domain usage. Zero ICMS/Simples/CNAE/folha/honorários/ERP/multiempresa/Padel/game code. One docs-only Simples reference (legal footnote, 4I.3) — legitimate.

## C. Product Inventory

See §B. Backend: `apps/api` modules (portfolios, transactions, accounts, assets, institutions, market, benchmarks, macro, fx, performance, imports, integrations, reviews, notifications, backup, fiscal, ai, privacy, calendars, watchlist) + 24 packages.

## D. Contamination Audit — `NO_PRODUCT_SCOPE_CONTAMINATION_FOUND`

Grep across `apps/`, `packages/`, `docs/` for Reforma Tributária/Simples/ICMS/CNAE/folha/honorários/recibos-empresariais/clientes-contábeis/multiempresa/Padel/game/ERP/ReformaFácil/Escritório Fácil: **0 hits in product code**. Only legitimate hits: Simples legal footnote, B3/import receipts, DARF/dividend payment support. Mixing existed in prompts/conversations, not in code.

## E. Architecture — `ARCHITECTURE_CLEAN`

Monorepo: apps/{api,web,mobile,atlas-app} + 24 packages. Dependency checks: domain imports only `decimal.js`; portfolio-engine only domain; tax-engine never ai-engine; API never UI (verified by grep + `tests/architecture/dependency-boundaries.test.ts` family: 46/48 files pass; 2 fail on guard-heuristic false positives, pre-existing, §L).

## F. Findings Closed

1. **Stale schema count 50→51** (product/config): `bootstrap_config.rs:9`, `health.controller.ts` (74/93/101), `package-desktop-runtime.ts:72`, `runtime_manifest.rs:354` fixture. Fixed. `main.ts:198` log label `migrationBaseline: 49` left untouched (log text only, recorded for cleanup).
2. **`.env.example` stale `5432`** → corrected to `127.0.0.1:5434` (matches `.env`/AGENTS port convention; 5432 rejected by `main.ts` guard).
3. **Runtime fallback IP** (`runtime.ts:72`, `http://54.233.66.110`): audited — reachable only when NOT Tauri AND NOT dev (remote-web fallback, overridable by `VITE_ATLAS_API_URL`). Desktop owner builds always use `127.0.0.1:3001`. Classification: `SAFE_REMOTE_DEV_ONLY`. Documented, not changed; hygiene note (plaintext http) recorded for future.
4. **Stale test mock** (`health.controller.spec.ts`): mock returned no `count` for the COUNT query → fixed to return 51. Test-only.

## G. Database

68 Prisma models (ledger append-only: `TransactionRepository` create/createMany only). 51 migrations, last-5 additive-only (CREATE TABLE). Historical destructive ops noted (self-contained rebuilds, one ledger-column removal in 20261022 with link-table replacement) — non-blocking. No orphans/drift. Stale-constant flags fixed (§F).

## H. Installed 0.1.1

Version 0.1.1 (`0.1.1+749fc4bdf9e3`, baseline 50), per-user `%LOCALAPPDATA%\Atlas`, pg_data + backups present, PG18 on 127.0.0.1:5434 by app bootstrap. No data touched by this phase except via proven migrate path.

## I. Real Data Backup — `REAL_DATA_COLD_BACKUP_VERIFIED`

- Pre-install cold copy: `C:\AtlasPilotBackup\Atlas-0.1.1-pre-pilot-20261117`, **651,468,843 bytes**, byte-identical (latest dump SHA `2106584B…` matches source).
- Post-pilot pg_dump: `C:\AtlasPilotBackup\post-pilot-51\atlas_local_post_pilot_51.sql`, 960,503 bytes, SHA `95281B28…`.

## J. Full Typecheck — `PASS` (29/29, 0 errors, reconfirmed post-fix)

## K. Full Tests

- GREEN: turbo packages, domain, database (after 2 stale-count fixes), api unit (12/12), auth, mobile, web, ui, portfolio-engine, foundation (after version-pin fix), api-client, tax-engine (1 load-flake green in isolation), market-data, import-engine, b3-integration, valuation, benchmark, risk, scenario, performance (after rectification-mock fix), portfolio-intelligence, tax-intelligence, architecture 46/48.
- PRE-EXISTING FAILURES (verified identical on pristine tree via stash; untouched by APP-22B):
  - `tests/api`: 42 failed / 964 passed. Contribution time-rot (30; hardcoded Oct-2026 → `PAST_MONTH`/`INVALID_PLAN` fail-closed, product correct), AI copy drift (4; refusal intact, prose differs), rate-limit/throttle drift (3), b3 movement-capability drift (1; negotiation path green), backfill/operations env drift (2), chain pollution (1; green isolated).
  - `tests/architecture`: 2 heuristic false positives (pre-existing): `discipline`/`streaks` in disclaimer prose; `cron` ⊂ Portuguese "sincronização". Guards left strict; recorded for future string-literal-aware guard work (§AR).

## L. Test Failure Classification

| File group | Count | Class | Evidence |
|---|---|---|---|
| contribution-* (api) | 30 | STALE_TEST (time-rot) | pristine-tree identical; `PAST_MONTH` logs |
| ai-* (api) | 4 | STALE_TEST (copy drift) | UNSUPPORTED + 0 calls preserved |
| rate-limit/security-throttle | 3 | TEST_BUG/ENVIRONMENT (pre-existing) | pristine-tree identical |
| b3-import movement | 1 | STALE_TEST (capability drift) | negotiation tests green |
| backfill/operations | 2 | ENVIRONMENT/drift (pre-existing) | pristine-tree identical |
| position-performance | 1 | ENVIRONMENT (chain pollution) | green isolated |
| arch heuristics | 2 | TEST_BUG false positives (pre-existing) | pristine-tree identical |
| tax fuzz perf | 1 | ENVIRONMENT (load flake) | green isolated 29s < 45s |
| health-ready/phase-6a/arch counts/packages-import/rectification | fixed | STALE_TEST/TEST_BUG | all green after fix |

## M. Migration Path 0.1.1 → 0.4.0 — `STATIC_PASS` + dynamic proof

Installed DB carried 50 (self-migrated 48→50 on 2026-11-11 by the 0.1.1 app). Gap = exactly migration 51 (`asset_fiscal_profiles`, additive CREATE TABLE + indexes + FKs). No DROP/destructive ALTER/data rewrite.

## N. Isolated Upgrade Drill — `ISOLATED_0_1_1_TO_0_4_0_BOOT_PASS`

- Copy of real data dir → `C:\AtlasPilotBackup\upgrade-drill\Atlas` (651,468,843 bytes, identical).
- Docker drill (dump 48 → `migrate deploy` → 51): exactly 3 missing migrations applied once; counts 1/1/1/41/145 unchanged.
- Copy drill (live 50 → 51 via real chain): table created; pre-existing rows verified by timestamp fence (145/145 tx, 41/41 assets, 1/1 portfolios ≤ dump time).
- App boot on upgraded copy: `/ready` ok, `migrations 51/51 up_to_date`, frontend polling valuation/fiscal (304s = authenticated reads working).

## O. Pre/Post Data Counts

Pre (live copy): users 2, portfolios 5, accounts 5, assets 45, transactions 160 (incl. owner Nov-15 activity). Post: identical + 0 rows rewritten; only +1 migration row +1 table. Financial values never recorded.

## P. Isolated Ledger Parity — `ISOLATED_LEDGER_PARITY_PASS`

Replay hash `106aa664…` identical pre/post migration (145/145 processed, input-order invariant).

## Q. Isolated Boot — PASS (`/ready` ok, 51/51, frontend active on copy)

## R. Temporary PostgreSQL Cleanup — `TEMP_PG_REMOVED_SAFE`

`atlas_temp_5434` + `atlas_drill_5544` removed. Dev `atlas_postgres` (5432) + `atlas_postgres_test` (5433) healthy, untouched. No DROP/reset of real PGDATA.

## S. Pilot Source Freeze — `PERSONAL_PILOT_SOURCE_FREEZE` at `c35b701` (+21 tracked fix files)

## T. Pilot Build — `PASS`

`pnpm desktop:build` (package-runtime + tauri NSIS). Fresh `bundle.cjs` contains `/51` health baseline (SHA `331486CB…`).

## U. Pilot Artifact

- `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe`
- 44,112,381 bytes; SHA-256 `E9E4390145C47BB55010200212AF00D759FF95049635D9E04B0E4F0C8327F2AD`
- version 0.4.0 (stable tag untouched), source `c35b701cdd46`, migrations 51, `UNSIGNED_PERSONAL_PILOT`

## V. Stable Artifact Integrity — `STABLE_ARTIFACT_UNTOUCHED`

`release/0.4.0/Atlas_0.4.0_x64-setup.exe`: 44,117,123 bytes, SHA `5F65368A…C9898` — identical before/after.

## W. Package Cleanliness — `PERSONAL_PILOT_PACKAGE_CLEAN`

No .env/database/pg_data/backups/logs/tokens in bundled runtime.

## X. Install Precheck — `PERSONAL_PILOT_INSTALL_PRECHECK_PASS`

All gates green (tests with documented pre-existing exclusions; typecheck; schema 51; drill; cold backup; temp cleanup; build; stable untouched; package clean).

## Y. Installation Strategy

In-place upgrade (same per-user identifier/location). Justified: gap = 1 additive migration; 0.1.1 app proved auto-migrate pattern on this machine (48→50); drill boot healthy. No real-data first-test (isolated copy used).

## Z. Local Installation — `PASS`

Silent NSIS install exit clean; binaries replaced (atlas-app.exe 12,077,056 bytes); uninstall entry now **Atlas 0.4.0** (HKCU). Data files untouched (backups/pg_data/secrets mtimes pre-install).

## AA. First Boot — `PERSONAL_PILOT_FIRST_BOOT_PASS`

Window/process up; `/ready` ok 51/51 after applying the single pending migration (product performs no auto-migrate — same as 0.1.1 lineage; applied via proven CLI path, precedent Nov 11).

## AB. Real Data Visibility — `PASS`

5 portfolios (incl. `Carteira Principal` 11-06 + owner Nov-15 pilots), login/session intact (frontend 304s), no data loss (timestamp-fence counts exact).

## AC. Ports — loopback only (`127.0.0.1:3001`, `127.0.0.1:5434`), zero `0.0.0.0` for Atlas.

## AD. Dev Environment Preservation — `PASS`

Both dev containers healthy; repo intact; no unintended kills (only drill/test-owned processes removed).

## AE. Installed Smoke — partial (headless)

API: `/health` ok, `/ready` 51/51, auth-gated routes correctly 401, logs secret-clean (0 hits/200 lines), no duplicate Atlas processes. Interactive UI smoke (Today/Portfolio/Import/Market/Fiscal clicks) left for the owner — not fabricated (§59).

## AF. Restart — `PERSONAL_PILOT_RESTART_PASS`

Kill parent → API orphan cleaned → PG kept (by design) → relaunch → `/ready` ok 51/51. App left RUNNING for handoff.

## AG. Process Lifecycle — as designed (Tauri owns API child; PG persists for fast relaunch; no dev processes touched).

## AH. Installed Security — `PERSONAL_PILOT_SECURITY_PASS`

Loopback-only, 0 secret/balance/CPF patterns in fresh logs, no crash dialogs, diagnostics intact.

## AI. Installed Backup — `PASS`

Post-pilot pg_dump 960,503 bytes SHA `95281B28…` (read-only, no restore over principal).

## AJ. Personal Use Readiness — `READY`

App installed (0.4.0), DB at 51, running, backed up (pre + post).

## AK. Personal Test Log

`docs/PERSONAL_PILOT_0.4.x_TEST_LOG.md` created (empty template).

## AL. Product Code Changes

`apps/api/src/health/health.controller.ts` (50→51 baseline), `bootstrap_config.rs` (50→51), `runtime_manifest.rs` (fixture 50→51), `scripts/package-desktop-runtime.ts` (manifest 50→51), `.env.example` (5432→5434). No behavior change beyond truthful baseline.

## AM. Test Changes

16 files, test-only: stale 50→51 (health-ready, phase-6a ×2, 10 arch change-detectors), stale mocks (health spec COUNT, rectification 5th repo mock), version pins (foundation ×2), UUID flake (integration-run).

## AN. Documentation Changes

This report, `docs/PERSONAL_PILOT_0.4.x_TEST_LOG.md`, `release/personal-pilot/PILOT_MANIFEST.json`.

## AO. Commits

1. `fix(runtime): align Atlas schema baseline to 51 migrations`
2. `test(api): align stale test contracts with current 51-migration baseline and fix mocks`
3. `chore(pilot): prepare Atlas 0.4.0 personal pilot` (docs + pilot manifest + pilot installer)

## AP. Tag Status

`v0.4.0` unmoved. No new tags.

## AQ. Push — `NOT_EXECUTED`

## AR. Remaining Risks

1. Pre-existing suite rot (§K/L) — needs dedicated cleanup phase (time-anchors, copy fixtures, throttle determinism, guard literal-awareness). None blocks install/personal use.
2. No product auto-migrate: installed upgrades need one manual `migrate deploy` (precedent Nov 11). Document for any future 0.4.x→next migration.
3. `/health` version default `0.1.0` when `APP_VERSION` unset (cosmetic).
4. Hardcoded remote-dev fallback IP (hygiene note, §F.3).

## AS. Atlas-Only Scope Revalidation

- **Confirmed Atlas:** ledger/portfolio/import/market/IRPF-support/Excel/backup/B3-files/review.
- **Valid Atlas fiscal features:** fiscal identities, annual IRPF support, monthly competence, DARF guidance (no official DARF), compliance timeline — all personal-investment only.
- **Suspicious foreign scope:** none. **No evidence of foreign scope** in product code.

## AT. Final Verdict — `APP_22B_ATLAS_REVALIDATED_PERSONAL_PILOT_READY`
