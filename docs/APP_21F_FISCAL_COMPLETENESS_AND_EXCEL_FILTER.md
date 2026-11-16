# APP-21F — Fiscal Completeness Management, User-Confirmed Fiscal Identities & Temporal Excel Filtering

**Project:** Project Atlas  
**Branch:** `feature/0.4.0-fiscal-reporting-expansion`  
**Phase:** APP-21F  
**Baseline Version:** `Atlas 0.3.0` (frozen, no version bump)  
**Database Migrations:** 51 migrations (NO new migration 52)  
**Status:** `APP_21F_COMPLETENESS_AND_FILTER_READY`  

---

## 1. Executive Summary

Phase **APP-21F** finalizes the functional feature cycle planned for the `0.4.0` line before entering the Release Candidate stage. It delivers two complementary capabilities approved during the `0.4.0` discovery:

1. **Fiscal Completeness Management:** A user-directed workflow permitting investors to review, confirm, or correct missing or provisional fiscal identities (CNPJ, Razão Social, Entity Role) directly in the Fiscal area.
   - **Canonical Protection:** User overrides (`USER_ENTERED`) are tenant-scoped and never destroy or alter `CANONICAL_INTERNAL` records.
   - **Strict Tenant Isolation:** Overrides created by User A are visible only to User A; User B continues to see canonical records.
   - **Revocation Workflow:** Users can restore official data at any time, instantly reverting to canonical records.
   - **Shared Modulo 11 Validation:** Reusable `isValidCnpj` helper in `@atlas/ui` enforcing identical check-digit validation in frontend and backend.
   - **Desktop UI Integration:** Non-intrusive action buttons ("Corrigir CNPJ" / "Editar Dados Fiscais") embedded directly in `AnnualIrpfSupportReport` without adding top-level navigation tabs.

2. **Temporal Multi-Sheet Excel Export Filtering:** Optional date boundaries (`fromDate`, `toDate`) on `GET /api/v1/portfolios/:portfolioId/export/excel`.
   - **Targeted Filtering:** Applied strictly to historical sheets (`Movimentações` via `tradeDate` and `Proventos` via `date`/`paymentDate`).
   - **Intact Custody Snapshot Invariant:** The `Posições` sheet is **never** historically replayed or recalculated; it remains an authentic snapshot of current custody.
   - **Backward Compatibility:** Default export without query parameters returns 100% of historical records.
   - **Desktop UI Integration:** Period selector (`Tudo (padrão)`, `Ano atual`, `Ano anterior`, `Personalizado`) in `PositionsTable`, preserving the standard `Ctrl+E` keyboard shortcut.

---

## 2. Architecture & Design Implementation

### 2.1 Fiscal Override Application Layer

- **DTOs (`apps/api/src/modules/fiscal/dto/asset-fiscal-override.dto.ts`):**
  - `SaveAssetFiscalOverrideDto`: Zod schema validating 14-digit CNPJ via Modulo 11 check digits, non-empty `legalName` (minimum 2 characters), and optional `notes`.
  - Enums for `AssetFiscalRole` (`ISSUER`, `PAYING_SOURCE`, `ADMINISTRATOR`, `FUND`, `FUND_ADMINISTRATOR`).
- **Use Case (`apps/api/src/application/fiscal/manage-asset-fiscal-override.use-case.ts`):**
  - `saveOverride`: Upserts an `AssetFiscalProfileRecord` with `provenance: 'USER_ENTERED'`, `isUserOverride: true`, and associated `userId`.
  - `revokeOverride`: Deletes the `USER_ENTERED` record for the user, restoring visibility to any canonical profile.
  - `listIdentitiesForAsset`: Resolves active identities with user-override precedence over canonical records.
- **Controller (`apps/api/src/modules/fiscal/fiscal.controller.ts`):**
  - `GET /api/v1/fiscal/assets/:assetId/fiscal-identities`: Lists effective fiscal profiles for an asset under the authenticated user.
  - `PUT /api/v1/fiscal/assets/:assetId/fiscal-identities/:role`: Creates or updates user-confirmed override.
  - `POST /api/v1/fiscal/assets/:assetId/fiscal-identities/:role/revoke`: Revokes user override.

### 2.2 Temporal Excel Export Layer

- **DTO (`apps/api/src/modules/portfolios/dto/export-excel-temporal.dto.ts`):**
  - Validates `fromDate` and `toDate` against civil date format `YYYY-MM-DD`.
  - Custom refine rule enforces `fromDate <= toDate`, rejecting inverted ranges with 400 Bad Request.
- **Valuation Controller (`apps/api/src/modules/portfolios/valuation.controller.ts`):**
  - Receives `@Query() query: ExportExcelTemporalDto`.
  - Applies deterministic string comparisons on `incomesRows` and `transactionsRows`.
  - Leaves `positionsRows` completely untouched.
  - Formats exported filename with temporal period suffix (e.g. `_2025-01-01_a_2025-12-31`).

### 2.3 Desktop UI Integration

- **`FiscalIdentityOverrideModal.tsx`:** Modal with role selector, formatted CNPJ input with live Modulo 11 validation, Razão Social input, notes input, and conditional "Restaurar Oficial" button when an override is active.
- **`AnnualIrpfSupportReport.tsx`:** Embedded "Corrigir CNPJ" / "Editar Dados Fiscais" button on each reporting item with an associated `assetId`. Refetches data on modal save or revocation.
- **`PositionsTable.tsx`:** Period selector with options (`ALL`, `CURRENT_YEAR`, `PREVIOUS_YEAR`, `CUSTOM`). When `CUSTOM` is selected, renders date inputs `export-from-date` and `export-to-date`. Preserves standard `export-excel-button` and `Ctrl+E` shortcut.

---

## 3. Test Suites & Verification Results

All automated tests passed with 100% success rate:

| Test Suite | File | Tests | Result |
| :--- | :--- | :---: | :---: |
| Fiscal API Override & Isolation | `tests/fiscal-api/app-21f-fiscal-completeness.test.ts` | 5 | **PASS** |
| Fiscal API Resolution Baseline | `tests/fiscal-api/app-21d-fiscal-identity-reporting.test.ts` | 6 | **PASS** |
| API Temporal Excel Export | `tests/api/app-21f-temporal-excel-export.test.ts` | 4 | **PASS** |
| API Multi-Sheet Export Baseline | `tests/api/app-20d-multi-sheet-export-api.test.ts` | 3 | **PASS** |
| App Fiscal Completeness UX | `tests/app/app-21f-fiscal-completeness.test.tsx` | 3 | **PASS** |
| App Temporal Excel UX | `tests/app/app-21f-temporal-excel-ux.test.tsx` | 3 | **PASS** |
| App Printable Report & A4 Layout | `tests/app/app-21e-irpf-print-report.test.tsx` | 7 | **PASS** |
| App Global Keyboard Shortcuts | `tests/app/app-20f-keyboard-shortcuts.test.tsx` | 8 | **PASS** |
| App Desktop UX Baseline | `tests/app/app-20d-desktop-ux.test.tsx` | 3 | **PASS** |
| Tax Engine Position Fixtures | `tests/tax-engine/annual-position-fixtures.test.ts` | 25 | **PASS** |
| Desktop App Build | `pnpm --filter @atlas/app build` | - | **PASS (0 errors)** |

---

## 4. Governance & Constraints Check

- **Version Bump:** None. Version remains `0.3.0`.
- **Database Migrations:** None. Migration count remains 51.
- **Push Execution:** Strictly `NOT_EXECUTED`.
- **Invariants Upheld:**
  - `Posições` sheet is never recalculated or temporally filtered.
  - `CANONICAL_INTERNAL` records are immutable against user overrides.
  - Multi-tenant data segregation guarantees User A's overrides never affect User B.
