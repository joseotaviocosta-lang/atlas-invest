import { describe, it, expect, beforeEach } from 'vitest';
import {
  CLIENT_WINDOW_LABEL,
  newClientSessionId,
  getClientTraceEntries,
  resetClientTraceForTests,
  setClientTraceSink,
  traceClientEvent,
} from '../../apps/atlas-app/src/lib/client-trace';
import {
  applyDomIdentityMarkers,
  compareBuildIdentity,
  frontendIdentity,
  shortIdentity,
} from '../../apps/atlas-app/src/lib/frontend-identity';
import { diffRoute } from '../../apps/atlas-app/src/lib/route-trace';
import { classifyNavigationTrace } from '../../scripts/lib/navigation-trace';

/**
 * APP-23D-R3B-R3-HV04-R1 — frontend identity, session, route and navigation
 * classification. The harness has no DOM, so effects are exercised through the
 * pure helpers they call; the live mount sequence is proven by the pilot trace.
 */

let lines: string[] = [];

beforeEach(() => {
  resetClientTraceForTests();
  lines = [];
  setClientTraceSink((line) => lines.push(line));
});

describe('HV04-R1 — client session', () => {
  it('generates a distinct id per window/session', () => {
    const a = newClientSessionId();
    const b = newClientSessionId();
    expect(a).toMatch(/^cs-/);
    expect(a).not.toBe(b);
  });

  it('stamps session, window, build and route on every event', () => {
    traceClientEvent('CLIENT_INITIAL_ROUTE_RESOLVED', { fields: { route: '/today' } });
    const line = lines[0];
    expect(line).toMatch(/session=cs-/);
    expect(line).toContain(`win=${CLIENT_WINDOW_LABEL}`);
    expect(line).toContain('build=');
    expect(line).toContain('fnv=');
    expect(line).toContain('route=');
    expect(line).toContain('event=CLIENT_INITIAL_ROUTE_RESOLVED');
  });

  it('never leaks forbidden fields', () => {
    traceClientEvent('CLIENT_ROUTE_CHANGED', {
      fields: { from: '/a', to: '/b', token: 'secret-token', fingerprint: 'f'.repeat(64), payload: '{}' },
    });
    const line = lines[0];
    expect(line).not.toContain('secret-token');
    expect(line).not.toContain('f'.repeat(64));
    expect(line).not.toContain('payload');
    expect(line).toContain('from=/a');
    expect(line).toContain('to=/b');
  });
});

describe('HV04-R1 — frontend build identity', () => {
  it('exposes a build identity (unknown in the test harness)', () => {
    expect(frontendIdentity.buildId).toBeTypeOf('string');
    expect(frontendIdentity.appVersion).toBe('0.4.0');
    expect(shortIdentity('0.4.0+d8510b9eb475')).toBe('0.4.0+d8…');
    expect(shortIdentity('unknown')).toBe('unknown');
  });

  it('classifies frontend/runtime build comparison', () => {
    expect(compareBuildIdentity('0.4.0+abc', '0.4.0+abc')).toBe('MATCH');
    expect(compareBuildIdentity('0.4.0+abc', '0.4.0+def')).toBe('MISMATCH');
    expect(compareBuildIdentity('unknown', '0.4.0+abc')).toBe('UNKNOWN');
    expect(compareBuildIdentity(null, '0.4.0+abc')).toBe('UNKNOWN');
  });

  it('applies the root DOM markers', () => {
    const attributes: Record<string, string> = {};
    applyDomIdentityMarkers(
      { setAttribute: (name, value) => (attributes[name] = value) },
      'cs-test-session',
      'main',
    );
    expect(attributes['data-atlas-build-id']).toBe(frontendIdentity.buildId);
    expect(attributes['data-atlas-frontend-fingerprint']).toBeDefined();
    expect(attributes['data-atlas-client-session-id']).toBe('cs-test-session');
    expect(attributes['data-atlas-window-label']).toBe('main');
    // No sensitive material.
    expect(JSON.stringify(attributes)).not.toMatch(/token|bearer|fingerprint=[a-f0-9]{64}/i);
  });
});

describe('HV04-R1 — route trace helper', () => {
  it('emits initial resolution once, then only real changes', () => {
    expect(diffRoute(null, '/portfolio')).toEqual({
      previous: null,
      current: '/portfolio',
      event: 'CLIENT_INITIAL_ROUTE_RESOLVED',
    });
    expect(diffRoute('/portfolio', '/portfolio')).toEqual({
      previous: '/portfolio',
      current: '/portfolio',
      event: null,
    });
    expect(diffRoute('/portfolio', '/portfolio/evidence-gaps')).toEqual({
      previous: '/portfolio',
      current: '/portfolio/evidence-gaps',
      event: 'CLIENT_ROUTE_CHANGED',
    });
  });
});

describe('HV04-R1 — navigation classifier', () => {
  const line = (event: string, extra = ''): string =>
    `ts=2026-11-26T00:00:00.000Z event=${event} session=cs-1 build=0.4.0+d85 fnv=2474 win=main route=/ trace=- ${extra}`;

  const base = [
    line('CLIENT_WINDOW_SESSION_STARTED'),
    line('CLIENT_TRACE_BRIDGE_PONG'),
    line('CLIENT_INITIAL_ROUTE_RESOLVED', 'route=/portfolio'),
  ];

  it('reports performance not opened when Rentabilidade was never mounted', () => {
    const result = classifyNavigationTrace(base);
    expect(result.exitCode).toBe(2);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV05_PERFORMANCE_NOT_OPENED');
  });

  it('reports workbench not opened when Rentabilidade mounted but the workbench did not', () => {
    const result = classifyNavigationTrace([...base, line('PERFORMANCE_ROUTE_MOUNTED')]);
    expect(result.exitCode).toBe(2);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_WORKBENCH_NOT_OPENED');
  });

  it('reports filter not selected', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
    ]);
    expect(result.exitCode).toBe(3);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV05_TRANSFER_FILTER_NOT_SELECTED');
  });

  it('reports transfer detail not opened', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
    ]);
    expect(result.exitCode).toBe(4);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_TRANSFER_DETAIL_NOT_OPENED');
  });

  it('reports route mount failure when no render branch exists', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
      line('TRANSFER_EVIDENCE_ROUTE_MOUNTED', 'gap=evg_x ticker=ITSA4'),
    ]);
    expect(result.exitCode).toBe(5);
  });

  it('reports detail load failure when the branch never becomes READY', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
      line('TRANSFER_EVIDENCE_ROUTE_MOUNTED'),
      line('TRANSFER_EVIDENCE_RENDER_BRANCH', 'branch=LOADING'),
    ]);
    expect(result.exitCode).toBe(6);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_TRANSFER_DETAIL_LOAD_FAILURE');
  });

  it('reports preview view mount failure', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
      line('TRANSFER_EVIDENCE_ROUTE_MOUNTED'),
      line('TRANSFER_EVIDENCE_RENDER_BRANCH', 'branch=READY'),
      line('TRANSFER_EVIDENCE_DETAIL_LOADED'),
    ]);
    expect(result.exitCode).toBe(7);
  });

  it('validates the full navigation chain', () => {
    const result = classifyNavigationTrace([
      ...base,
      line('PERFORMANCE_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_ROUTE_MOUNTED'),
      line('EVIDENCE_WORKBENCH_FILTER_SELECTED', 'category=TRANSFERS'),
      line('TRANSFER_EVIDENCE_ROUTE_MOUNTED'),
      line('TRANSFER_EVIDENCE_RENDER_BRANCH', 'branch=READY'),
      line('TRANSFER_EVIDENCE_DETAIL_LOADED'),
      line('TRANSFER_COST_PREVIEW_VIEW_MOUNTED'),
      line('PREVIEW_UI_RENDERED'),
    ]);
    expect(result.exitCode).toBe(0);
    expect(result.verdict).toBe('APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED');
    expect(result.sessionId).toBe('cs-1');
  });

  it('prioritises bridge failure and build mismatch', () => {
    expect(classifyNavigationTrace([...base, line('CLIENT_TRACE_BRIDGE_UNAVAILABLE')]).exitCode).toBe(8);
    expect(classifyNavigationTrace([...base, line('CLIENT_BUILD_MISMATCH')]).exitCode).toBe(9);
  });
});

describe('HV04-R1 — buffer integrity', () => {
  it('records navigation events in order', () => {
    traceClientEvent('PERFORMANCE_ROUTE_MOUNTED');
    traceClientEvent('EVIDENCE_WORKBENCH_ROUTE_MOUNTED');
    traceClientEvent('TRANSFER_EVIDENCE_ROUTE_MOUNTED');
    expect(getClientTraceEntries().map((entry) => entry.event)).toEqual([
      'PERFORMANCE_ROUTE_MOUNTED',
      'EVIDENCE_WORKBENCH_ROUTE_MOUNTED',
      'TRANSFER_EVIDENCE_ROUTE_MOUNTED',
    ]);
  });
});
