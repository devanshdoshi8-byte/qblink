import { describe, it, expect, vi, beforeEach } from "vitest";

const rpcMock = vi.fn();
const eqStatusMock = vi.fn();
const eqIdMock = vi.fn(() => ({ eq: eqStatusMock }));
const updateMock = vi.fn(() => ({ eq: eqIdMock }));
const fromMock = vi.fn(() => ({ update: updateMock }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => rpcMock(...args),
    from: (...args: any[]) => fromMock(...args),
  },
}));

import { resumePausedQueue } from "@/lib/resumePausedQueue";

describe("resumePausedQueue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns false for an empty queueId without calling supabase", async () => {
    expect(await resumePausedQueue("")).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("returns true when resume_paused_queue RPC returns active", async () => {
    rpcMock.mockResolvedValueOnce({ data: "active", error: null });

    const result = await resumePausedQueue("11111111-1111-1111-1111-111111111111");

    expect(result).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("resume_paused_queue", {
      p_queue_id: "11111111-1111-1111-1111-111111111111",
    });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("returns false when resume_paused_queue RPC returns closed or null", async () => {
    rpcMock.mockResolvedValueOnce({ data: "closed", error: null });
    expect(await resumePausedQueue("11111111-1111-1111-1111-111111111111")).toBe(false);

    rpcMock.mockResolvedValueOnce({ data: null, error: null });
    expect(await resumePausedQueue("11111111-1111-1111-1111-111111111111")).toBe(false);
  });

  it("falls back to direct table update when RPC is unavailable", async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: "function not found" } });
    eqStatusMock.mockResolvedValueOnce({ error: null });

    const result = await resumePausedQueue("22222222-2222-2222-2222-222222222222");

    expect(result).toBe(true);
    expect(fromMock).toHaveBeenCalledWith("queues");
    expect(eqIdMock).toHaveBeenCalledWith("id", "22222222-2222-2222-2222-222222222222");
    expect(eqStatusMock).toHaveBeenCalledWith("status", "paused");
  });

  it("returns false when both RPC and fallback update fail", async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: "function not found" } });
    eqStatusMock.mockResolvedValueOnce({ error: { message: "RLS denied" } });

    const result = await resumePausedQueue("33333333-3333-3333-3333-333333333333");

    expect(result).toBe(false);
  });
});
