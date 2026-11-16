# PROJECT ATLAS — APP-20F TECHNICAL AUDIT & HOMOLOGATION REPORT

## 0.3.0 ERGONOMICS, GLOBAL KEYBOARD SHORTCUTS & ACCESSIBILITY HARDENING

**Date:** 2026-11-16  
**Status:** `APP_20F_ERGONOMICS_READY`  
**Branch:** `feature/0.3.0-reporting-expansion`  
**Product Version:** `0.2.0` (frozen; no bump until release phase)  
**Database Schema:** 50 migrations intact (`NO_SCHEMA_CHANGE`)  
**Network / Push:** `NOT_EXECUTED` (Strictly local commits only)

---

## 1. Executive Summary

In phase **APP-20F**, Project Atlas implemented ergonomic enhancements, discoverability indicators, and global keyboard shortcuts to streamline day-to-day navigation and operations in the desktop application (`@atlas/app`).

The implementation adheres to strict safety and non-interference rules:
1. **Input Safety Guard:** When the user is focused inside any editable field (`<input>`, `<textarea>`, `<select>`, or `contenteditable`), global navigation and export shortcuts are completely bypassed.
2. **Key Repeat Protection:** Sustained key presses (`event.repeat = true`) are ignored to eliminate double triggers and multiple concurrent exports.
3. **No Hijacking of Browser Built-in Shortcuts:** Default shortcuts like `Ctrl+C`, `Ctrl+V`, `Ctrl+F`, `Ctrl+R`, etc., remain untouched. `event.preventDefault()` is only invoked when Atlas actively consumes a matching shortcut in a valid context.
4. **Modal/Dialog Esc Integrity:** Modal closing via `Esc` is preserved via the existing `Modal.tsx` primitive without duplicate listeners or unintended screen departures.

---

## 2. Canonical Shortcut Matrix

| Shortcut | Context | Target / Action | Behavior & Fallback |
|---|---|---|---|
| `Ctrl+1` | Global (outside inputs) | `/today` (Hoje) | Instant client-side navigation |
| `Ctrl+2` | Global (outside inputs) | `/portfolio` (Carteira) | Instant client-side navigation |
| `Ctrl+3` | Global (outside inputs) | `/import` (Importar) | Instant client-side navigation |
| `Ctrl+4` | Global (outside inputs) | `/market` (Mercado) | Instant client-side navigation |
| `Ctrl+5` | Global (outside inputs) | `/tax` (Fiscal) | Instant client-side navigation |
| `Ctrl+E` | `/portfolio` with active custody | Exportar para Excel | Clicks canonical `export-excel-button`; no-op outside portfolio |
| `Esc` | Modal / Dialog open | Fechar modal | Handled by `Modal.tsx` top-layer listener; returns focus to previous element |

---

## 3. Architecture & Code Changes

### 1. Centralized Shortcut Hook
- **File Created:** `apps/atlas-app/src/hooks/useGlobalKeyboardShortcuts.ts`
- Provides `isEditableElement` to safely filter text inputs (text, search, password, email, number), textareas, selects, and contenteditable elements.
- Clean lifecycle management: attaches `keydown` listener to `window` and removes it cleanly on unmount.

### 2. Desktop Navigation Layout Integration
- **File Modified:** `apps/atlas-app/src/layouts/AppLayout.tsx`
- Registered `useGlobalKeyboardShortcuts()` inside `AppLayout`.
- Added discreet shortcut badges (`Ctrl+1` .. `Ctrl+5`) and accessible `title` tooltips to desktop sidebar navigation links.

### 3. Excel Export Tooltip & Trigger
- **File Modified:** `apps/atlas-app/src/features/portfolio/components/PositionsTable.tsx`
- Updated export button tooltip: `Exportar posições, proventos e movimentações para planilha Excel (.xlsx) (Ctrl+E)`.
- Reused existing single-flight export download flow without creating any secondary download logic.

---

## 4. Test Suites & Verification

1. **Shortcuts & Input Safety Unit Suite:**
   - `tests/app/app-20f-keyboard-shortcuts.test.tsx`: **6/6 PASS**
   - Editable input discrimination (text, password, email, textarea, contenteditable): **PASS**
   - Non-editable element discrimination (buttons, body, checkboxes): **PASS**
   - Sequential canonical route mapping: **PASS**
   - `Ctrl+E` execution and repeat-guard: **PASS**
2. **Desktop UX & Regression Suite:**
   - `tests/app/app-20e-irpf-support-report.test.tsx`: **3/3 PASS**
   - `tests/app/app-20d-desktop-ux.test.tsx`: **3/3 PASS**
   - `tests/app/app-19d-desktop-ux.test.tsx`: **12/12 PASS**
3. **Desktop Production Build:**
   - Executed `pnpm --filter @atlas/app build`: `tsc --noEmit && vite build` built cleanly in 4.94s with 0 errors.

---

## 5. Official Gate Verdict

```text
APP_20F_ERGONOMICS_READY
```
