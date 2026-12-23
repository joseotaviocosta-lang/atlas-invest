/**
 * APP-26H-R1-HV01 — provider resilience primitives (pure, injectable clock/sleep).
 * Budget reservation happens at the effective HTTP dispatch point; counters
 * distinguish reserved budget from observed transport outcomes. A circuit
 * breaker per provider instance stops further dispatches after repeated 429s.
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

export class ProviderCircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private consecutiveRateLimits = 0;
  private openedAtMs = 0;
  private cooldownMs: number;
  private readonly threshold: number;
  private readonly defaultCooldownMs: number;
  private readonly now: () => number;
  private probeInFlight = false;

  constructor(options: CircuitBreakerOptions = {}) {
    this.threshold = options.failureThreshold ?? 3;
    this.defaultCooldownMs = options.cooldownMs ?? 30_000;
    this.cooldownMs = this.defaultCooldownMs;
    this.now = options.now ?? (() => Date.now());
  }

  getState(): CircuitState {
    if (this.state === 'OPEN' && this.now() - this.openedAtMs >= this.cooldownMs) {
      return 'HALF_OPEN';
    }
    return this.state;
  }

  /** Returns true when a dispatch may proceed (consuming the half-open probe slot). */
  tryAcquire(): boolean {
    const s = this.getState();
    if (s === 'CLOSED') return true;
    if (s === 'HALF_OPEN') {
      if (this.probeInFlight) return false;
      this.state = 'HALF_OPEN';
      this.probeInFlight = true;
      return true;
    }
    return false;
  }

  recordSuccess(): void {
    this.consecutiveRateLimits = 0;
    this.probeInFlight = false;
    this.state = 'CLOSED';
    this.cooldownMs = this.defaultCooldownMs;
  }

  recordRateLimited(retryAfterSeconds?: number): void {
    this.consecutiveRateLimits += 1;
    this.probeInFlight = false;
    const mustOpen = retryAfterSeconds !== undefined || this.consecutiveRateLimits >= this.threshold;
    if (mustOpen) {
      this.state = 'OPEN';
      this.openedAtMs = this.now();
      this.cooldownMs =
        retryAfterSeconds !== undefined ? retryAfterSeconds * 1000 : this.defaultCooldownMs;
    } else if (this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.openedAtMs = this.now();
    }
  }

  recordOtherFailure(): void {
    // Non-429 failures neither open nor close the circuit.
    this.probeInFlight = false;
    if (this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.openedAtMs = this.now();
    }
  }
}

export interface HttpBudgetSnapshot {
  readonly limit: number;
  readonly reserved: number;
  readonly dispatchAttempts: number;
  readonly responsesReceived: number;
  readonly timeouts: number;
  readonly transportFailures: number;
  readonly retries: number;
  readonly rateLimitedResponses: number;
  readonly remaining: number;
}

/**
 * Execution-scoped HTTP budget. Reservation is atomic (synchronous) and must
 * happen BEFORE dispatch; transport outcomes are recorded at the fetch site.
 */
export class HttpRequestBudget {
  private reserved = 0;
  private dispatchAttempts = 0;
  private responsesReceived = 0;
  private timeouts = 0;
  private transportFailures = 0;
  private retries = 0;
  private rateLimitedResponses = 0;

  constructor(readonly limit: number) {}

  reserve(n = 1): boolean {
    if (this.reserved + n > this.limit) return false;
    this.reserved += n;
    return true;
  }

  recordDispatch(isRetry = false): void {
    this.dispatchAttempts += 1;
    if (isRetry) this.retries += 1;
  }

  recordResponse(status: number): void {
    this.responsesReceived += 1;
    if (status === 429) this.rateLimitedResponses += 1;
  }

  recordTimeout(): void {
    this.timeouts += 1;
  }

  recordTransportFailure(): void {
    this.transportFailures += 1;
  }

  snapshot(): HttpBudgetSnapshot {
    return {
      limit: this.limit,
      reserved: this.reserved,
      dispatchAttempts: this.dispatchAttempts,
      responsesReceived: this.responsesReceived,
      timeouts: this.timeouts,
      transportFailures: this.transportFailures,
      retries: this.retries,
      rateLimitedResponses: this.rateLimitedResponses,
      remaining: Math.max(0, this.limit - this.reserved),
    };
  }
}

/** Execution-scoped budget holder (single active execution is enforced by callers). */
let activeBudget: HttpRequestBudget | null = null;

export function beginHttpBudget(limit: number): HttpRequestBudget {
  activeBudget = new HttpRequestBudget(limit);
  return activeBudget;
}

export function currentHttpBudget(): HttpRequestBudget | null {
  return activeBudget;
}

export function endHttpBudget(): HttpBudgetSnapshot | null {
  const b = activeBudget;
  activeBudget = null;
  return b ? b.snapshot() : null;
}

/**
 * Fetch wrapper that enforces reservation BEFORE dispatch and records the
 * transport outcome. Returns null sentinel via thrown BudgetExhaustedError —
 * callers convert it to a per-asset unavailable entry (never dispatched).
 */
export class HttpBudgetExhaustedError extends Error {
  constructor() {
    super('HTTP budget exhausted before dispatch');
    this.name = 'HttpBudgetExhaustedError';
  }
}

export async function instrumentedFetch(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit | undefined,
  options: { isRetry?: boolean } = {},
): Promise<Response> {
  const budget = activeBudget;
  if (budget) {
    if (!budget.reserve(1)) throw new HttpBudgetExhaustedError();
    budget.recordDispatch(options.isRetry ?? false);
  }
  try {
    const res = await fetchFn(url, init);
    budget?.recordResponse(res.status);
    return res;
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    if (isTimeout) budget?.recordTimeout();
    else budget?.recordTransportFailure();
    throw err;
  }
}

/**
 * Parses a Retry-After header value (delta-seconds or HTTP-date).
 * Returns whole seconds to wait, or null when absent/invalid.
 */
export function parseRetryAfter(raw: string | null | undefined, nowMs: number): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  // Only HTTP-date forms (IMF-fixdate / RFC850 / asctime) are accepted here;
  // loose Date.parse inputs (e.g. "-5", "45x") are invalid Retry-After values.
  if (!/(GMT|UTC|UT)\b/i.test(trimmed) && !/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(trimmed)) {
    return null;
  }
  const when = Date.parse(trimmed);
  if (!Number.isFinite(when)) return null;
  return Math.max(0, Math.ceil((when - nowMs) / 1000));
}
