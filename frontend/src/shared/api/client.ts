// The one way the SPA calls the API (api-conventions.md §2, §6, §7).
//
// - Every request times out after 20 s.
// - GET is retried with backoff for up to 60 s, then waits for the
//   Retry Connection button. Another method is retried the same way only
//   when the caller says it is safe (`retry`): checkout, with its
//   Idempotency-Key. Nothing else is retried automatically.
// - A non-2xx answer becomes an ApiError carrying the backend's error code.
// - A 401 is reported to the handler auth registers, then thrown as usual.

import { track } from './coldStart';
import { isColdStartFailure, isRetryable, nextDelayMs, parseRetryAfter, REQUEST_TIMEOUT_MS, type Failure } from './retry';

/** API base, `/api` on the same origin unless the build says otherwise. */
export const API_BASE: string = import.meta.env.VITE_API_URL ?? '/api';

/** A failed API call. `status` is 0 when no answer came back at all. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: unknown;

  constructor(status: number, code: string, requestId: string | null = null, details: unknown = undefined) {
    super(`API ${status} ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

/** Codes for calls that never got an answer; the backend's own codes are UPPER_SNAKE_CASE too. */
export const NETWORK_ERROR = 'NETWORK_ERROR';
export const TIMEOUT = 'TIMEOUT';

let onUnauthorized: (() => void) | null = null;

/** Auth registers what happens on a 401 (api-conventions.md §6). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  /** Extra request headers, such as Idempotency-Key. */
  headers?: Record<string, string>;
  /**
   * Retry a non-GET call like a GET (api-conventions.md §7). Only for a
   * request the server deduplicates: checkout with the same Idempotency-Key.
   */
  retry?: boolean;
}

type Attempt = { ok: true; response: Response } | { ok: false; failure: Failure; response?: Response };

async function attempt(url: string, init: RequestInit, signal?: AbortSignal): Promise<Attempt> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetch(url, { ...init, signal: combined });
    if (response.ok) return { ok: true, response };
    return { ok: false, failure: { kind: 'status', status: response.status }, response };
  } catch (err) {
    if (signal?.aborted) throw err; // the caller cancelled: not a failure to retry
    return { ok: false, failure: timeout.aborted ? { kind: 'timeout' } : { kind: 'network' } };
  }
}

async function toApiError(result: Extract<Attempt, { ok: false }>): Promise<ApiError> {
  const { failure, response } = result;
  if (failure.kind === 'timeout') return new ApiError(0, TIMEOUT);
  if (failure.kind === 'network' || !response) return new ApiError(0, NETWORK_ERROR);
  let code = `HTTP_${response.status}`;
  let requestId = response.headers.get('X-Request-ID');
  let details: unknown;
  try {
    const body: unknown = await response.json();
    const error = (body as { error?: { code?: unknown; requestId?: unknown; details?: unknown } } | null)?.error;
    if (typeof error?.code === 'string') code = error.code;
    if (typeof error?.requestId === 'string') requestId = error.requestId;
    details = error?.details;
  } catch {
    // Not our JSON shape (a proxy page during a cold start, for example).
  }
  return new ApiError(response.status, code, requestId, details);
}

async function parseBody<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/**
 * Calls `API_BASE + path` and returns the parsed JSON body (undefined for
 * 204). Throws ApiError for any failure the caller should show.
 */
export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = (opts.method ?? 'GET').toUpperCase();
  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    headers: {
      ...opts.headers,
      Accept: 'application/json',
      ...(opts.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  };
  const url = API_BASE + path;

  const retried = method === 'GET' || opts.retry === true;
  if (!retried) {
    const result = await attempt(url, init, opts.signal);
    if (result.ok) return parseBody<T>(result.response);
    throw await fail(result);
  }

  const tracker = track();
  try {
    const startedAt = Date.now();
    for (let n = 0; ; n++) {
      const result = await attempt(url, init, opts.signal);
      if (result.ok) return await parseBody<T>(result.response);
      if (!isRetryable(method, result.failure, opts.retry)) throw await fail(result);

      const retryAfter = parseRetryAfter(result.response?.headers.get('Retry-After') ?? null, Date.now());
      const delay = nextDelayMs({ attempt: n, elapsedMs: Date.now() - startedAt, retryAfterMs: retryAfter });
      const coldStart = isColdStartFailure(result.failure);
      if (delay === null) {
        // A 429 that outlasts the window is an answer, not a sleeping backend.
        if (!coldStart) throw await fail(result);
        await tracker.waitForManualRetry(opts.signal);
        continue;
      }
      // Counts toward the banner only while the backend looks asleep; a 429
      // wait and the attempt after it do not (api-conventions.md §5).
      tracker.setCounted(coldStart);
      await tracker.sleep(delay, opts.signal);
    }
  } finally {
    tracker.done();
  }
}

async function fail(result: Extract<Attempt, { ok: false }>): Promise<ApiError> {
  const error = await toApiError(result);
  if (error.status === 401) onUnauthorized?.();
  return error;
}
