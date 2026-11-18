import { describe, it, expect, afterEach, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}));

import { invoke } from '@tauri-apps/api/core';
import { openExternalUrlSafe } from '../../apps/atlas-app/src/lib/openExternalUrl';

const mockedInvoke = invoke as unknown as ReturnType<typeof vi.fn>;

/**
 * APP-22E §62: Tauri external-opener flow with a mocked native command.
 * File-isolated on purpose: the module mock must not leak into other suites.
 */
describe('APP-22E: Tauri native external opener (mocked invoke)', () => {
  const realWindow = (globalThis as Record<string, unknown>).window;

  afterEach(() => {
    if (realWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = realWindow;
    vi.clearAllMocks();
  });

  it('uses the native open_external_url command when running inside Tauri', async () => {
    mockedInvoke.mockResolvedValueOnce(undefined);
    (globalThis as Record<string, unknown>).window = {
      __TAURI_INTERNALS__: {},
      open: vi.fn(() => null),
    };

    const result = await openExternalUrlSafe('https://www.rad.cvm.gov.br/doc1.pdf');

    expect(result).toEqual({ opened: true, via: 'tauri-invoke' });
    expect(mockedInvoke).toHaveBeenCalledWith('open_external_url', {
      url: 'https://www.rad.cvm.gov.br/doc1.pdf',
    });
  });

  it('falls back to window.open when the native command fails', async () => {
    mockedInvoke.mockRejectedValueOnce(new Error('command not found'));
    const openSpy = vi.fn(() => ({}));
    (globalThis as Record<string, unknown>).window = {
      __TAURI_INTERNALS__: {},
      open: openSpy,
    };

    const result = await openExternalUrlSafe('https://www.rad.cvm.gov.br/doc1.pdf');

    expect(result).toEqual({ opened: true, via: 'window-open' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.rad.cvm.gov.br/doc1.pdf',
      '_blank',
      'noopener,noreferrer',
    );
  });
});
