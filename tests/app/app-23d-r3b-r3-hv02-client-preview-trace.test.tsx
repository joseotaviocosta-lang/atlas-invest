import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { mapTransferCostPreview } from '@atlas/ui';

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn(), getMock: vi.fn() }));

vi.mock('../../apps/atlas-app/src/lib/api', () => ({
  apiClient: { post: postMock, get: vi.fn() },
  sessionManager: {},
  tokenStorage: {},
  isAndroidUserAgent: () => false,
  resolveTokenStorage: () => ({}),
}));

import { TransferCostPreviewView } from '../../apps/atlas-app/src/features/portfolio/components/TransferCostPreviewView';
import { PreviewDiagnosticsPanel } from '../../apps/atlas-app/src/features/portfolio/components/PreviewDiagnosticsPanel';
import { portfolioApi } from '../../apps/atlas-app/src/features/portfolio/api';
import * as runtimeConfig from '../../apps/atlas-app/src/config/runtime';
import {
  beginPreviewAttempt,
  classifyPreviewError,
  getClientTraceEntries,
  getLatestPreviewTraceId,
  resetClientTraceForTests,
  setClientTraceSink,
  shortId,
  traceClientEvent,
} from '../../apps/atlas-app/src/lib/client-trace';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

/**
 * APP-23D-R3B-R3-HV02 — client preview trace.
 *
 * The harness has no DOM (no jsdom), so the click→handler link is covered by
 * `beginPreviewAttempt` (the exact function bound to `onClick`) and the
 * transport link by the API wrapper with a mocked authenticated client.
 */

let lines: string[] = [];

function capture(entry: { traceId: string | null; event: string; fields: Record<string, unknown> }) {
  return { entry };
}

beforeEach(() => {
  resetClientTraceForTests();
  lines = [];
  setClientTraceSink((line) => lines.push(line));
  postMock.mockReset();
});

afterEach(() => {
  resetClientTraceForTests();
  vi.restoreAllMocks();
});

function previewHtml(): string {
  const preview = mapTransferCostPreview(costPreviewRawFixture())!;
  return renderToString(
    <TransferCostPreviewView
      preview={preview}
      state="READY"
      isLoading={false}
      onGenerate={() => undefined}
      onConfirm={() => undefined}
    />,
  );
}

describe('HV02 — trace module', () => {
  it('emits one sanitised line per event', () => {
    const entry = traceClientEvent('PREVIEW_BUTTON_CLICKED', {
      traceId: 'pv-test-1',
      fields: { ticker: 'ITSA4', gap: 'evg_3e4ae2299545c8e8' },
    });

    expect(entry.traceId).toBe('pv-test-1');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('event=PREVIEW_BUTTON_CLICKED');
    expect(lines[0]).toContain('trace=pv-test-1');
    expect(lines[0]).toContain('ticker=ITSA4');
    expect(lines[0]).toContain('gap=evg_3e4ae2299545c8e8');
  });

  it('drops forbidden and non-whitelisted fields', () => {
    traceClientEvent('PREVIEW_HANDLER_ENTERED', {
      traceId: 'pv-test-2',
      fields: {
        ticker: 'ITSA4',
        token: 'super-secret-token',
        authorization: 'Bearer abc',
        cookie: 'session=1',
        password: 'hunter2',
        fingerprint: 'a'.repeat(64),
        payload: 'raw financial payload',
      },
    });

    const line = lines[0];
    expect(line).toContain('ticker=ITSA4');
    for (const forbidden of ['super-secret-token', 'Bearer', 'session=1', 'hunter2', 'raw financial payload']) {
      expect(line).not.toContain(forbidden);
    }
    expect(line).not.toContain('a'.repeat(64));
  });

  it('flattens newlines so no forged event lines can be injected', () => {
    traceClientEvent('PREVIEW_BLOCKED', {
      traceId: 'pv-test-3',
      fields: { reason: 'line1\nevent=PREVIEW_MUTATION_SUCCESS' },
    });
    expect(lines[0].split('\n')).toHaveLength(1);
    expect(lines[0]).toContain('reason=line1 event=PREVIEW_MUTATION_SUCCESS');
  });

  it('keeps the in-memory ring buffer bounded', () => {
    for (let i = 0; i < 260; i += 1) {
      traceClientEvent('PREVIEW_UI_RENDERED', { fields: { stage: i } });
    }
    expect(getClientTraceEntries()).toHaveLength(200);
  });

  it('beginPreviewAttempt emits the click before invoking the handler', () => {
    const order: string[] = [];
    setClientTraceSink((line) => order.push(line.includes('event=PREVIEW_BUTTON_CLICKED') ? 'CLICK' : 'OTHER'));

    let received: string | null = null;
    const traceId = beginPreviewAttempt((id) => {
      received = id;
      order.push('HANDLER');
    });

    expect(order).toEqual(['CLICK', 'HANDLER']);
    expect(received).toBe(traceId);
    expect(traceId).toMatch(/^pv-/);
    expect(getLatestPreviewTraceId()).toBe(traceId);
  });

  it('classifies transport errors for the trace', () => {
    expect(classifyPreviewError({ statusCode: 401 })).toBe('auth');
    expect(classifyPreviewError({ statusCode: 403 })).toBe('auth');
    expect(classifyPreviewError({ statusCode: 0 })).toBe('connection_refused');
    expect(classifyPreviewError({ isOffline: true })).toBe('connection_refused');
    expect(classifyPreviewError({ statusCode: 500 })).toBe('http_status');
    expect(classifyPreviewError(new SyntaxError('Unexpected token < in JSON'))).toBe('parse');
    expect(classifyPreviewError(new Error('request timed out'))).toBe('timeout');
    expect(classifyPreviewError(new Error('tauri invoke failed'))).toBe('tauri_transport');
    expect(classifyPreviewError(new Error('boom'))).toBe('unknown');
  });

  it('shortens ids without leaking full values', () => {
    expect(shortId('00000000-0000-4000-8000-000000000002')).toBe('00000000-000…');
    expect(shortId(null)).toBe('-');
  });
});

describe('HV02 — API wrapper trace chain', () => {
  it('emits API_CALL → HTTP_DISPATCHED → HTTP_RESPONSE for a 200', async () => {
    postMock.mockResolvedValue({ data: { gapId: 'evg_1' } });

    const result = await portfolioApi.previewTransferCost('portfolio-1', 'evg_1', 'pv-chain-1');

    expect(result).toEqual({ data: { gapId: 'evg_1' } });
    const events = getClientTraceEntries().map((entry) => entry.event);
    expect(events).toEqual([
      'PREVIEW_API_CALL_STARTED',
      'PREVIEW_HTTP_REQUEST_DISPATCHED',
      'PREVIEW_HTTP_RESPONSE_RECEIVED',
    ]);
    const response = getClientTraceEntries()[2];
    expect(response.fields.status).toBe(200);
    expect(response.fields.durationMs).toEqual(expect.any(Number));
    expect(getClientTraceEntries()[0].fields.authenticated).toBe(true);
    expect(getClientTraceEntries()[0].fields.method).toBe('POST');
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('emits HTTP_ERROR with the canonical category and rethrows', async () => {
    postMock.mockRejectedValue({ statusCode: 409, code: 'TRANSFER_PREVIEW.GAP_NOT_FOUND' });

    await expect(
      portfolioApi.previewTransferCost('portfolio-1', 'evg_1', 'pv-chain-2'),
    ).rejects.toMatchObject({ statusCode: 409 });

    const events = getClientTraceEntries().map((entry) => entry.event);
    expect(events).toEqual([
      'PREVIEW_API_CALL_STARTED',
      'PREVIEW_HTTP_REQUEST_DISPATCHED',
      'PREVIEW_HTTP_ERROR',
    ]);
    const error = getClientTraceEntries()[2];
    expect(error.fields.category).toBe('http_status');
    expect(error.fields.status).toBe(409);
  });

  it('classifies a refused connection', async () => {
    postMock.mockRejectedValue({ statusCode: 0, isOffline: true });
    await expect(
      portfolioApi.previewTransferCost('portfolio-1', 'evg_1', 'pv-chain-3'),
    ).rejects.toBeTruthy();
    expect(getClientTraceEntries().at(-1)?.fields.category).toBe('connection_refused');
  });
});

describe('HV02 — button, form and diagnostics audit', () => {
  it('renders a real type=button element with the canonical test id', () => {
    const html = previewHtml();
    expect(html).toContain('data-testid="transfer-cost-preview-button"');
    expect(html).toMatch(/<button[^>]*type="button"[^>]*data-testid="transfer-cost-preview-button"/);
    expect(html).toContain('data-preview-state="READY"');
    expect(html).toContain('data-preview-button="true"');
  });

  it('is not inside a form and is not nested in an anchor (§28, §30)', () => {
    const html = previewHtml();
    expect(html).not.toContain('<form');
    expect(html).not.toContain('</form>');
    const anchorDepth = html.indexOf('</a>');
    const buttonIndex = html.indexOf('data-testid="transfer-cost-preview-button"');
    if (anchorDepth >= 0) {
      expect(anchorDepth).toBeLessThan(buttonIndex);
    }
  });

  it('is disabled while a preview is loading (React will not dispatch clicks)', () => {
    const preview = mapTransferCostPreview(costPreviewRawFixture())!;
    const html = renderToString(
      <TransferCostPreviewView
        preview={preview}
        state="READY"
        isLoading
        onGenerate={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(html).toMatch(/<button[^>]*data-testid="transfer-cost-preview-button"[^>]*disabled=""/);
    expect(html).toContain('Gerando prévia…');
  });

  it('hides the diagnostics panel outside the owner/pilot runtime', () => {
    const html = renderToString(<PreviewDiagnosticsPanel />);
    expect(html).toBe('');
  });

  it('renders the panel with observed stages in the owner/pilot runtime', () => {
    vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
      apiUrl: 'http://127.0.0.1:3001',
      isTauri: true,
      version: '0.4.0',
      environment: 'pilot',
      commitSha: 'test',
      buildType: 'release',
      buildDate: '2026-11-26',
      runtimeMode: 'DESKTOP_LOCAL_OWNER',
      dataBackendLabel: 'Local API',
      isLocalBackend: true,
    });

    const traceId = beginPreviewAttempt(() => undefined);
    traceClientEvent('PREVIEW_HANDLER_ENTERED', { traceId });
    traceClientEvent('PREVIEW_GATE_PASSED', { traceId });

    const html = renderToString(<PreviewDiagnosticsPanel />);
    expect(html).toContain('data-testid="preview-diagnostics"');
    expect(html).toContain('Diagnóstico da prévia');
    expect(html).toContain(traceId);
    expect(html).toMatch(/Diagnóstico da prévia/);
    expect(html).toContain('data-testid="preview-diagnostics-PREVIEW_BUTTON_CLICKED"');
    expect(html).toContain('data-observed="yes"');
    expect(html).toContain('data-testid="preview-diagnostics-PREVIEW_MUTATION_STARTED"');
    expect(html).toContain('data-observed="no"');
    expect(html).toContain('Último erro:');
    // No sensitive material in the panel.
    // The word "Fingerprint" is a label; no material may appear as a value.
    expect(html).not.toMatch(/Bearer|token=|fnv=[a-f0-9]{20,}|fingerprint=[a-f0-9]{20,}/i);
  });
});
