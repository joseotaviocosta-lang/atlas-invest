import { useCallback, useState } from 'react';
import { copyTextToClipboard, openExternalUrlSafe } from './openExternalUrl';

export interface ExternalLinkStatus {
  /** Last URL that failed to open (null when idle or last open succeeded). */
  failedUrl: string | null;
  /** True while the open attempt is in flight. */
  isOpening: boolean;
  /** True right after the link was copied to the clipboard. */
  justCopied: boolean;
  /** Last user-facing error message, if any. */
  errorMessage: string | null;
}

/**
 * Shared external-link opener with mandatory user feedback (APP-22E §36-§37).
 * Opening never fails silently: on failure the caller gets `failedUrl` and
 * `errorMessage` plus a `copyFailedLink` recovery action.
 */
export function useOpenExternalLink() {
  const [status, setStatus] = useState<ExternalLinkStatus>({
    failedUrl: null,
    isOpening: false,
    justCopied: false,
    errorMessage: null,
  });

  const open = useCallback(async (rawUrl?: string | null): Promise<boolean> => {
    if (!rawUrl) return false;
    setStatus((prev) => ({ ...prev, isOpening: true, justCopied: false, errorMessage: null }));
    const result = await openExternalUrlSafe(rawUrl);
    if (result.opened) {
      setStatus({ failedUrl: null, isOpening: false, justCopied: false, errorMessage: null });
      return true;
    }
    setStatus({
      failedUrl: rawUrl,
      isOpening: false,
      justCopied: false,
      errorMessage:
        result.reason === 'INVALID_URL'
          ? 'Link inválido — não foi possível abrir o documento.'
          : 'Não foi possível abrir o documento. Tente copiar o link.',
    });
    return false;
  }, []);

  const copyFailedLink = useCallback(async (): Promise<boolean> => {
    const target = status.failedUrl;
    if (!target) return false;
    const ok = await copyTextToClipboard(target);
    setStatus((prev) => ({ ...prev, justCopied: ok }));
    return ok;
  }, [status.failedUrl]);

  const reset = useCallback(() => {
    setStatus({ failedUrl: null, isOpening: false, justCopied: false, errorMessage: null });
  }, []);

  return { open, copyFailedLink, reset, status };
}
