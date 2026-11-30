import { describe, it, expect, beforeEach } from "vitest";
import {
  clearActiveToken,
  getActiveTokenForQueue,
  getLatestActiveToken,
  readActiveTokens,
  saveActiveToken,
} from "@/lib/activeTokenStorage";

describe("activeTokenStorage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves, retrieves by queueId, and clears active tokens", () => {
    const now = Date.now();
    saveActiveToken({
      queueId: "q-1",
      visitorId: "v-1",
      tokenNumber: 12,
      queueName: "City Clinic",
      joinedAt: now,
    });

    expect(getActiveTokenForQueue("q-1")?.tokenNumber).toBe(12);
    expect(getLatestActiveToken()?.visitorId).toBe("v-1");

    clearActiveToken("q-1");
    expect(getActiveTokenForQueue("q-1")).toBeNull();
    expect(getLatestActiveToken()).toBeNull();
  });

  it("expires tokens older than 12 hours", () => {
    const old = Date.now() - 13 * 60 * 60 * 1000;
    saveActiveToken({
      queueId: "q-old",
      visitorId: "v-old",
      tokenNumber: 3,
      queueName: "Old Queue",
      joinedAt: old,
    });

    expect(readActiveTokens(Date.now())).toEqual([]);
  });
});
