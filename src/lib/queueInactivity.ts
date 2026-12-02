export const INACTIVITY_PAUSE_MS = 60 * 60 * 1000;
export const DEFAULT_INACTIVITY_MINUTES = 60;
export const MIN_INACTIVITY_MINUTES = 15;
export const MAX_INACTIVITY_MINUTES = 240;

export function clampInactivityMinutes(minutes?: number | null): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) {
    return DEFAULT_INACTIVITY_MINUTES;
  }
  return Math.min(MAX_INACTIVITY_MINUTES, Math.max(MIN_INACTIVITY_MINUTES, Math.round(minutes)));
}

export function getInactivityThresholdMs(minutes?: number | null): number {
  return clampInactivityMinutes(minutes) * 60 * 1000;
}

export function readStoredInactivityMinutes(businessId?: string | null): number {
  if (!businessId || typeof window === "undefined") return DEFAULT_INACTIVITY_MINUTES;
  try {
    const raw = localStorage.getItem(`qblink:inactivity-minutes:${businessId}`);
    if (!raw) return DEFAULT_INACTIVITY_MINUTES;
    return clampInactivityMinutes(Number(raw));
  } catch {
    return DEFAULT_INACTIVITY_MINUTES;
  }
}

export function writeStoredInactivityMinutes(businessId: string, minutes: number): void {
  if (!businessId || typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `qblink:inactivity-minutes:${businessId}`,
      String(clampInactivityMinutes(minutes))
    );
  } catch {
    // ignore storage errors
  }
}

export interface ActivityQueueLike {
  status?: string | null;
  updated_at?: string | null;
}

export interface ActivityVisitorLike {
  status?: string | null;
  joined_at?: string | null;
  called_at?: string | null;
  served_at?: string | null;
}

function parseTimestampMs(value?: string | null): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Returns the most recent activity timestamp (ms) across the queue record
 * and its visitors (join, call, or serve events).
 */
export function getLastQueueActivityMs(
  queue: ActivityQueueLike | null | undefined,
  visitors: ActivityVisitorLike[] = []
): number | null {
  let latest = parseTimestampMs(queue?.updated_at);

  for (const v of visitors) {
    const candidates = [
      parseTimestampMs(v.joined_at),
      parseTimestampMs(v.called_at),
      parseTimestampMs(v.served_at),
    ];
    for (const ts of candidates) {
      if (ts !== null && (latest === null || ts > latest)) {
        latest = ts;
      }
    }
  }

  return latest;
}

/**
 * Inactivity auto-pause has been disabled; queues stay in their current state
 * until staff changes them.
 */
export function isQueueInactiveForPause(
  _queue: ActivityQueueLike | null | undefined,
  _visitors: ActivityVisitorLike[] = [],
  _nowMs: number = Date.now(),
  _thresholdMs: number = INACTIVITY_PAUSE_MS
): boolean {
  return false;
}

/**
 * Avg wait time is never cancelled or voided by inactivity.
 */
export function shouldCancelAvgWait(
  _queue: ActivityQueueLike | null | undefined,
  _visitors: ActivityVisitorLike[] = [],
  _nowMs: number = Date.now(),
  _thresholdMs: number = INACTIVITY_PAUSE_MS
): boolean {
  return false;
}

/**
 * Returns all rows unchanged without voiding pre-inactivity rows.
 */
export function filterRowsAfterInactivityGap<T extends ActivityVisitorLike>(
  rows: T[],
  _queue?: ActivityQueueLike | null,
  _nowMs: number = Date.now(),
  _thresholdMs: number = INACTIVITY_PAUSE_MS
): T[] {
  return rows;
}

/**
 * Computes a single consistent average wait time (in minutes) for served visitors.
 */
export function computeActiveAvgWaitMinutes(
  rows: ActivityVisitorLike[],
  maxWaitMinutes: number = DEFAULT_INACTIVITY_MINUTES,
  _queue?: ActivityQueueLike | null,
  _nowMs: number = Date.now()
): number {
  const waits = getActiveWaitMinutes(rows, maxWaitMinutes);
  return waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : 0;
}

/**
 * Returns individual wait durations (in minutes) for served visitors,
 * excluding negative values and durations exceeding maxWaitMinutes.
 */
export function getActiveWaitMinutes(
  rows: ActivityVisitorLike[],
  maxWaitMinutes: number = DEFAULT_INACTIVITY_MINUTES,
  _queue?: ActivityQueueLike | null,
  _nowMs: number = Date.now()
): number[] {
  if (!rows.length) return [];

  return rows
    .filter((v) => v.status === "served" && v.served_at && v.joined_at)
    .map((v) => {
      const joined = parseTimestampMs(v.joined_at);
      const served = parseTimestampMs(v.served_at);
      if (joined === null || served === null) return NaN;
      return (served - joined) / 60000;
    })
    .filter((mins) => Number.isFinite(mins) && mins >= 0 && mins <= maxWaitMinutes);
}
