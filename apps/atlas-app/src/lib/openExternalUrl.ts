/**
 * Central safe external-link opener (APP-22E PILOT-002).
 *
 * Root cause: news/document buttons used `window.open(url, '_blank')` directly.
 * Inside the Tauri desktop WebView there is no opener/shell plugin registered,
 * so `window.open` is a silent no-op — the click appears to do nothing.
 *
 * This helper centralizes:
 * - strict scheme validation (https preferred, http tolerated; everything else rejected);
 * - Tauri runtime detection with an `open_external_url` invoke command fallback;
 * - `window.open` with blocked-popup detection;
 * - a discriminated result so callers MUST render feedback (never fail silently).
 */

export type OpenExternalResult =
  | { opened: true; via: 'tauri-invoke' | 'window-open' | 'anchor-click' }
  | { opened: false; reason: 'INVALID_URL' | 'OPEN_FAILED' | 'TAURI_INVOKE_FAILED' };

const TAURI_INVOKE_COMMAND = 'open_external_url';

/**
 * Strict URL validation for external opening (APP-22E §34).
 * Accepts only http(s) URLs with a non-empty host. Rejects javascript:, file:,
 * data:, blob: and malformed strings. Never throws.
 */
export function isSafeExternalUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (!parsed.hostname) return false;
  // Reject URLs with embedded credentials (phishing / log leakage vector).
  if (parsed.username || parsed.password) return false;
  return true;
}

function isTauriRuntime(): boolean {
  try {
    const w = window as unknown as Record<string, unknown>;
    return (
      Boolean(w.__TAURI_INTERNALS__) ||
      Boolean(w.__TAURI__) ||
      (typeof navigator !== 'undefined' && /Tauri/i.test(navigator.userAgent ?? ''))
    );
  } catch {
    return false;
  }
}

async function tryTauriInvoke(url: string): Promise<boolean> {
  try {
    const core = await import('@tauri-apps/api/core').catch(() => null);
    const invokeFn = (core as { invoke?: (cmd: string, args?: unknown) => Promise<unknown> } | null)
      ?.invoke;
    if (typeof invokeFn !== 'function') return false;
    await invokeFn(TAURI_INVOKE_COMMAND, { url });
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens an external URL safely. NEVER throws; always returns a result.
 * Callers must render user feedback when `opened === false`
 * (APP-22E §36-§37: no silent failures).
 */
export async function openExternalUrlSafe(
  rawUrl: string | null | undefined,
): Promise<OpenExternalResult> {
  if (!isSafeExternalUrl(rawUrl)) {
    return { opened: false, reason: 'INVALID_URL' };
  }
  const url = (rawUrl as string).trim();

  // 1) Tauri desktop runtime: prefer the audited native command.
  if (isTauriRuntime()) {
    const viaInvoke = await tryTauriInvoke(url);
    if (viaInvoke) return { opened: true, via: 'tauri-invoke' };
    // Fall through to window.open as a degraded attempt (may be blocked).
  }

  // 2) Standard browser path with blocked-popup detection.
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (win) {
      try {
        win.opener = null;
      } catch {
        // Cross-origin opener nulling is best-effort.
      }
      return { opened: true, via: 'window-open' };
    }
    return { opened: false, reason: 'OPEN_FAILED' };
  } catch {
    return { opened: false, reason: 'OPEN_FAILED' };
  }
}

/**
 * Copies text to the clipboard with legacy fallback. Returns success flag.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy path.
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
