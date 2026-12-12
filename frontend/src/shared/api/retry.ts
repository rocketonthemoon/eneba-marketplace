// Retry rules for API calls (api-conventions.md §7). Pure functions, so the
// rules can be read and checked without a browser.

/** Each single request gives up after this long. */
export const REQUEST_TIMEOUT_MS = 20_000;

/** Automatic retries stop this long after the first attempt. */
export const RETRY_WINDOW_MS = 60_000;

/** What happened on one attempt that did not succeed. */
export type Failure =
  | { kind: 'network' } // no answer at all: offline, DNS, reset, or a sleeping backend
  | { kind: 'timeout' } // no answer within REQUEST_TIMEOUT_MS
  | { kind: 'status'; status: number };

/**
 * Whether a failed attempt may be tried again automatically. Only GET is,
 * plus a call the server deduplicates (`idempotent`: checkout with the same
 * Idempotency-Key); PATCH, DELETE, reveal, logout and the like wait for the
 * buyer to click again. A 4xx other than 408 or 429 can never change, so it
 * is never retried.
 */
export function isRetryable(method: string, failure: Failure, idempotent = false): boolean {
  if (method.toUpperCase() !== 'GET' && !idempotent) return false;
  if (failure.kind !== 'status') return true;
  const { status } = failure;
  return status === 408 || status === 429 || status >= 500;
}

/**
 * A 429 means "slow down", not "the backend is asleep": the SPA waits the
 * Retry-After time and does not show the cold-start banner for it.
 */
export function isColdStartFailure(failure: Failure): boolean {
  return failure.kind !== 'status' || failure.status !== 429;
}

/**
 * Exponential backoff with ±25% jitter: about 1 s, 2 s, 4 s … for attempt
 * 0, 1, 2 … `random` returns a number in [0, 1).
 */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const base = 1000 * 2 ** attempt;
  return Math.round(base * (0.75 + 0.5 * random()));
}

/**
 * Reads a Retry-After header, either seconds or an HTTP date, as
 * milliseconds from `now`. Returns null when it is missing or unreadable.
 */
export function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}

/**
 * How long to wait before the next attempt, or null when automatic retries
 * must stop. Backoff waits are cut short so the last attempt lands at the
 * 60 s mark; retries stop only once that mark has passed. A Retry-After that
 * ends past the window stops them too: waiting is the server's answer.
 */
export function nextDelayMs(opts: {
  attempt: number;
  elapsedMs: number;
  retryAfterMs: number | null;
  random?: () => number;
}): number | null {
  const remaining = RETRY_WINDOW_MS - opts.elapsedMs;
  if (remaining <= 0) return null;
  if (opts.retryAfterMs !== null) return opts.retryAfterMs >= remaining ? null : opts.retryAfterMs;
  return Math.min(backoffMs(opts.attempt, opts.random), remaining);
}
