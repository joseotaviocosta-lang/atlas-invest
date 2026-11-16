/**
 * Client-side Export Utilities for Project Atlas Desktop (Phase 0.2.0 - APP-19D).
 *
 * Provides safe filename sanitization and browser/WebView2 download triggers
 * without bringing Node-only or heavy spreadsheet engines into the client bundle.
 */

/**
 * Sanitizes a portfolio or file name for use in default filename generators.
 * Strips filesystem-reserved characters: \ / : * ? " < > |
 */
export function sanitizeExportFileName(name: string | null | undefined, fallback = 'Carteira'): string {
  if (!name || name.trim().length === 0) {
    return fallback;
  }
  const clean = name.replace(/[\\/:*?"<>|]/g, '').trim();
  return clean.length > 0 ? clean : fallback;
}

/**
 * Generates the canonical default filename for a portfolio export.
 * Pattern: Atlas_Posicoes_[PortfolioName]_[YYYY-MM-DD].xlsx
 */
export function buildExportFileName(portfolioName?: string | null, dateStr?: string | null): string {
  const safeName = sanitizeExportFileName(portfolioName, 'Carteira').replace(/\s+/g, '_');
  const safeDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  return `Atlas_Posicoes_${safeName}_${safeDate}.xlsx`;
}

/**
 * Triggers a native browser/WebView2 file download from a Blob.
 */
export function downloadBlobAsFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
