/**
 * APP-23D-R3B-R3-HV04-R1 — frontend build identity.
 *
 * The value is injected at build time by `vite.config.ts` from
 * `apps/atlas-app/runtime/frontend-identity.json`, which is produced by
 * `scripts/package-desktop-runtime.ts` from the same source fingerprint used by
 * the BUILD-01 provenance chain. The frontend therefore knows **its own**
 * identity instead of inferring it from the backend.
 */

interface FrontendIdentity {
  buildId: string;
  fingerprint: string;
  commit: string;
  appVersion: string;
}

function readEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const value = env?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : 'unknown';
}

export const frontendIdentity: FrontendIdentity = {
  buildId: readEnv('VITE_ATLAS_BUILD_ID'),
  fingerprint: readEnv('VITE_ATLAS_FRONTEND_FINGERPRINT'),
  commit: readEnv('VITE_ATLAS_GIT_COMMIT'),
  appVersion: readEnv('VITE_ATLAS_APP_VERSION') === 'unknown' ? '0.4.0' : readEnv('VITE_ATLAS_APP_VERSION'),
};

export function shortIdentity(value: string, keep = 8): string {
  if (!value || value === 'unknown') return 'unknown';
  return value.length > keep ? `${value.slice(0, keep)}…` : value;
}

export type BuildMatch = 'MATCH' | 'MISMATCH' | 'UNKNOWN';

/** Compare the loaded frontend build with the runtime/API build id. */
export function compareBuildIdentity(
  frontendBuildId: string | null | undefined,
  runtimeBuildId: string | null | undefined,
): BuildMatch {
  if (!frontendBuildId || !runtimeBuildId) return 'UNKNOWN';
  if (frontendBuildId === 'unknown' || runtimeBuildId === 'unknown') return 'UNKNOWN';
  return frontendBuildId === runtimeBuildId ? 'MATCH' : 'MISMATCH';
}

export interface DomMarkerTarget {
  setAttribute(name: string, value: string): void;
}

/**
 * HV04-R1 root DOM markers — short, non-sensitive, inspectable locally.
 * Extracted so it can be unit tested without a DOM.
 */
export function applyDomIdentityMarkers(
  target: DomMarkerTarget,
  sessionId: string,
  windowLabel: string,
): void {
  target.setAttribute('data-atlas-build-id', frontendIdentity.buildId);
  target.setAttribute('data-atlas-frontend-fingerprint', shortIdentity(frontendIdentity.fingerprint));
  target.setAttribute('data-atlas-client-session-id', sessionId);
  target.setAttribute('data-atlas-window-label', windowLabel);
}
