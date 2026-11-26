import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { traceClientEvent } from './client-trace';

/**
 * APP-23D-R3B-R3-HV04-R1 — route + mount observability.
 *
 * Pure helpers plus two tiny hooks. No financial logic, no data fetching.
 */

export interface RouteTransition {
  previous: string | null;
  current: string;
  event: 'CLIENT_INITIAL_ROUTE_RESOLVED' | 'CLIENT_ROUTE_CHANGED' | null;
}

export function normaliseRoute(pathname: string, search: string): string {
  const path = pathname && pathname.length > 0 ? pathname : '/';
  return search ? `${path}${search}` : path;
}

/** Decide which route event (if any) a transition produces. */
export function diffRoute(previous: string | null, current: string): RouteTransition {
  if (previous === null) {
    return { previous, current, event: 'CLIENT_INITIAL_ROUTE_RESOLVED' };
  }
  if (previous === current) {
    return { previous, current, event: null };
  }
  return { previous, current, event: 'CLIENT_ROUTE_CHANGED' };
}

/** Mounted once inside the router; emits initial route + every change. */
export const RouteObservability: React.FC = () => {
  const location = useLocation();
  const current = normaliseRoute(location.pathname, location.search);
  const previous = useRef<string | null>(null);

  useEffect(() => {
    const transition = diffRoute(previous.current, current);
    previous.current = current;
    if (transition.event === 'CLIENT_INITIAL_ROUTE_RESOLVED') {
      traceClientEvent(transition.event, {
        fields: { route: transition.current, routeHash: typeof window !== 'undefined' ? window.location.hash.slice(0, 80) : '-' },
      });
    } else if (transition.event === 'CLIENT_ROUTE_CHANGED') {
      traceClientEvent(transition.event, {
        fields: { from: transition.previous ?? '-', to: transition.current, route: transition.current },
      });
    }
  }, [current]);

  return null;
};

/**
 * Emits mount/unmount events exactly once per component lifetime.
 * `fields` is evaluated at mount time so later renders cannot spam the log.
 */
export function useMountTrace(
  mountEvent: Parameters<typeof traceClientEvent>[0],
  unmountEvent: Parameters<typeof traceClientEvent>[0] | null,
  fields?: () => Record<string, unknown>,
): void {
  const captured = useRef<Record<string, unknown> | null>(null);

  useEffect(() => {
    captured.current = fields ? fields() : {};
    traceClientEvent(mountEvent, { fields: captured.current });
    return () => {
      if (unmountEvent) traceClientEvent(unmountEvent, { fields: captured.current ?? {} });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
