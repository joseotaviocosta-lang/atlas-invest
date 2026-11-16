# APP-19B: Excel Export Engine, Canonical Data Contract & Offline Service Foundation

## 1. Executive Summary
- **Phase**: `APP-19B` (Minor line `0.2.0` foundation)
- **Status**: `APP_19B_EXCEL_EXPORT_ENGINE_READY`
- **Scope**: Core pure Excel `.xlsx` generation engine, canonical export data contracts, OWASP formula injection protection, decimal precision preservation, and comprehensive test suite.
- **Surface**: `ENGINE_ONLY_NO_USER_SURFACE` (Zero UI buttons, zero API route changes, zero Tauri commands, zero user exposure).
- **Dependencies**: Zero new dependencies added. Utilizes existing `exceljs ^4.4.0` in `@atlas/import-engine`.
- **Database Status**: `NO_SCHEMA_CHANGE` (50 migrations intact, zero alterations).
- **Execution Mode**: 100% offline, in-memory Uint8Array/Buffer generation, zero I/O, zero network, zero stateful side-effects.

---

## 2. Canonical Data Contract Architecture
To satisfy the strict **ONE_SOURCE_OF_TRUTH** rule, the Excel exporter performs **zero financial recalculations**. It consumes pre-computed strings directly derived from `PortfolioReplayEngine` and `ValuationEngine` read models (`PositionValuationReadModel` / `PositionValuationDto`):

```typescript
export interface PortfolioPositionExportRow {
  readonly ticker: string;
  readonly assetName: string | null;
  readonly assetClass: string | null;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly investedAmount: string | null;
  readonly currentPrice: string | null;
  readonly currentValue: string | null;
  readonly unrealizedResult: string | null;
  readonly unrealizedResultPercent: string | null;
  readonly portfolioWeight: string | null;
}

export interface PortfolioExportMetadata {
  readonly portfolioName?: string | null;
  readonly baseCurrency?: string | null;
  readonly asOfDate?: string | null;
  readonly generatedAt?: string | null;
}

export interface PortfolioExcelExportPayload {
  readonly metadata?: PortfolioExportMetadata;
  readonly positions: readonly PortfolioPositionExportRow[];
}
```

---

## 3. Security & Anti-Injection Hardening (OWASP CSV/Formula Injection)
To protect users from malicious or craftily named financial assets (e.g. custom assets or manipulated ticker names like `=cmd|' /C calc'!A0` or `@SUM(...)`):
- All text fields (`ticker`, `assetName`, `assetClass`) are processed through `sanitizeExcelText`.
- Leading characters `=`, `+`, `-`, `@`, `\t`, and `\r` are prefixed with a single quote `'`.
- In Excel, this forces the cell to be parsed strictly as literal text, completely disabling formula evaluation, DDE execution, or hyperlink hijacking.

---

## 4. Layout, Formatting & Precision Preservation
- **Sheet Structure**: Single worksheet named `'Posições'`.
- **View**: Top 4 rows frozen (`ySplit: 4`), keeping title, metadata, and column headers visible during scrolling.
- **Visual Design**:
  - Row 1: Merged title block (`Atlas Invest — Posições Consolidadas ([Nome])`) in Bold 14pt.
  - Row 2: Subtitle metadata (`Data-base: [Date] | Moeda: [Currency] | Gerado em: [Timestamp]`) in Italic 9pt Slate-500.
  - Row 3: Blank spacing row.
  - Row 4: Table header row with Atlas Slate-900 background (`#0F172A`), white text (`#FFFFFF`), centered alignment, and Auto-Filter enabled across columns `A4:K4`.
- **Columns (11 Canônicas)**:
  1. `Ticker`: Code, centered.
  2. `Ativo`: Full asset name, left-aligned.
  3. `Classe`: Asset class, centered.
  4. `Quantidade`: Decimal quantity, right-aligned, formatted with `#,##0.00########` (up to 8 decimal places for crypto/fractions).
  5. `Custo Médio`: Currency unit price, right-aligned (`[$R$-416] #,##0.0000`).
  6. `Valor Investido`: Total invested amount (`[$R$-416] #,##0.00`).
  7. `Cotação Atual`: Market price per unit (`[$R$-416] #,##0.0000`). Shows `—` if offline/missing.
  8. `Valor Atual`: Market value (`[$R$-416] #,##0.00`). Shows `—` if offline/missing.
  9. `Resultado`: Unrealized gain/loss in currency. Formatted with conditional coloring (Green `#16A34A` for positive, Red `#DC2626` for negative).
  10. `Resultado %`: Unrealized gain/loss percentage formatted as `+0.00%;-0.00%;0.00%`. Shows `—` if offline/missing.
  11. `Peso %`: Portfolio weight formatted as `0.00%`. Shows `—` if offline/missing.
- **Offline / Missing Prices**: When `currentPrice` is `null` or empty, values strictly display the canonical em-dash (`—`) rather than fabricating `0.00`.

---

## 5. Verification & Test Suite Evidence
- **Test File**: `tests/import-engine/app-19b-excel-export.test.ts`
- **Results**: 11/11 tests passing.
- **Suite-wide Regression**: 24/24 test files passing (257 total tests in `@atlas/import-engine`).
- **TypeScript**: `tsc --noEmit` exited 0.
- **Performance Benchmark (Gate U)**:
  - 1,000 synthetic position rows exported to valid `.xlsx` in **~153ms** (well within the < 2,000ms SLA).
  - Memory consumption: Linear, purely streaming in-memory buffer (~65.8 KB file size).
- **Roundtrip Validation**: Buffer loaded back via `ExcelJS.Workbook.xlsx.load()`, confirming 100% cell integrity, correct formula injection neutralization, number formats, and zero corruption.
- **Zero Secrets Audit**: Decoded buffer confirmed free of passwords, tokens, API keys, Argon2 hashes, session IDs, and database URLs.

---

## 6. Migration & Database Integrity
- Total Prisma Migrations: **50**.
- Zero schema changes applied or planned for APP-19B (`NO_SCHEMA_CHANGE`).
- Stable version baseline remains untouched (`0.1.1`).
