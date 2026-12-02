import { describe, it, expect } from "vitest";
import {
  INACTIVITY_PAUSE_MS,
  computeActiveAvgWaitMinutes,
  getLastQueueActivityMs,
  isQueueInactiveForPause,
  shouldCancelAvgWait,
  filterRowsAfterInactivityGap,
} from "@/lib/queueInactivity";

describe("queueInactivity", () => {
  const now = new Date("2026-11-27T12:00:00.000Z").getTime();

  it("uses 60 minutes as the inactivity threshold", () => {
    expect(INACTIVITY_PAUSE_MS).toBe(60 * 60 * 1000);
  });

  it("finds latest activity across queue updated_at and visitor timestamps", () => {
    const queue = {
      status: "active",
      updated_at: "2026-11-27T10:30:00.000Z",
    };
    const visitors = [
      {
        status: "served",
        joined_at: "2026-11-27T10:40:00.000Z",
        served_at: "2026-11-27T11:10:00.000Z",
      },
    ];
    expect(getLastQueueActivityMs(queue, visitors)).toBe(
      new Date("2026-11-27T11:10:00.000Z").getTime()
    );
  });

  it("never flags queues for inactivity auto-pause", () => {
    const staleQueue = {
      status: "active",
      updated_at: new Date(now - 61 * 60 * 1000).toISOString(),
    };
    const freshQueue = {
      status: "active",
      updated_at: new Date(now - 45 * 60 * 1000).toISOString(),
    };
    expect(isQueueInactiveForPause(staleQueue, [], now)).toBe(false);
    expect(isQueueInactiveForPause(freshQueue, [], now)).toBe(false);
    expect(
      isQueueInactiveForPause({ ...staleQueue, status: "paused" }, [], now)
    ).toBe(false);
  });

  it("never cancels avg wait calculation due to pause, close, or inactivity", () => {
    expect(shouldCancelAvgWait({ status: "paused" }, [], now)).toBe(false);
    expect(shouldCancelAvgWait({ status: "closed" }, [], now)).toBe(false);
    expect(
      shouldCancelAvgWait(
        { status: "active", updated_at: new Date(now - 65 * 60 * 1000).toISOString() },
        [],
        now
      )
    ).toBe(false);
    expect(
      shouldCancelAvgWait(
        { status: "active", updated_at: new Date(now - 10 * 60 * 1000).toISOString() },
        [],
        now
      )
    ).toBe(false);
  });

  it("preserves all visitor rows without voiding across inactivity gaps", () => {
    const queue = {
      status: "active",
      updated_at: new Date(now - 2 * 60 * 1000).toISOString(),
    };
    const oldSessionRow = {
      id: "old",
      status: "served",
      joined_at: new Date(now - 150 * 60 * 1000).toISOString(),
      served_at: new Date(now - 120 * 60 * 1000).toISOString(),
    };
    const currentSessionRow = {
      id: "new",
      status: "served",
      joined_at: new Date(now - 10 * 60 * 1000).toISOString(),
      served_at: new Date(now - 2 * 60 * 1000).toISOString(),
    };

    const filtered = filterRowsAfterInactivityGap(
      [oldSessionRow, currentSessionRow],
      queue,
      now
    );
    expect(filtered).toEqual([oldSessionRow, currentSessionRow]);
    expect(filterRowsAfterInactivityGap([oldSessionRow], queue, now)).toEqual([oldSessionRow]);
  });

  it("excludes >60m outlier wait durations from computeActiveAvgWaitMinutes", () => {
    const now = Date.now();
    const rows = [
      {
        status: "served",
        joined_at: new Date(now - 10 * 60 * 1000).toISOString(),
        served_at: new Date(now).toISOString(), // 10m
      },
      {
        status: "served",
        joined_at: new Date(now - 300 * 60 * 1000).toISOString(),
        served_at: new Date(now).toISOString(), // 300m outlier -> excluded
      },
    ];
    expect(computeActiveAvgWaitMinutes(rows)).toBe(10);
  });

  it("computes the exact same avg wait time regardless of whether a live queue is passed", () => {
    const now = Date.now();
    const rows = [
      {
        queue_id: "q1",
        status: "served",
        joined_at: new Date(now - 180 * 60 * 1000).toISOString(),
        served_at: new Date(now - 140 * 60 * 1000).toISOString(), // 40m earlier session
      },
      {
        queue_id: "q1",
        status: "served",
        joined_at: new Date(now - 8 * 60 * 1000).toISOString(),
        served_at: new Date(now - 2 * 60 * 1000).toISOString(), // 6m current session
      },
    ];
    expect(computeActiveAvgWaitMinutes(rows, 60, undefined, now)).toBe(23);
    expect(
      computeActiveAvgWaitMinutes(rows, 60, { status: "active", updated_at: new Date(now - 2 * 60 * 1000).toISOString() }, now)
    ).toBe(23);
  });
});
