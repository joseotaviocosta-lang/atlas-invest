import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

/**
 * Canonical navigation paths for desktop keyboard shortcuts Ctrl+1 .. Ctrl+5.
 */
export const SHORTCUT_NAV_PATHS = [
  '/today',      // Ctrl+1: Hoje
  '/portfolio',  // Ctrl+2: Carteira
  '/import',     // Ctrl+3: Importar
  '/market',     // Ctrl+4: Mercado
  '/tax',        // Ctrl+5: Fiscal
  '/proventos',  // Ctrl+6: Proventos (APP-26E)
] as const;

/**
 * Checks whether the currently focused element is an interactive text input
 * where typing shortcuts (e.g. Ctrl+1 or Ctrl+E) must not hijack the user.
 */
export function isEditableElement(element: Element | null): boolean {
  if (!element) return false;
  const tagName = element.tagName.toLowerCase();
  if (tagName === 'input') {
    const inputType = (element as HTMLInputElement).type?.toLowerCase();
    // Non-text inputs (buttons, checkboxes, radios) are not text entry fields
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(inputType);
  }
  if (tagName === 'textarea' || tagName === 'select') {
    return true;
  }
  if ((element as HTMLElement).isContentEditable) {
    return true;
  }
  return false;
}

/**
 * Global Keyboard Shortcuts hook for Project Atlas Desktop (Phase APP-20F).
 *
 * Supported shortcuts:
 * - Ctrl+1 .. Ctrl+5: Navigate between main areas (Hoje, Carteira, Importar, Mercado, Fiscal)
 * - Ctrl+E: Export Excel (when on /portfolio route with active portfolio)
 * - Esc: Handled by Modal primitive; fallback closes any active custom dialog
 */
export function useGlobalKeyboardShortcuts(): void {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 1. Ignore repeat events to prevent duplicate action firing
      if (event.repeat) {
        return;
      }

      // 2. Input Safety Guard
      // If the user is typing in an input, textarea, or contenteditable, ignore global shortcuts
      if (isEditableElement(document.activeElement)) {
        return;
      }

      const isCtrlOrMeta = event.ctrlKey || event.metaKey;

      // 3. Ctrl+1 .. Ctrl+5 Navigation
      if (isCtrlOrMeta && !event.shiftKey && !event.altKey) {
        const num = parseInt(event.key, 10);
        if (num >= 1 && num <= SHORTCUT_NAV_PATHS.length) {
          event.preventDefault();
          const targetPath = SHORTCUT_NAV_PATHS[num - 1];
          if (targetPath && location.pathname !== targetPath) {
            navigate(targetPath);
          }
          return;
        }

        // 4. Ctrl+E: Export Excel
        if (event.key === 'e' || event.key === 'E') {
          // Check if we are on the portfolio page and have an export button rendered and ready
          const exportButton = document.querySelector<HTMLButtonElement>(
            '[data-testid="export-excel-button"]'
          );
          if (exportButton && !exportButton.disabled) {
            event.preventDefault();
            exportButton.click();
            return;
          }
        }

        // 5. Ctrl+P: Print / Save PDF (when on fiscal reporting page with active report)
        if (event.key === 'p' || event.key === 'P') {
          const printButton = document.querySelector<HTMLButtonElement>(
            '[data-testid="irpf-print-button"]'
          );
          if (printButton && !printButton.disabled) {
            event.preventDefault();
            printButton.click();
            return;
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate, location.pathname]);
}
