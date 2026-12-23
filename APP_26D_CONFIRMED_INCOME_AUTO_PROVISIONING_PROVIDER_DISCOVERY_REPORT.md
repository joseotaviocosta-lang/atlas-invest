# PROJECT ATLAS — APP-26D: CONFIRMED INCOME AUTO-PROVISIONING — PROVIDER DISCOVERY & CONTRACT REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26D — Confirmed Income Auto-Provisioning (Discovery + Provider Contract + Reference Model)`  
**Mode:** `READ-ONLY DISCOVERY` (`0` live provider calls, `0` web lookups, `0` DB writes, `0` migrations, `0` production code changes)  
**Final Status:** **`APP_26D_PROVIDER_SELECTION_REQUIRES_EXTERNAL_RESEARCH`** (Architecture, cross-source identity, reconciliation, safety guards, and dry-run contracts are 100% defined and test-proven; concrete vendor selection requires external API/licensing/rate-limit verification in `APP-26D-R0` before `APP-26D-R1`)  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26D` designed the complete provider-agnostic architecture, cross-source identity contract, entitlement replay integration, fail-closed conflict/safety guardrails, and pure reference reconciliation model for **Confirmed Income Auto-Provisioning** — strictly automating **confirmed corporate income evidence** (never historical extrapolation or yield estimation), with **zero duplication** of the existing `291` canonical BRL events and **zero Owner DB mutations**.

Key architectural decisions:
1. **Selected Architecture (`Option B`):** **Provider Observations (`income_event_observations`) -> Cross-Source Reconciliation Layer -> Append-Only `income_event_revisions`**, tracked by **`income_provider_sync_runs`** (proposed for future **Migration #65**, NOT created in this discovery).
2. **Two-Layer Source Strategy:** Combine a **universal confirmed corporate-event feed** (primary B3/CVM official or vetted commercial secondary) with **Atlas historical portfolio entitlement replay** (`resolveHistoricalEligibleQuantity` at `recordDate`), coexisting with and reconciling against **broker-specific custody statements (XP)** and **manual official B3 files**.
3. **Pure Reference Model Validated:** [app-26d-income-provider-reference-model.ts](file:///c:/Projetos/atlas-invest/scripts/app-26d-income-provider-reference-model.ts) proved all **16 reference scenarios (Cases A–P)** and ran a live read-only dry-run against the actual **291 canonical events** in `atlas_local` (`matched = 1`, `newEvents = 1` on unknown-cost `FESA4`, `conflicts = 1` fail-closed, `unresolved = 1` on `SNAG13`, `projectedReceivableDelta = R\$ 150,00`).
4. **Honest External Verification Gate:** Because official B3 commercial API licensing, CVM structured corporate-action coverage, and commercial market-data SLAs/rate limits cannot be verified offline, this phase emits **`APP_26D_PROVIDER_SELECTION_REQUIRES_EXTERNAL_RESEARCH`** and recommends **`APP-26D-R0 — Provider External Research & Selection`** before live adapter implementation (`APP-26D-R1`).

---

## B. Product Goal

Automatically discover and provision **only officially confirmed** Brazilian (`BRL`) corporate income events (`DIVIDEND`, `JCP`, `FII_INCOME`) for assets the investor actually held on the entitlement date (`Data COM`), feeding `receivableBalance` and `/proventos` seamlessly without duplicating manual/B3/XP events and without fabricating estimated future income.

---

## C–E. Canonical Baseline, Existing Income Architecture & 291-Event Dataset

Verified read-only on `127.0.0.1:5434/atlas_local` (`PostgreSQL 18.6`, `C:/Users/joseo/AppData/Local/Atlas/pg_data`):
- `transactions = 193` (identical hash pre/post), `migrations = 64`, `income_event_revisions = 291` (`266` received `PAID`, `25` provisioned: `20 PAYABLE` + `5 ENTITLED` `paymentDate = null`), `FESA4 = 600`, `12/12` closed assets, `CRM` USD excluded.
- Current canonical receivable (`asOf 2026-11-30`): **`R\$ 1.609,01`** (`25` events).
- Existing dashboard `/proventos`: **`A — CLEAR_AND_READY`** (untouched in this phase).

---

## F–G. Scope & Non-Goals

- **Scope:** Source class discovery, capability matrix, source authority hierarchy, provider-agnostic adapter & observation contracts, cross-source identity & reconciliation rules, dry-run & safety guard contracts, pure reference model + 16-case test suite, read-only Owner DB audit, 7 JSON artifacts + log.
- **Non-Goals:** Zero live provider calls, zero web scraping, zero SDK/credentials, zero DB migrations or writes, zero production code edits, zero `/proventos` UI changes.

---

## H. Confirmed vs Estimated Income

- **Confirmed (`IN SCOPE`):** Officially declared corporate income event with authoritative provenance AND proven investor entitlement (`eligibleQuantity > 0` at `recordDate`).
- **Estimated (`OUT OF SCOPE`):** Historical monthly averages, recurring FII expectations ("MXRF11 paid last month so next month is expected"), or analyst yield forecasts are strictly prohibited.

---

## I–K. Provider Requirements, Candidate Source Classes & Comparison Matrix

Full machine-readable matrix: [app-26d-provider-options.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-provider-options.json).

| Source Class | Authority Tier | Universal Discovery | Entitlement | Revisions/Cancellations | Auth / Licensing | Verification Status |
|---|---:|---|---|---|---|---|
| **A. Official B3 Primary** (B3 API / Área do Investidor) | `100` | High (all B3 equities/FIIs) | Account API or Atlas replay | Authoritative | Institutional/commercial license | `REQUIRES_EXTERNAL_VERIFICATION` |
| **B. Official Issuer / CVM** (IPE / Aviso aos Acionistas) | `90` | High (legal filings) | Atlas replay only | Official notices (often unstructured PDF) | Public endpoint | `REQUIRES_EXTERNAL_VERIFICATION` |
| **C. Official Broker Account** (XP / Open Finance) | `80` | Low (single broker only) | Account-specific custody | Snapshot-based | OAuth + explicit user consent | `REQUIRES_EXTERNAL_VERIFICATION` |
| **D. Commercial Market-Data** (Brapi / Refinitiv / StatusInvest) | `50` | High (structured JSON) | Atlas replay only | Varies by vendor | API key + rate limits + commercial license | `REQUIRES_EXTERNAL_VERIFICATION` |
| **E. User-Imported Official Files** (B3 XLSX / XP PDF) | `100`/`80` | Manual upload | Exact source + replay | Manual re-import | Local file (0 credentials) | `VERIFIED_IN_PRODUCTION` |

---

## L–N. Preferred Source Strategy, Source Hierarchy & Generic vs Account-Specific Sources

- **Preferred Strategy (Two-Layer):**
  1. **Universal Confirmed Corporate-Event Feed** (B3 Primary or vetted CVM/Commercial structured feed) supplies universal per-unit corporate income facts (`ticker`, `incomeType`, `declaredDate`, `recordDate`, `exDate`, `paymentDate`, `amountPerUnit`, `status`).
  2. **Atlas Historical Portfolio Replay** computes `eligibleQuantity` at `recordDate` across ALL brokers/accounts, independent of any single brokerage.
  3. **Broker-Specific Sources (XP / Open Finance)** serve as high-authority reconciliation evidence (`tier 80`) rather than the sole discovery mechanism, preserving multi-broker scalability.
- **Explicit Source Authority Hierarchy:** `OFFICIAL_B3_PRIMARY (100)` > `OFFICIAL_ISSUER_CVM (90)` > `OFFICIAL_BROKER_ACCOUNT (80)` > `COMMERCIAL_MARKET_DATA (50)` > `USER_MANUAL (30)`.

---

## O–V. Canonical Event Mapping, Cross-Source Identity, Matching, Revisions, Conflicts & Asset Resolution

Full contract: [app-26d-cross-source-identity-contract.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-cross-source-identity-contract.json).
- **No Second Canonical Domain:** All reconciled provider events project into `income_event_revisions`. Vendor IDs (`providerEventId`) are stored in `provenance` — never as the sole canonical key.
- **Payment Date Is Not Sole Key:** Matching evaluates `(assetId, incomeType, currency)` + `recordDate` / `paymentDate` / `amountPerUnit` / `grossAmount` so date shifts and amount corrections still resolve to the same `identityKey`.
- **9 Fail-Closed Decisions:**
  - `MATCHED_EXISTING_EVENT`: Identical to existing canonical event -> `NO_CHANGE` (`0` new revisions; prevents polling bloat!).
  - `NEW_CONFIRMED_EVENT`: No existing match + proven positive historical entitlement -> eligible for revision 1.
  - `ANNOUNCED_ONLY`: No holding at `recordDate` -> not provisioned (`receivableDelta = 0`).
  - `REVISION_REQUIRED`: Authoritative (`providerTier >= existingTier`) paymentDate change, amount correction, `PAID` transition, or `CANCELLED` transition -> append `revisionNumber + 1` on same `identityKey`.
  - `AMBIGUOUS_MATCH`: `> 1` plausible existing matches -> fail-closed (`0` auto-write).
  - `SOURCE_CONFLICT`: Lower-authority provider (`providerTier < existingTier`) disagrees with stronger official source -> fail-closed (`0` silent overwrite).
  - `UNRESOLVED_ASSET`: Unknown ticker or subscription receipt (`SNAG13`/`SNAG14`) -> fail-closed (never auto-create asset).
  - `OUT_OF_SCOPE_CURRENCY`: Non-BRL (`USD`) -> excluded from BRL MVP.
  - `REJECTED_INVALID_OBSERVATION`: Negative/zero amount, `paymentDate < recordDate`, date `> 5y` out, or `REIMBURSEMENT`.

---

## W–AA. Historical Eligibility, Unknown Cost, Status Mapping, Unknown Payment Date & Cancellation

- **Historical Eligibility (W):** Strictly replayed via `resolveHistoricalEligibleQuantity` at `recordDate` (Case K proved `FESA4` resolves to `300` on `2025-11-30`, NOT current `600`).
- **Unknown Cost Independence (X):** Case L proved `FESA4` (`totalCost = null`) still provisions accurately when quantity is proven.
- **Status Mapping (Y):** `eligibleQty === 0` -> `ANNOUNCED` (excluded from receivable); `eligibleQty > 0 && paymentDate === null` -> `ENTITLED`; `eligibleQty > 0 && paymentDate !== null` -> `PAYABLE`; paid confirmation -> `PAID`.
- **Unknown Payment Date (Z):** `paymentDate = null` preserved cleanly without fabricating dates (Case J).
- **Cancellation & Correction (AA):** Append-only `status = 'CANCELLED'` revision (Case N) or updated revision (Cases D, E) — never `DELETE` or mutating history.

---

## AB–AF. Provenance, Observation Model, Architectural Options & Selected Architecture

Full contract: [app-26d-provider-contract.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-provider-contract.json).
- **Options Compared:**
  - *Option A (Direct write to `income_event_revisions`):* Rejected — repeated polling bloats canonical revisions and leaks vendor semantics into core domain.
  - ***Option B (Selected): Provider Observations (`income_event_observations`) -> Reconciliation Layer -> Append-Only `income_event_revisions` + `income_provider_sync_runs`:*** Cleanly separates noisy vendor polling from economic state transitions, enables dry-run preview, full auditability, conflict quarantine, and painless vendor replacement.
  - *Option C (Vendor-specific staging tables):* Rejected — couples persistence schema to one vendor.
- **Raw Payload Policy:** Persist normalized observation fields + `rawPayloadHash` (SHA-256) + minimal redacted metadata; avoid storing raw PII/account numbers.

---

## AG–AK. Sync Run Lifecycle, Idempotency, Dry-Run, Projected Receivable Delta & Safety Guards

Full contracts: [app-26d-sync-run-contract.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-sync-run-contract.json), [app-26d-auto-provision-safety-guards.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-auto-provision-safety-guards.json).
- **Lifecycle:** `STARTED` -> `SUCCEEDED` | `PARTIAL` | `FAILED`, recording `fetched`, `matched`, `newEvents`, `revised`, `announcedOnly`, `ambiguous`, `conflicts`, `unresolved`, `skipped`, `rejected`, `errors`.
- **Dry-Run & Anomaly Guard:** Mandatory dry-run computes `projectedReceivableDeltaNet` before any write; triggers `ANOMALY_RECEIVABLE_SPIKE` (default threshold `R\$ 50.000,00`) to halt silent anomalous commits (validated in Case P).
- **Provider Outage Safety:** Provider failures NEVER erase existing provisioned receivables.

---

## AL–AR. Auth/Consent, Secrets, Retry/Rate Limit, Freshness, Dashboard, Coexistence & BRL/USD

- **Auth & Consent (AL–AM):** Any authenticated broker/OAuth source requires explicit user consent; credentials strictly via encrypted secret config (zero secrets in repo).
- **Retry / Rate Limit (AN):** Exponential backoff on `RATE_LIMIT`/`TIMEOUT`, immediate fail-closed on `AUTHENTICATION_ERROR`/`MALFORMED_PAYLOAD`; vendor-specific quotas marked `REQUIRES_EXTERNAL_VERIFICATION`.
- **Freshness & MVP Cadence (AO):** Track `lastSuccessfulSyncAt`, `lastAttemptAt`, `providerFreshness`, `syncStatus`. Recommended MVP cadence: **manual user refresh + daily scheduled background sync** (enabled only after dry-run & HV approval).
- **Dashboard & Coexistence (AP–AQ):** `/proventos` continues reading exclusively from canonical `income_event_revisions` via `@atlas/income-engine` (zero provider-specific UI totals). Manual official files and providers coexist via deterministic cross-source matching.
- **BRL / USD Scope (AR):** BRL MVP only; `CRM` USD remains strictly excluded without FX conversion.

---

## AS–AU. Tests, Owner DB Integrity & External Verification Gaps

- **Tests:** [app-26d-income-provider-discovery.test.ts](file:///c:/Projetos/atlas-invest/tests/api/app-26d-income-provider-discovery.test.ts) — **`4/4` test groups passed** covering all **16 reference cases (A–P)** + live 291-event dry-run integrity.
- **Owner DB Integrity:** [app-26d-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-owner-db-integrity.json) — `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `zeroOwnerDbMutation = true`, `providerCallsExecuted = 0`.
- **External Verification Gaps (`AU`):** Official B3 API commercial licensing/endpoints, CVM structured corporate-event coverage, and commercial market-data SLA/pricing/rate limits all require live external documentation research (`REQUIRES_EXTERNAL_VERIFICATION`).

---

## Required Answers (13/13)

1. **Recommended source strategy?** Two-layer: universal confirmed corporate-event feed (B3/CVM primary or vetted commercial secondary) + Atlas historical portfolio entitlement replay, reconciled with broker/manual official files.
2. **Can one provider alone satisfy corporate-event discovery, entitlement, and payment reconciliation?** **No** — universal feeds lack multi-broker custody quantities, while broker-specific snapshots lack universal multi-broker discovery.
3. **How will provider events match the existing 291 canonical events?** Deterministic cross-source matching on `(assetId, incomeType, currency)` + `recordDate` / `paymentDate` / `amountPerUnit` / `grossAmount`, independent of vendor ID.
4. **How will manual-file + provider duplication be prevented?** Cross-source matching classifies identical observations as `MATCHED_EXISTING_EVENT` (`NO_CHANGE`, `0` new events) and ambiguous matches as `AMBIGUOUS_MATCH` (fail-closed).
5. **How will paymentDate or amount corrections be represented?** Append-only `REVISION_REQUIRED` (`revisionNumber + 1` on the same `identityKey`) when reported by an authoritative source (`providerTier >= existingTier`).
6. **What happens when two official sources disagree?** If a lower-authority source disagrees with a stronger official source, `SOURCE_CONFLICT` halts automatic write (fail-closed; never silently overwrites).
7. **What evidence is required before an event can increase `receivableBalance`?** Authoritative confirmed observation + resolved canonical `AssetId` + proven `eligibleQuantity > 0` from historical portfolio replay at `recordDate` + passing all safety/anomaly guards.
8. **Does a provider observation directly create a canonical revision?** **No** — observations land in the observation/reconciliation layer first and only produce a canonical revision when an actual economic state creation or authoritative change is proven.
9. **Is an observation/staging layer necessary?** **Yes** — prevents repeated polling from bloating `income_event_revisions`, quarantines conflicts/ambiguities, and isolates vendor schemas from the canonical domain.
10. **What sync cadence is recommended for MVP?** Manual refresh + daily scheduled sync (activated only after dry-run & HV sign-off).
11. **Does implementation require Migration #65?** **Yes** — additive migration creating `income_event_observations` and `income_provider_sync_runs` (not created in this discovery).
12. **Is external documentation/research required before provider selection can be finalized?** **Yes** (`REQUIRES_EXTERNAL_VERIFICATION` for B3 API licensing, CVM structured feeds, and commercial vendor SLAs/rate limits).
13. **Is the system ready for a live provider integration phase?** **Contractually YES, vendor-selection NO** — requires **`APP-26D-R0 — Provider External Research & Selection`** first before `APP-26D-R1`.

---

## AV–AX. Implementation Recommendation, Final Verdicts & Next Phase

### Final Verdicts
- `APP_26D_PROVIDER_REQUIREMENTS_DEFINED`
- `APP_26D_CONFIRMED_INCOME_SOURCE_STRATEGY_DEFINED`
- `APP_26D_CROSS_SOURCE_EVENT_IDENTITY_DEFINED`
- `APP_26D_EXISTING_EVENT_DEDUPLICATION_CONTRACT_VALIDATED`
- `APP_26D_PROVIDER_EVENT_REVISION_CONTRACT_VALIDATED`
- `APP_26D_PROVIDER_ENTITLEMENT_CONTRACT_VALIDATED`
- `APP_26D_SOURCE_CONFLICT_FAIL_CLOSED_CONTRACT_VALIDATED`
- `APP_26D_AUTO_PROVISION_SAFETY_GUARDS_DEFINED`
- `APP_26D_SYNC_RUN_CONTRACT_DEFINED`
- `APP_26D_PROVIDER_DRY_RUN_CONTRACT_VALIDATED`
- `APP_26D_MANUAL_IMPORT_PROVIDER_COEXISTENCE_VALIDATED`
- `APP_26D_ZERO_OWNER_DB_MUTATION_VALIDATED`
- `APP_26D_ZERO_LIVE_PROVIDER_CALLS_VALIDATED`
- **`APP_26D_PROVIDER_SELECTION_REQUIRES_EXTERNAL_RESEARCH`**

### Next Phase (`STOP` — Do Not Start Live Integration)
Recommended next phase: **`APP-26D-R0 — Provider External Research & Selection`** (verify official B3/CVM/commercial API docs, licensing, rate limits, and corporate-event coverage externally), followed by **`APP-26D-R1 — Confirmed Income Provider Adapter Foundation`** (Migration #65 `income_event_observations` + `income_provider_sync_runs`, adapter, dry-run only initially).
