# PROJECT ATLAS — APP-20E TECHNICAL AUDIT & HOMOLOGATION REPORT

## 0.3.0 ANNUAL IRPF SUPPORT REPORT — DETERMINISTIC TAX READ MODEL & DESKTOP INTEGRATION

**Date:** 2026-11-16  
**Status:** `APP_20E_IRPF_SUPPORT_READY`  
**Branch:** `feature/0.3.0-reporting-expansion`  
**Product Version:** `0.2.0` (frozen; no bump until release phase)  
**Database Schema:** 50 migrations intact (`NO_SCHEMA_CHANGE`)  
**Network / Push:** `NOT_EXECUTED` (Strictly local commits only)

---

## 1. Executive Summary

In phase **APP-20E**, Project Atlas integrated the authoritative annual IRPF support engine (`buildAnnualTaxReportingPackage` in `@atlas/tax-engine` and `GetAnnualTaxReportingPackageUseCase` in `@atlas/api`) directly into the Desktop Application (`@atlas/app`) under the Fiscal tab (`/fiscal`).

The report is officially titled:
> **Relatório de Apoio ao IRPF** (ou *Documento de Suporte e Conferência IRPF*)

### Critical Non-Negotiable Invariants:
1. **No Tax Authority Claims:** Never presents itself as an official tax return or direct filing with Receita Federal. An explicit legal disclaimer is prominently displayed.
2. **Reutilização Integral do Motor Fiscais Determinístico:** Zero new tax calculations, zero reclassifications on UI, and zero new migrations.
3. **Historical Acquisition Cost (Zero Float / Zero Current Quote):** All "Bens e Direitos" values represent historical acquisition costs derived strictly from ledger replay (ADR-038/ADR-041), never fluctuating market quotes.
4. **Explicit Completeness Transparency (`COMPLETE` vs `PARTIAL`):** If historical gaps or unconfirmed cost basis exist (e.g. pre-2020 holdings without documented purchase price), the report visibly surfaces a warning banner and flags pending items.
5. **No Zero Cost Fabrication:** Unknown acquisition cost is never presented as `R$ 0,00`.

---

## 2. Architecture & Gate Verification

### Gate A: Baseline Audit
- Branch: `feature/0.3.0-reporting-expansion`
- Head: `c55fc6c` (`feat(export): integrate multi-sheet workbook in desktop`)
- Migrations: 50 intact (`NO_SCHEMA_CHANGE`)
- Product Version: `0.2.0` intact across all packages.

### Gate B & C: Discovery & API Reuse
- The API already provides authoritative endpoints in `FiscalController`:
  - `GET /api/v1/fiscal/annual/:calendarYear/reporting`: Returns the complete package (`AnnualTaxReportingReadModel`).
  - `GET /api/v1/fiscal/annual/:calendarYear/reporting/export`: Streams CSV support document.
- Zero endpoint duplication. Reused existing secure, audited, and isolated application use cases.

### Gate D: Year Validation & Semantics
- Validated via `AnnualTaxReportingParamSchema` (integer between 1900 and 2100).
- Rejects non-integers, strings, and out-of-range years with HTTP 400 (`VALIDATION.INVALID_INPUT`).

### Gate E, F, G, H: Read Model Structure & Categories
- **Bens e Direitos:** Closing quantity at 31/12, historical cost basis, official Receita codes (e.g., Code 31 for Ações).
- **Rendimentos Isentos:** Dividends, FII earnings (when exempt).
- **Rendimentos Exclusivos:** JCP (with canonical 15% withholding), taxable income.
- **Renda Variável Mensal:** Monthly taxable base, day trade vs swing trade, 6015 DARF obligations.

### Gate L: Authorization & Anti-Enumeration
- Scoped strictly to authenticated principal (`taxSubjectId = principal.userId`).
- Cross-tenant data leakage is structurally impossible; foreign accesses return standard 404/empty scopes.

### Gate N & O: Desktop UI Integration
- Added `AnnualIrpfSupportReport.tsx` component in `apps/atlas-app/src/features/fiscal/components/`.
- Integrated into `TaxRoute.tsx` under the `annual` tab.
- Includes:
  - Header with title and status badge (`Pronto para Declaração` vs `Incompleto / Pendente`).
  - Canonical year selector (2023 to 2027).
  - Prominent legal disclaimer.
  - Partial data warning banner.
  - Section filtering pills (`Todas as Seções`, `Bens e Direitos`, `Rendimentos Isentos`, `Tributação Exclusiva`, `Renda Variável`).
  - Clean accounting-grade table layout with responsive scrolling and accessible semantic HTML.

---

## 3. Test Suites & Verification

1. **Tax Engine Regression:**
   - `tests/tax-engine/annual-tax-reporting-fixtures.test.ts`: **27/27 PASS**
2. **UI View Model Unit Tests:**
   - `tests/ui/annual-tax-reporting.view-model.test.ts`: **4/4 PASS**
3. **API Integration Tests (APP-20E):**
   - `tests/api/app-20e-irpf-support-report.test.ts`: **4/4 PASS** (Auth 401, Invalid Year 400, Empty 200, Isolation 200)
4. **Desktop UX Component Tests (APP-20E):**
   - `tests/app/app-20e-irpf-support-report.test.tsx`: **3/3 PASS** (Disclaimer, COMPLETE badge, PARTIAL banner, Loading skeleton, Error state)
5. **APP-20D Excel Export Regression:**
   - `tests/api/app-20d-multi-sheet-export-api.test.ts`: **3/3 PASS** (Posições, Proventos, Movimentações multi-sheet binary integrity)
6. **Desktop Production Build:**
   - `pnpm --filter @atlas/app build`: `tsc --noEmit && vite build` built cleanly in 14.78s with 0 errors.

---

## 4. Official Gate Verdict

```text
APP_20E_IRPF_SUPPORT_READY
```
