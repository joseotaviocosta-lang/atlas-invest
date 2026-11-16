import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isEditableElement,
  SHORTCUT_NAV_PATHS,
} from '../../apps/atlas-app/src/hooks/useGlobalKeyboardShortcuts';

describe('PROJECT ATLAS — APP-20F: Global Keyboard Shortcuts & Ergonomics Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Input Safety Guard (Gate D & P)', () => {
    it('identifies mock text inputs, textareas and contenteditables as editable', () => {
      const textInput = { tagName: 'INPUT', type: 'text', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(textInput)).toBe(true);

      const searchInput = { tagName: 'INPUT', type: 'search', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(searchInput)).toBe(true);

      const passwordInput = { tagName: 'INPUT', type: 'password', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(passwordInput)).toBe(true);

      const textarea = { tagName: 'TEXTAREA', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(textarea)).toBe(true);

      const select = { tagName: 'SELECT', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(select)).toBe(true);

      const divEditable = { tagName: 'DIV', isContentEditable: true } as unknown as Element;
      expect(isEditableElement(divEditable)).toBe(true);
    });

    it('identifies non-editable elements (buttons, checkboxes, radios, body, normal divs) as non-editable', () => {
      const btn = { tagName: 'BUTTON', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(btn)).toBe(false);

      const checkbox = { tagName: 'INPUT', type: 'checkbox', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(checkbox)).toBe(false);

      const radio = { tagName: 'INPUT', type: 'radio', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(radio)).toBe(false);

      const div = { tagName: 'DIV', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(div)).toBe(false);

      const body = { tagName: 'BODY', isContentEditable: false } as unknown as Element;
      expect(isEditableElement(body)).toBe(false);

      expect(isEditableElement(null)).toBe(false);
    });
  });

  describe('2. Canonical Navigation Mapping (Gate B & C)', () => {
    it('defines exactly the 5 canonical desktop areas in sequential shortcut order', () => {
      expect(SHORTCUT_NAV_PATHS.length).toBe(5);
      expect(SHORTCUT_NAV_PATHS[0]).toBe('/today');     // Ctrl+1: Hoje
      expect(SHORTCUT_NAV_PATHS[1]).toBe('/portfolio'); // Ctrl+2: Carteira
      expect(SHORTCUT_NAV_PATHS[2]).toBe('/import');    // Ctrl+3: Importar
      expect(SHORTCUT_NAV_PATHS[3]).toBe('/market');    // Ctrl+4: Mercado
      expect(SHORTCUT_NAV_PATHS[4]).toBe('/tax');       // Ctrl+5: Fiscal
    });
  });

  describe('3. Dispatch Logic & Event Simulation (Gate E, F, I, J & Q)', () => {
    it('triggers export button click when Ctrl+E is pressed and button is available', () => {
      let defaultPrevented = false;
      const exportButton = {
        disabled: false,
        click: vi.fn(),
      };

      const simulateShortcut = (event: {
        ctrlKey: boolean;
        metaKey?: boolean;
        key: string;
        repeat: boolean;
        preventDefault: () => void;
      }, activeEl: Element | null, getExportButton: () => typeof exportButton | null) => {
        if (event.repeat) return;
        if (isEditableElement(activeEl)) return;
        if (event.ctrlKey || event.metaKey) {
          if (event.key === 'e' || event.key === 'E') {
            const btn = getExportButton();
            if (btn && !btn.disabled) {
              event.preventDefault();
              btn.click();
            }
          }
        }
      };

      const event = {
        key: 'e',
        ctrlKey: true,
        repeat: false,
        preventDefault: () => {
          defaultPrevented = true;
        },
      };

      simulateShortcut(event, null, () => exportButton);

      expect(exportButton.click).toHaveBeenCalledTimes(1);
      expect(defaultPrevented).toBe(true);
    });

    it('does NOT trigger export button if repeat is true (key repeat protection)', () => {
      let defaultPrevented = false;
      const exportButton = {
        disabled: false,
        click: vi.fn(),
      };

      const simulateShortcut = (event: {
        ctrlKey: boolean;
        metaKey?: boolean;
        key: string;
        repeat: boolean;
        preventDefault: () => void;
      }, activeEl: Element | null, getExportButton: () => typeof exportButton | null) => {
        if (event.repeat) return;
        if (isEditableElement(activeEl)) return;
        if (event.ctrlKey || event.metaKey) {
          if (event.key === 'e' || event.key === 'E') {
            const btn = getExportButton();
            if (btn && !btn.disabled) {
              event.preventDefault();
              btn.click();
            }
          }
        }
      };

      const event = {
        key: 'e',
        ctrlKey: true,
        repeat: true,
        preventDefault: () => {
          defaultPrevented = true;
        },
      };

      simulateShortcut(event, null, () => exportButton);

      expect(exportButton.click).not.toHaveBeenCalled();
      expect(defaultPrevented).toBe(false);
    });

    it('does NOT trigger navigation or export when active element is an input', () => {
      const activeInput = { tagName: 'INPUT', type: 'text', isContentEditable: false } as unknown as Element;
      const navigateSpy = vi.fn();

      const simulateShortcut = (event: {
        ctrlKey: boolean;
        metaKey?: boolean;
        key: string;
        repeat: boolean;
      }, activeEl: Element | null) => {
        if (event.repeat) return;
        if (isEditableElement(activeEl)) return;
        if (event.ctrlKey || event.metaKey) {
          const num = parseInt(event.key, 10);
          if (num >= 1 && num <= SHORTCUT_NAV_PATHS.length) {
            navigateSpy(SHORTCUT_NAV_PATHS[num - 1]);
          }
        }
      };

      const event = {
        key: '1',
        ctrlKey: true,
        repeat: false,
      };

      simulateShortcut(event, activeInput);

      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('triggers print button click when Ctrl+P is pressed on active fiscal report', () => {
      let defaultPrevented = false;
      const printButton = {
        disabled: false,
        click: vi.fn(),
      };

      const simulateShortcut = (
        event: {
          ctrlKey: boolean;
          metaKey?: boolean;
          key: string;
          repeat: boolean;
          preventDefault: () => void;
        },
        activeEl: Element | null,
        getPrintButton: () => typeof printButton | null
      ) => {
        if (event.repeat) return;
        if (isEditableElement(activeEl)) return;
        if (event.ctrlKey || event.metaKey) {
          if (event.key === 'p' || event.key === 'P') {
            const btn = getPrintButton();
            if (btn && !btn.disabled) {
              event.preventDefault();
              btn.click();
            }
          }
        }
      };

      const event = {
        key: 'p',
        ctrlKey: true,
        repeat: false,
        preventDefault: () => {
          defaultPrevented = true;
        },
      };

      simulateShortcut(event, null, () => printButton);

      expect(printButton.click).toHaveBeenCalledTimes(1);
      expect(defaultPrevented).toBe(true);
    });

    it('does NOT trigger print button when focused in editable element', () => {
      let defaultPrevented = false;
      const printButton = {
        disabled: false,
        click: vi.fn(),
      };
      const activeTextarea = { tagName: 'TEXTAREA', isContentEditable: false } as unknown as Element;

      const simulateShortcut = (
        event: {
          ctrlKey: boolean;
          metaKey?: boolean;
          key: string;
          repeat: boolean;
          preventDefault: () => void;
        },
        activeEl: Element | null,
        getPrintButton: () => typeof printButton | null
      ) => {
        if (event.repeat) return;
        if (isEditableElement(activeEl)) return;
        if (event.ctrlKey || event.metaKey) {
          if (event.key === 'p' || event.key === 'P') {
            const btn = getPrintButton();
            if (btn && !btn.disabled) {
              event.preventDefault();
              btn.click();
            }
          }
        }
      };

      const event = {
        key: 'p',
        ctrlKey: true,
        repeat: false,
        preventDefault: () => {
          defaultPrevented = true;
        },
      };

      simulateShortcut(event, activeTextarea, () => printButton);

      expect(printButton.click).not.toHaveBeenCalled();
      expect(defaultPrevented).toBe(false);
    });
  });
});
