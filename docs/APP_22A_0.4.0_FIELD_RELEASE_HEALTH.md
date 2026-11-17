# APP-22A — Atlas 0.4.0 Field Release Health (Observation Only)

> Fase exclusivamente de FIELD HEALTH + MIGRATION OBSERVATION + PRODUCT EVIDENCE.
> Nenhuma feature implementada. Nenhum código de produto alterado. Nenhuma migration criada.
> Nenhum push executado.

- Stable: `0.4.0`
- Date: 2026-11-17
- Prior phase: `APP_21H_STABLE_0_4_0_READY`
- Method: `OBSERVE → MEASURE → TRIAGE → DECIDE` (static/lab verification + doc evidence; live field cohort not yet enrolled)

---

## A. Baseline (GATE A — `0_4_0_RELEASE_IDENTITY_CONFIRMED` with one note)

| Item | Expected | Observed | Result |
|---|---|---|---|
| version | `0.4.0` | `package.json` = `0.4.0` | CONFIRMED |
| executable commit | `2211f224ce38cb1f9c4db9d1fa15303c4504f576` | `git log` = same, msg `chore(release): promote Atlas 0.4.0` | CONFIRMED |
| documentation commit | `d49bb50fd32a39a79fa4f5905d45eb615fca6be4` | actual `d49bb50230378ec7e4d04e27633f16ca2d40d972` (prefix `d49bb50` matches, suffix differs), msg `chore(release): record Atlas 0.4.0 stable release` | NOTE (P4 doc-hash transcription mismatch, not a product defect) |
| tag | `v0.4.0` | present (`git tag --list`) | CONFIRMED |
| tag target | `2211f224ce38cb1f9c4db9d1fa15303c4504f576` | annotated tag object `7ece49e` → commit `2211f224…` (`git cat-file -p v0.4.0`) | CONFIRMED |
| artifact | `release/0.4.0/Atlas_0.4.0_x64-setup.exe` | present | CONFIRMED |
| size | `44.117.123 bytes` | `44.117.123` | CONFIRMED |
| SHA-256 | `5F65368A…C9898` | `Get-FileHash` = identical | CONFIRMED |
| migrations | `51` | 51 dirs, newest `20261116174500_add_asset_fiscal_profiles` | CONFIRMED |
| signing | `UNSIGNED_CONTROLLED_RELEASE` | unchanged | CONFIRMED |
| push | `NOT_EXECUTED` | no push in this phase | CONFIRMED |

Verdict: `0_4_0_RELEASE_IDENTITY_CONFIRMED` (with doc-hash note above tracked as P4).

## B. Cohort (GATE B)

No live field machines enrolled in this environment. Cohort template is ready; enrollment is pending owner action.

| Cohort ID | Machine profile (to record) | Install type | Prior version | Portfolios≈ | Tx≈ | Assets≈ | Status |
|---|---|---|---|---|---|---|---|
| `FIELD-040-001` | Windows + HW/SSD-HDD | fresh install | — | — | — | — | NOT_YET_ENROLLED |
| `FIELD-040-002` | Windows + HW/SSD-HDD | upgrade | 0.3.0 | — | — | — | NOT_YET_ENROLLED |

Privacy: only technical metadata + feedback; never CPF/patrimônio/saldos/full manual CNPJ/tokens/passwords/IRPF content (per §8).

## C. Upgrade 0.3.0 → 0.4.0 (GATE C)

Lab/static evidence: migration chain is strictly additive; `50 → 51` exactly once (manifest `migrationCount: 50` in 0.3.0 RC1 vs `51` in 0.4.0 RC1/final). No live upgrade telemetry yet. Field result: `PENDING_FIELD_DATA`.

## D. Migration 51 Health (GATE §10)

`20261116174500_add_asset_fiscal_profiles/migration.sql`: additive-only `CREATE TABLE asset_fiscal_profiles` + indexes + FKs (`ON DELETE CASCADE`), CHECKs on role/source/tax-length. No `DROP/ALTER` of existing tables, no data rewrite, no lock-prone rewrite. Expected field result: table available, zero Prisma error, zero infinite retry, zero duplicate migration, zero residual lock. Lab result: `PASS_STATIC`.

## E. Data Preservation (GATE §11)

Additive migration cannot rewrite portfolios/transactions/incomes/assets/accounts; FKs only from the new table outward. Backup triple-package (`.sql + .sha256 + .metadata.json`) with `version` + `migrationCount: 51` + checksum supports before/after comparison. Field result: `PENDING_FIELD_DATA`; lab expectation `100% DATA PRESERVATION`.

## F. Fresh Install (GATE D)

Seed path: static catalog `PORTFOLIO_REGULATORY_REGISTRY` (`packages/market-data/src/opportunity-radar/cvm-registry.ts`) → `regulatory-fiscal-seed.service.ts` (`seedFromRegistry`), gated by `sanitize+isValidCnpj`, skips `USER_ENTERED` overrides (`skippedUserOverridesCount`), upserts only `CANONICAL_INTERNAL`. Idempotency covered by tests (double-seed). Expected: 51 migrations, onboarding, regulatory seed, empty state, first fiscal report. Field result: `PENDING_FIELD_DATA`.

## G. Canonical Seed (GATE E)

Lab result: `FIELD_CANONICAL_SEED_PASS (STATIC)` — seed executes, canonical identity unique per `(asset, role, source=null-user)`, zero override overwritten (explicit skip + `source` segregation), zero conflict (findFirst+upsert). Caveat noted: Postgres treats NULL `user_id` as distinct, so canonical dedup relies on app-level `findFirst+upsert`, not the DB constraint — no incident observed; monitor in field.

## H. Fiscal Coverage (GATE F)

Quantitative-only metric per cohort (`covered automatically / total requested`); no real CNPJs stored in this doc. Lab: registry covers CVM_IPE stocks + FNET FIIs + 6 known FII admins (HGLG11/KNRI11/BRCR11/MALL11/IRIM11/KCRE11). Field table pending enrollment.

## I. Override Adoption (GATE G)

To record per cohort: found-pendency / created-override / revoked / re-edited counts. API: `PUT assets/:assetId/fiscal-identities/:role` (Zod-strict, `isValidCnpj`, `userId=principal`), `POST …/:role/revoke` (deletes only caller's `USER_ENTERED`, canonical untouched). Field result: `PENDING_FIELD_DATA`.

## J. Override Usability (GATE H)

Scale: `CLEAR / MINOR_CONFUSION / MAJOR_CONFUSION` (CNPJ understanding, fiscal role, legal name, save, restore-official). Field result: `PENDING_FIELD_DATA`.

## K. Canonical/User Understanding (GATE I)

Contract is explicit in code (`resolveEffectiveFiscalIdentity`: `USER_ENTERED confirmed+user match > CANONICAL_INTERNAL > PROVIDER_ENRICHED > null`; unconfirmed user rows ignored). Any field confusion → record as UX/documentation, no change in APP-22A. Field result: `PENDING_FIELD_DATA`.

## L. FII Behavior (GATE J)

Contract: Bens e Direitos → `FUND/ISSUER`; Rendimentos FII → `PAYING_SOURCE, FUND_ADMINISTRATOR` (never `FUND`) — enforced in `resolveFiscalRolesForContext` + seed. Any real confusion → P2. Field result: `PENDING_FIELD_DATA`.

## M. Tenant Isolation (GATE K)

Repo filters `OR=[{userId:null},{userId:current}]`; without `userId` only canonical; controller never accepts client `userId/taxSubjectId` (`@CurrentPrincipal()` only). Any leak → P0/P1. Lab result: `PASS_STATIC`.

## N. Readiness (GATE L)

Statuses `READY / PARTIAL / REQUIRES_CONFIRMATION / BLOCKED / NO_ACTIVITY`; `MISSING_FISCAL_IDENTITY` → blocked item + `REQUIRES_CONFIRMATION`/`PARTIAL`, CNPJ rendered `Não informado`, no 500. Whether users understand the status → field observation. Field result: `PENDING_FIELD_DATA`.

## O. IRPF PDF Adoption (GATE M)

Desktop `AnnualIrpfSupportReport` (`handlePrint → window.print()`, `irpf-print-button`, print-only CSS) + web parity; no PDF lib (OS print-to-PDF). Adoption scale `HIGH_USE / MEDIUM_USE / LOW_USE` + tried/saved/sent-to-accountant/repeated. Field result: `PENDING_FIELD_DATA`.

## P. PDF Parity (GATE N)

Contract: `read model = UI = printed/PDF` (server-formatted exact decimal strings, no client math). Sanitized-fixture check pending field data. Lab: `PASS_STATIC` (no divergent path found).

## Q. Excel Filter Adoption (GATE O)

Presets: Todo Histórico (default) / Ano Atual / Ano Anterior / Personalizado (`PositionsTable` → API `fromDate&toDate`). Usage counts pending field data.

## R. Positions Snapshot Understanding (GATE P)

Operational question: user understands period filters Proventos+Movimentações but Positions stays current snapshot? Scale `UNDERSTOOD / CONFUSING`. Count of users expecting 31/12 historical position → input to future historical-snapshot decision. Not implemented. Field result: `PENDING_FIELD_DATA`.

## S. Excel Parity (GATE Q)

Controller filters only `incomesRows`/`transactionsRows` by date; `positionsRows` untouched (current valuation snapshot); filename suffix + `Cache-Control: private, no-store`. Unfiltered vs filtered comparison on sanitized datasets pending field data. Lab: `PASS_STATIC`.

## T. Date Edge Cases (GATE R)

DTO enforces `YYYY-MM-DD` + `fromDate<=toDate`. Monitor 01/01, 31/12, empty range, leap year, custom range; any timezone shift → P2. None observed statically. Field result: `PENDING_FIELD_DATA`.

## U. Backup/Restore (GATES S + §31)

`createDatabaseBackup` (pg_dump → SHA-256 + sidecars, `version 0.4.0`, `schemaBaseline/migrationCount 51`); `runRestoreVerificationDrill` (checksum gate, isolated DB, `migrationCount===51`, ledger/audit invariants). Expected `FIELD_RESTORE_51_PASS`. Field drill: `PENDING_FIELD_DATA`; lab `PASS_STATIC`.

## V. Restart Persistence (GATES T + U)

Overrides are DB-persisted (`asset_fiscal_profiles`, `USER_ENTERED` + `user_id`); revoke = `deleteMany` of caller's row, canonical row preserved → restart-safe by construction. Field confirm pending; lab `PASS_STATIC`.

## W. Offline (GATE V)

Local-first: PG `127.0.0.1:5434` + API `127.0.0.1:3001`, Tauri bootstrap, Excel engine pure offline, print local, backup local, `navigator.onLine` only gates sync refetch. Expected `FIELD_OFFLINE_PASS`. Field result: `PENDING_FIELD_DATA`; lab `PASS_STATIC`.

## X. Security (GATE W)

Central masker (`@atlas/logger`: password/token/JWT/CPF/CNPJ/balances/prompts/connection strings → `[REDACTED]`), Rust-side stream sanitizer, frontend diagnostics sanitizer, API logs only `{requestId,method,route,status,duration}`, 5xx generic. No leak found statically. Field log-sample audit pending. Lab: `PASS_STATIC`.

## Y. Performance (GATE X)

| Operation | NVMe | SATA | HDD | Notes |
|---|---|---|---|---|
| Startup | — | — | — | PG spawn + Node bundle dominate; 400ms status poll, 30s caps; pending field timing |
| IRPF load/refresh | — | — | — | server budget ≤15 queries sub-second; client `staleTime` 30s/60s; pending field timing |
| Print preview | — | — | — | pure CSS + `window.print()`; 8-section DOM; pending field timing |
| Excel full/filtered | — | — | — | in-memory `O(pos+inc+tx)`; pending field timing |

## Z. Resource Stability (GATE Y)

Single `node.exe` + single `postgres.exe` + optional news monitor; mutexes prevent duplicates; `shutdown()` kills API, keeps PG (fast relaunch); log rotation 2MB. No leak/zombie found statically. Field result: `PENDING_FIELD_DATA`.

## AA. Incidents

| ID | Cohort | Severity | Area | Symptom | Expected | Observed | Repro | Workaround | Classification | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| — | — | — | — | — | — | — | — | — | — | NO_INCIDENTS_RECORDED |

Note: doc-commit hash transcription mismatch (§A) is P4 documentation noise, not a product incident; no `ATLAS-0.4.0-INC-*` opened.

## AB. New Requests (GATE Z)

| Category | Count | Notes |
|---|---|---|
| BUG / FISCAL / REPORTING / EXCEL / IMPORT / MARKET_DATA / INTEGRATION / UX / DOCUMENTATION | 0 each | No field requests yet; watch-list: wider auto CNPJ coverage, 31/12 historical positions snapshot, extra IRPF exports, B3 direct, new reports, more fundamentals — no priority assumed |

## AC. Fiscal Coverage Gap Matrix (GATE AC)

| Asset Class | Auto Coverage | Manual Needed | Reported Problems |
|---|---|---|---|
| Equities | registry (CVM_IPE) + `PAYING_SOURCE` seed | override path available | none observed |
| FII | `FUND_ADMINISTRATOR`+`PAYING_SOURCE` (6 known admins) | override path available | none observed |
| ETF / BDR / Tesouro | role/model support present; registry coverage partial | override path available | none observed; field quantification pending |

## AD. Feature Adoption (GATE AD)

| Feature | Tried | Repeated | Utility | Problems |
|---|---|---|---|---|
| CNPJ completion / user override / revoke / IRPF PDF / Excel date filter | — | — | — | none observed; pending field data |

## AE. Product Direction Matrix (GATE AE)

No candidate has field evidence yet. No rows emitted (per rule: candidates only with evidence).

## AF. Patch vs Minor (GATE §49)

- PATCH: none (no proven defect/regression).
- NEXT_MINOR: none with sufficient evidence.
- SEPARATE_DISCOVERY: none triggered.
- HOLD: applies — insufficient field evidence for any scope decision.

## AG. Next Release Decision (GATE AF)

`HOLD` — 0.4.0 lab/static health is clean, but live field cohort is empty; no PATCH/MINOR/MAJOR trigger.

## AH. Roadmap

`docs/ROADMAP_POST_0.4.0.md`: `NOT_CREATED` (no evidence-backed candidates; will be created when field data justifies it).

## AI. Remote Status (GATE §56)

- branch: `feature/0.4.0-fiscal-reporting-expansion`
- HEAD: `d49bb50230378ec7e4d04e27633f16ca2d40d972`
- local tag `v0.4.0` → target `2211f224ce38cb1f9c4db9d1fa15303c4504f576`
- origin: `https://github.com/joseotaviocosta-lang/atlas-invest.git`
- ahead/behind: not queried against remote (no network fetch performed; no push executed)

## AJ. Files Changed (GATE AI)

- Added: `docs/APP_22A_0.4.0_FIELD_RELEASE_HEALTH.md` (this file)
- Tracked product diff: `git diff --stat` empty — `FIELD_OBSERVATION_ONLY_NO_PRODUCT_CODE_CHANGE`
- Pre-existing untracked files (`PHASE_5J_*`, `atlas_local_*.sql`, `release/0.1.x`, `hv-fixtures/`) were already present and untouched by this phase.

## AK. Commit

`chore(operations): record Atlas 0.4.0 field release health` — hash recorded after commit.

## AL. Push

`NOT_EXECUTED`

## AM. Final Verdict

`APP_22A_MORE_FIELD_DATA_REQUIRED`

Rationale: release identity confirmed (§A, one P4 hash note), migration 51 additive-safe, fiscal override/tenant/fallback contracts fail-closed, IRPF/Excel/backup/offline/security paths verified statically with zero P0/P1/P2 triggers — but the live field cohort (`FIELD-040-001+`) has no enrolled machines yet, so product-evidence gates (adoption, usability, coverage rate, print quality, parity drills) cannot be closed. Next step: enroll cohort and re-run APP-22A gates; do not create 0.4.1/0.5.0 on current evidence.

---

# R1 — Live Field Cohort (APP-22A-R1, 2026-11-17)

Continuation of `APP_22A_MORE_FIELD_DATA_REQUIRED`. Method: `ENROLL → OBSERVE → MEASURE → RECORD → DECIDE`.
Operational commit APP-22A: `56dc9826bd639df3994eee3934d2fdedb0654259`. No product code changed in R1.

## R1-A. Baseline recheck — `FIELD_BASELINE_CONFIRMED`
- `package.json` version `0.4.0`; tag `v0.4.0` → `2211f224…`; artifact `44.117.123 bytes`, SHA-256 identical to baseline.
- 51 migration dirs, newest `20261116174500_add_asset_fiscal_profiles`.
- Drift check `git diff 2211f224 → HEAD` excluding `docs/`: **empty** — zero product-code changes after stable (only docs: 22A health record, release notes/record, manifest).
- P4 note preserved (§38): previously quoted documentation-commit hash `d49bb50fd32…` does not match real `d49bb50230…`; transcription only, not a product incident.

## R1-B. Live cohort — ENROLLMENT ATTEMPTED, NO MACHINES AVAILABLE
| ID | OS | Hardware | Install Type | Previous Version | Approx. Volume | Status |
|---|---|---|---|---|---|---|
| `FIELD-040-001` (fresh 0.4.0) | — | — | — | — | — | NOT_ENROLLED — no machine available |
| `FIELD-040-002` (upgrade 0.3.0→0.4.0) | — | — | — | — | — | NOT_ENROLLED — no machine available |

Real environment observation (this operator machine, metadata only, no PII/values): Windows; HKLM uninstall entry shows **Atlas `0.1.1`** installed — i.e. no 0.4.0 field install exists here; WebView2 data dir `br.com.atlasinvest.app` present (stale, old-version era). No owner/operator was available to perform install/upgrade/workflows during R1. Per CRITICAL RULE (§4), adoption metrics are **not** filled with fixtures, automated tests, simulations, assumptions, or UI-automation-as-user. Limitation recorded honestly.

## R1-C. Fresh install — `PENDING_FIELD_DATA` (no 0.4.0 installer run observed; local install is 0.1.1)
## R1-D. Upgrade 0.3.0 → 0.4.0 — `PENDING_FIELD_DATA` (highest-value gate; still open)
## R1-E. Migration 51 execution — `PENDING_FIELD_OBSERVATION` (static: additive-only, `50 → 51` exactly once by construction; no retry/lock/Prisma-error path found)
## R1-F. Data preservation — `PENDING_FIELD_DATA` (before/after counts require a real upgrade)
## R1-G. First restart — `PENDING_FIELD_DATA`
## R1-H/I. Canonical coverage — `PENDING_FIELD_DATA` (no identities requested in field; registry covers CVM_IPE stocks + FNET FIIs + 6 known FII admins per static audit)
## R1-J. Missing-identity experience — `PENDING_FIELD_DATA` (`CLEAR/MINOR/MAJOR_CONFUSION` unassessed)
## R1-K. Manual override — `PENDING_FIELD_DATA` (`FIELD_OVERRIDE_PASS` unassessed)
## R1-L. Restart persistence — `PENDING_FIELD_DATA`
## R1-M. Revoke — `PENDING_FIELD_DATA` (`FIELD_REVOKE_PASS` unassessed)
## R1-N. Canonical vs user understanding — `PENDING_FIELD_DATA` (`YES/PARTIALLY/NO` unasked; no inductive prompting performed)
## R1-O. FII real case — `NOT_OBSERVED_IN_FIELD` (no invented PASS)
## R1-P. IRPF readiness — `PENDING_FIELD_DATA` (READY/PARTIAL comprehension unassessed)
## R1-Q. IRPF PDF adoption — `PENDING_FIELD_DATA` (open/print/save/repeat/accountant all NO_DATA, not NO)
## R1-R. PDF field quality — `PENDING_FIELD_DATA`
## R1-S/T. Excel filter adoption & understanding — `PENDING_FIELD_DATA` (no preset used in field; `UNDERSTOOD/CONFUSING` unassessed)
## R1-U. Historical position expectation — `PENDING_FIELD_DATA` (YES/NO unasked; roadmap input absent)
## R1-V. Excel field parity — `PENDING_FIELD_DATA` (static contract holds: only Proventos+Movimentações filtered, Positions snapshot intact)
## R1-W. Date edge observation — `PENDING_FIELD_DATA` (no natural occurrence; no shift observed)
## R1-X. Backup — `PENDING_FIELD_DATA`. Supporting fact: `backups/` in repo contains only old **test** artifacts (`version 0.1.0-rc.1`, `atlas_test`, `schemaBaseline 50`) — engineering, not field evidence.
## R1-Y. Restore — `PENDING_FIELD_DATA` (isolated-drill target `FIELD_RESTORE_51_PASS` still open)
## R1-Z. Offline — `PENDING_FIELD_DATA` (static local-first architecture unchanged)
## R1-AA. Support dependence — `PENDING_FIELD_DATA` (`NO_HELP/MINOR_HELP/MAJOR_HELP` unassessed; no support load generated)
## R1-AB. Performance — `PENDING_FIELD_DATA` (no real timings; no artificial SLA created)
## R1-AC. Resource health — environment note (not a field verdict): `node.exe` + `postgres.exe` processes present (dev/test infra running); no duplicate/zombie assessment possible without a field install. `PENDING_FIELD_DATA`.
## R1-AD. Log sample — `PENDING_FIELD_DATA` (requires real post-usage logs; WebView2 internal logs found under appdata are browser internals, not Atlas logs — not used; bounded secret scan of repo-wide logs timed out and was abandoned rather than risk surfacing values)
## R1-AE. Incidents — `NO_INCIDENTS_RECORDED` (no `ATLAS-0.4.0-INC-*`; P4 transcription note is not a product incident)
## R1-AF. Feature adoption — all `NOT_OBSERVED` (fiscal completeness / override / revoke / PDF / Excel filter)
## R1-AG. Coverage matrix — field columns empty (static registry summary only, unchanged from §AC)
## R1-AH. New requests — zero spontaneous requests recorded (no inductive prompting performed, per §41)
## R1-AI. Historical-position signal — none observed (not confused with IRPF fiscal replay)
## R1-AJ. B3 signal — none observed (not asked inductively)
## R1-AK. Product direction — matrix empty (no field evidence; no rows emitted)
## R1-AL. Patch decision — P0/P1/P2 = 0 observed → `NO_PATCH`
## R1-AM. Next minor decision — `HOLD` (no real usage, no recurrent request, no clear value signal)
## R1-AN. Product code changes — `ZERO` (this phase: docs only; verified via staged paths)
## R1-AO. Documentation — this file updated (`R1 — Live Field Cohort`); no competing document created
## R1-AP. Commit — `chore(operations): record Atlas 0.4.0 live field cohort` (docs-only, no push)
## R1-AQ. Push — `NOT_EXECUTED`
## R1-AR. R1 verdict — `APP_22A_MORE_FIELD_DATA_REQUIRED`

R1 rationale: baseline re-confirmed with zero product drift and zero incidents, but the blocking constraint is unchanged — no real 0.4.0 install, upgrade, or user workflow exists to observe (local machine carries Atlas 0.1.1 only). Fabricating cohort data would violate the critical rule. Cohort enrollment remains the single unblocking action, owned by the operator/owner outside this session.
