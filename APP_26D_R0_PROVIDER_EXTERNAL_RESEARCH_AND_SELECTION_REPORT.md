# PROJECT ATLAS — APP-26D-R0: PROVIDER EXTERNAL RESEARCH & SELECTION REPORT

**Date:** 2026-12-15  
**Phase:** `APP-26D-R0 — Provider External Research & Selection`  
**Mode:** `EXTERNAL RESEARCH + SELECTION ONLY` (`0` authenticated provider calls, `0` DB writes, `0` migrations, `0` production code changes, `0` credentials)  
**Decision Type:** **`HYBRID_SOURCE_STRATEGY_SELECTED`**  
**Final Status:** **`APP_26D_R0_READY_FOR_PROVIDER_ADAPTER_FOUNDATION`**  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26D-R0` conducted live external web research (`2026-12-15`) across all 5 Brazilian corporate-income source classes (`B3 Official`, `CVM Dados Abertos`, `Brazilian Commercial APIs`, `Global Corporate-Action APIs`, and `Open Finance / Brokerage Aggregators`), evaluated **6 concrete candidates** against hard product/licensing gates, and ran deterministic weighted scoring.

### Selected Strategy: `HYBRID_SOURCE_STRATEGY_SELECTED` (Two-Layer Architecture)
1. **Primary Automated Corporate-Event Feed (`Score 82.8 / 100`, Hard Gates: `PASS`):**
   - **`brapi.dev` (Pro Plan — `/api/v2/stocks/dividends` + `/api/v2/fii/dividends` with `includeRaw=true`)**
   - Only researched API delivering native B3 **Stocks + JCP + FIIs** separation (`label`: `DIVIDENDO`, `JCP`, `RENDIMENTO`), **`lastDatePrior` (`Data COM / recordDate`)**, **future confirmed announced events** (when `endDate` is omitted), unadjusted **`rawRate`**, transparent BRL pricing (`~R\$ 139,99/mo`), generous quota (`500,000 req/mo`, up to 20 tickers/call), and published docs explicitly supporting local application caching/persistence.
2. **Entitlement Authority (Layer 2):**
   - **Atlas `PortfolioReplayEngine`** (`resolveHistoricalEligibleQuantity` at `lastDatePrior` / `Data COM`) — preserves multi-broker independence and unknown-cost (`FESA4`) compatibility.
3. **Authoritative Reconciliation & Zero-Cost Fallback:**
   - **Official B3 Movimentação / Proventos a Receber files (`tier 100`)** + **Official XP Consolidated Position (`tier 80`)** + **CVM Dados Abertos (`tier 90`, FII audit)**. Because `brapi.dev` operates at `COMMERCIAL_MARKET_DATA (tier 50)`, it can **NEVER** silently overwrite official B3/XP records (`SOURCE_CONFLICT` fail-closed).
4. **Next Phase (`APP-26D-R1`):**
   - Ready to begin **`APP-26D-R1 — Confirmed Income Provider Adapter Foundation`** with **Migration #65** (`income_event_observations` + `income_provider_sync_runs`) strictly in **`DRY-RUN ONLY`** mode initially against the existing `291` canonical events (`0` auto-write until HV validates dry-run reconciliation).

---

## B. Research Date & Method

- **Access Date:** `2026-12-15` (live web documentation, pricing, API schema, and terms verification).
- **Method:** Primary official documentation prioritized (`developers.b3.com.br`, `dados.cvm.gov.br`, `brapi.dev`, `eodhd.com`, `financialmodelingprep.com`, `twelvedata.com`, `docs.pluggy.ai`); zero authenticated provider calls executed.

---

## C–G. Canonical Baseline, Constraints, Product Requirement & Hard Gates

- **Owner DB (`127.0.0.1:5434/atlas_local`, PostgreSQL 18.6):** Pre == Post (`transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `0` mutations).
- **Architecture Constraint:** `Option B` (`income_event_observations` -> Cross-Source Reconciliation -> append-only `income_event_revisions` + `income_provider_sync_runs`).
- **Hard Gates:** Must deliver **confirmed** (not estimated) future BRL events (`DIVIDEND`, `JCP`, `FII_INCOME`), expose `recordDate` (`Data COM`), and permit local persistence under published terms without requiring an institutional-only contract.

---

## H. Research Sources

Full archived citations (`accessedAt = 2026-12-15`): [app-26d-r0-research-sources.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-research-sources.json).
1. `brapi.dev` (`/api/v2/stocks/dividends`, `/api/v2/fii/dividends`, pricing & caching guidance) — `https://brapi.dev/docs`
2. `B3 for Developers` & `Área do Investidor` APIs — `https://developers.b3.com.br`
3. `CVM Dados Abertos` (CKAN API, `fii-doc-inf_mensal`, `DFIN`) — `https://dados.cvm.gov.br`
4. `EODHD` (`/api/div/*.SA?fmt=json`, All-World Extended pricing & personal license terms) — `https://eodhd.com/financial-apis/api-splits-dividends`
5. `Financial Modeling Prep` & `Twelve Data` (`.SA` / `BVMF` dividends APIs) — `https://site.financialmodelingprep.com/developer/docs`, `https://twelvedata.com`
6. `Pluggy` & `Open Finance Brasil` (Fase 4B Investments / ITP) — `https://docs.pluggy.ai`

---

## I–L. Candidate Source Classes Evaluated

- **B3 Official (`I`):** Highest legal authority (`tier 100`) including `Eventos Provisionados`, **but no public self-service or free tier for individuals** — requires corporate compliance onboarding, signed commercial Market Data/Investor API contract, and explicit CPF consent (`CONTACT_REQUIRED`). Unofficial portal scraping is prohibited/fragile.
- **CVM / Issuer (`J`):** Free open public CKAN API (`tier 90`), excellent for FII monthly report auditing (`fii-doc-inf_mensal` ZIP/CSV), **but lacks a structured real-time future confirmed event feed** for stocks (`DIVIDEND`/`JCP`) + FIIs with `Data COM` + `paymentDate`.
- **Brokerage / Open Finance (`K`):** Pluggy (`tier 80`, Banco Central authorized ITP) provides multi-broker account-specific custody & settled `INTEREST` transactions with explicit user OAuth consent, **but is brokerage-specific (not a universal corporate-event feed with `Data COM`) and requires B2B commercial pricing (`CONTACT_REQUIRED`)**.
- **Commercial Market-Data (`L`):**
  - `brapi.dev`: Native B3 stocks + JCP + FIIs, `lastDatePrior` (`Data COM`), `paymentDate` (including future confirmed), `approvedOn`, `rawRate`, transparent BRL pricing (`~R\$ 139,99/mo` Pro), local caching recommended.
  - `EODHD`: USD `29.99/mo` (`100k calls/day`), personal caching allowed, **but official docs warn `declarationDate` and `paymentDate` are frequently `null` for B3 (`.SA`)**, and lacks native `JCP` vs `DIVIDEND` vs `FII_INCOME` separation.
  - `FMP / Twelve Data`: Paid tiers cover `.SA`/`BVMF`, **but lack native Brazilian `JCP` vs `DIVIDEND` vs `FII_INCOME` typing** and have weaker FII coverage.

---

## M–AC. Capability Matrix, Coverage, Dates, Pricing, Licensing & Authority

Full 6-candidate matrix: [app-26d-r0-provider-matrix.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-matrix.json), [app-26d-r0-provider-licensing.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-licensing.json), [app-26d-r0-provider-api-capabilities.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-api-capabilities.json).

| Candidate | Div/JCP/FII | Future Confirmed | Data COM (`recordDate`) | Corrections | Pricing | Licensing | Hard Gate | Score |
|---|---|---|---|---|---|---|---|---:|
| **`brapi.dev` (Pro)** | **Yes / Yes / Yes** | **Yes** | **Yes (`lastDatePrior`)** | Polling diff | `~R\$ 139,99/mo` (`500k/mo`) | `ALLOWED_BY_PUBLISHED_TERMS` | **PASS** | **82.80** |
| `EODHD` (`.SA`) | Yes / No / Partial | Partial (`paymentDate` often `null`) | Partial | Polling diff | `USD 29.99/mo` (`100k/day`) | `ALLOWED_BY_PUBLISHED_TERMS` | PASS (weak B3) | `62.25` |
| `FMP / Twelve Data` | Yes / No / Partial | Partial | Yes | Polling diff | Paid USD tier | `ALLOWED_BY_PUBLISHED_TERMS` | PASS (weak B3) | `61.50` |
| `B3 Official API` | Yes / Yes / Yes | Yes | Yes | Explicit | `CONTACT_REQUIRED` | `CONTACT_REQUIRED` | **FAIL (Contract)** | `79.50` |
| `CVM Dados Abertos` | No / No / FII ZIP | No | No | Polling diff | `R\$ 0` (Public) | `ALLOWED_BY_PUBLISHED_TERMS` | **FAIL (No Future/COM)** | `56.00` |
| `Pluggy / Open Finance` | Yes / Yes / Yes | No (settled tx) | No | Polling diff | `CONTACT_REQUIRED` | `CONTACT_REQUIRED` | **FAIL (No COM/Contract)** | `55.50` |

- **Source Authority Preserved (`AC`):** `OFFICIAL_B3_PRIMARY (100)` > `OFFICIAL_ISSUER_CVM (90)` > `OFFICIAL_BROKER_ACCOUNT (80)` > `COMMERCIAL_MARKET_DATA (50)` > `USER_MANUAL (30)`. No hierarchy change needed.
- **Vendor Lock-In (`AB`):** LOW — provider-agnostic `IConfirmedIncomeProviderAdapter` + Atlas cross-source identity (`identityKey`) allows swapping `brapi.dev` for an official B3 API later with zero canonical domain rewrite.

---

## AD–AF. Scoring Method, Scores & Hard-Gate Failures

Full scoring artifact: [app-26d-r0-provider-scoring.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-scoring.json).
- Weights: Authority `25%`, Future Confirmed `20%`, Brazil Coverage `15%`, Field Completeness `10%`, Corrections/Cancellations `10%`, Licensing `10%`, Cost `5%`, Rate Limits/Reliability `5%` (sum = `100%`).
- Deterministic scoring verified in `tests/api/app-26d-r0-provider-selection.test.ts`.

---

## AG–AJ. Strategic Architecture Questions

- **Two-Layer Strategy (`AG`):** **CONFIRMED** — `brapi.dev` supplies universal corporate-event evidence, while Atlas `PortfolioReplayEngine` computes exact historical `eligibleQuantity` at `lastDatePrior` (`Data COM`), preserving unknown-cost (`FESA4`) eligibility.
- **Can B3 Alone Satisfy MVP? (`AH`):** **Not via automated API** (no public self-service/personal license; institutional contract required). Official B3 exported files remain our authoritative manual fallback/reconciliation layer (`tier 100`).
- **Can a Commercial Provider Alone Satisfy MVP? (`AI`):** **Only when paired with Atlas historical entitlement replay and official B3/XP reconciliation** (`brapi.dev` provides the universal feed, Atlas proves user entitlement, and B3/XP files outrank `brapi.dev` on conflicts).
- **Is Brokerage Connection Required? (`AJ`):** **No** — Atlas already owns custody replay across brokers. Brokerage/Open Finance integration is optional future reconciliation, not an MVP prerequisite.

---

## AK–AT. Recommended Strategy, Cadence, Raw Policy, Migration #65 & R1 Dry-Run Plan

Full artifacts: [app-26d-r0-provider-selection-decision.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-selection-decision.json), [app-26d-r0-provider-r1-implementation-plan.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-provider-r1-implementation-plan.json).
- **Primary Automated Provider (`AL`):** `brapi.dev` (Pro Plan: `/api/v2/stocks/dividends` + `/api/v2/fii/dividends` with `includeRaw=true`).
- **Fallback Strategy (`AM`):** Existing official B3 XLSX + XP PDF manual importers (zero-cost, `tier 100`/`80`) + CVM Dados Abertos FII audit; `EODHD` as secondary commercial fallback for major equities if needed.
- **Sync Cadence (`AN`):** **1x daily after B3 close + manual on-demand refresh** (`< 1,500 req/month` for a 50-ticker portfolio = `< 0.3%` of Pro quota).
- **Raw Payload Policy (`AO`):** Store normalized observation fields + SHA-256 `rawPayloadHash` in `income_event_observations`; never redistribute raw vendor payloads.
- **Migration #65 (`AR`):** Recommended for `APP-26D-R1` (`income_event_observations` + `income_provider_sync_runs`).
- **R1 Dry-Run Plan (`AS`):** Implement `BrapiIncomeProviderAdapter` + Migration #65 strictly in **`DRY-RUN ONLY`** mode initially; validate overlap/matching against the existing `291` canonical events and inspect projected receivable delta + anomaly guards before authorizing any automatic writes.
- **Security & Secrets (`AT`):** Bearer token stored strictly in encrypted local secret/env config (`BRAPI_API_TOKEN`); zero secrets in Git, logs, or artifacts.

---

## AU–AV. Owner DB Integrity & Open Risks

- **Owner DB Integrity (`AU`):** [app-26d-r0-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26d-r0-owner-db-integrity.json) -> `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `zeroOwnerDbMutation = true`, `authenticatedProviderCalls = 0`.
- **Open Risks (`AV`):**
  1. `brapi.dev` has no native corporate-event UUID -> mitigated by Atlas cross-source identity (`identityKey`) + `AMBIGUOUS_MATCH` fail-closed guard.
  2. `brapi.dev` detects corrections/cancellations via polling diffs -> mitigated by `income_event_observations` diffing + `SOURCE_CONFLICT` protection when official B3/XP (`tier 100`/`80`) already exists.
  3. Paid Pro plan (`~R\$ 139,99/mo`) required for FIIs + `includeRaw=true` -> user must explicitly opt in and provision `BRAPI_API_TOKEN` before live R1 dry-run.

---

## Required Answers (15/15)

1. **Which provider/source strategy is recommended?** **`HYBRID_SOURCE_STRATEGY_SELECTED`** (Two-Layer: `brapi.dev` universal confirmed corporate-event feed + Atlas historical custody replay + official B3/XP reconciliation & fallback).
2. **What is the primary selected source/provider?** **`brapi.dev` (Pro Plan: `/api/v2/stocks/dividends` + `/api/v2/fii/dividends`, `includeRaw=true`)**.
3. **What is the fallback?** Official B3 Movimentação / Proventos a Receber files + XP Consolidated Position (existing zero-cost `APP-26B-R1` pipeline) + CVM Dados Abertos FII audit.
4. **Does the selected source provide future confirmed Dividend/JCP/FII events?** **Yes** (omitting `endDate` returns future announced payouts across `DIVIDENDO`, `JCP`, and `RENDIMENTO`).
5. **Does it provide Data COM / record date?** **Yes** (`lastDatePrior`).
6. **Does it expose stable event identity?** **No native vendor UUID** — Atlas cross-source identity (`identityKey`) serves as canonical identity.
7. **Does it expose corrections/cancellations?** **Via polling diff** (no push webhook); mitigated by `income_event_observations` diffing and higher-authority B3/XP conflict guards.
8. **What are current pricing and rate limits?** Pro Plan `~R\$ 139,99/mo` (`500,000 req/mo`, up to 20 tickers/call); Startup `~R\$ 119,99/mo` (`150,000 req/mo`, stocks only); Free tier has no full dividends access.
9. **Can Atlas legally/contractually persist and display the required data locally under published terms?** **`ALLOWED_BY_PUBLISHED_TERMS`** for personal/local application tracking & caching (no raw data resale/redistribution).
10. **Is user authentication/consent required?** Only user-supplied `BRAPI_API_TOKEN` in local secret config; **no brokerage CPF/OAuth login required**.
11. **Can B3 alone satisfy MVP?** **No via API** (institutional contract required, no personal self-service tier); B3 official files remain authoritative manual fallback.
12. **Is brokerage integration necessary?** **No** — Atlas already computes multi-broker historical eligibility via `PortfolioReplayEngine`.
13. **What sync cadence is recommended?** **1x daily after B3 close + manual on-demand refresh**.
14. **Is Migration #65 still recommended?** **Yes** (`income_event_observations` + `income_provider_sync_runs`).
15. **Is APP-26D-R1 safe to start?** **Yes — in `DRY-RUN ONLY` mode** (`0` automatic canonical writes until human validation approves dry-run reconciliation).

---

## AW–AY. Final Decision, Verdicts & Next Phase

- **Decision:** **`HYBRID_SOURCE_STRATEGY_SELECTED`** (`brapi.dev` Pro + Atlas Replay + Official B3/XP Fallback).
- **Verdicts:**
  - `APP_26D_R0_EXTERNAL_PROVIDER_RESEARCH_COMPLETED`
  - `APP_26D_R0_B3_CAPABILITIES_VERIFIED`
  - `APP_26D_R0_COMMERCIAL_PROVIDER_OPTIONS_VERIFIED`
  - `APP_26D_R0_PROVIDER_LICENSING_REVIEWED`
  - `APP_26D_R0_PROVIDER_SCORING_COMPLETED`
  - `APP_26D_R0_CONFIRMED_INCOME_SOURCE_STRATEGY_SELECTED`
  - `APP_26D_R0_PRIMARY_PROVIDER_SELECTED`
  - `APP_26D_R0_FALLBACK_SOURCE_STRATEGY_DEFINED`
  - `APP_26D_R0_EXISTING_291_EVENT_COMPATIBILITY_VALIDATED`
  - `APP_26D_R0_ZERO_OWNER_DB_MUTATION_VALIDATED`
  - `APP_26D_R0_ZERO_AUTHENTICATED_PROVIDER_CALLS_VALIDATED`
  - **`APP_26D_R0_READY_FOR_PROVIDER_ADAPTER_FOUNDATION`**
- **Next Phase (`STOP`):** Recommend **`APP-26D-R1 — Confirmed Income Provider Adapter Foundation`** (Migration #65 + `BrapiIncomeProviderAdapter` + **`DRY-RUN ONLY`** reconciliation against the 291 canonical events).
