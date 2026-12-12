// Cold-start tracking (US-7.4, api-conventions.md §7, edge case 8.1).
//
// The free backend sleeps and takes 10–50 s to wake. Every GET that is still
// waiting for an answer is tracked here; the banner reads the phase:
//
//   0 s   idle      skeleton loaders only
//   5 s   retrying  banner "Retrying…"
//   20 s  slow      banner adds a Retry Connection button
//   60 s  stopped   automatic retries have stopped; the button stays
//
// A GET that is waiting out a 429 is not a cold start and does not count.

export type ColdStartPhase = 'idle' | 'retrying' | 'slow' | 'stopped';

export const BANNER_AFTER_MS = 5_000;
export const BUTTON_AFTER_MS = 20_000;

/** The phase for the oldest waiting request. Pure, so it is easy to check. */
export function phaseFor(oldestElapsedMs: number | null, anyStopped: boolean): ColdStartPhase {
  if (anyStopped) return 'stopped';
  if (oldestElapsedMs === null || oldestElapsedMs < BANNER_AFTER_MS) return 'idle';
  if (oldestElapsedMs < BUTTON_AFTER_MS) return 'retrying';
  return 'slow';
}

interface Entry {
  startedAt: number;
  counted: boolean;
  stopped: boolean;
}

const entries = new Map<number, Entry>();
const wakers = new Set<() => void>();
const listeners = new Set<() => void>();
let nextId = 1;
let phase: ColdStartPhase = 'idle';
let timer: ReturnType<typeof setTimeout> | undefined;

function oldestCounted(): number | null {
  let oldest: number | null = null;
  for (const e of entries.values()) {
    if (e.counted && (oldest === null || e.startedAt < oldest)) oldest = e.startedAt;
  }
  return oldest;
}

function recompute(): void {
  const now = Date.now();
  const oldest = oldestCounted();
  const anyStopped = [...entries.values()].some((e) => e.stopped);
  const next = phaseFor(oldest === null ? null : now - oldest, anyStopped);
  if (next !== phase) {
    phase = next;
    listeners.forEach((l) => l());
  }
  clearTimeout(timer);
  timer = undefined;
  if (oldest !== null && !anyStopped) {
    const elapsed = now - oldest;
    const boundary = elapsed < BANNER_AFTER_MS ? BANNER_AFTER_MS : elapsed < BUTTON_AFTER_MS ? BUTTON_AFTER_MS : null;
    if (boundary !== null) timer = setTimeout(recompute, boundary - elapsed);
  }
}

/** One tracked GET. The client calls these as the request moves along. */
export interface Tracker {
  /** Whether this request counts toward the banner right now. */
  setCounted(counted: boolean): void;
  /** Waits `ms`, or less if the buyer clicks Retry Connection. */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  /** Automatic retries are over: waits for the Retry Connection button. */
  waitForManualRetry(signal?: AbortSignal): Promise<void>;
  /** The request is finished, one way or another. */
  done(): void;
}

function wait(ms: number | null, entry: Entry, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(t);
      wakers.delete(wake);
      signal?.removeEventListener('abort', abort);
    };
    const wake = () => {
      finish();
      entry.stopped = false;
      recompute();
      resolve();
    };
    const abort = () => {
      finish();
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const t = ms === null ? undefined : setTimeout(wake, ms);
    if (signal?.aborted) {
      abort();
      return;
    }
    wakers.add(wake);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

export function track(): Tracker {
  const id = nextId++;
  const entry: Entry = { startedAt: Date.now(), counted: true, stopped: false };
  entries.set(id, entry);
  recompute();
  return {
    setCounted(counted) {
      entry.counted = counted;
      recompute();
    },
    sleep(ms, signal) {
      return wait(ms, entry, signal);
    },
    waitForManualRetry(signal) {
      entry.stopped = true;
      recompute();
      return wait(null, entry, signal);
    },
    done() {
      entries.delete(id);
      recompute();
    },
  };
}

/** The Retry Connection button: every waiting GET tries again now. */
export function retryNow(): void {
  [...wakers].forEach((wake) => wake());
}

export function subscribeColdStart(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getColdStartPhase(): ColdStartPhase {
  return phase;
}
