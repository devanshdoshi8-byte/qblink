import { describe, it, expect, beforeEach } from "vitest";
import { resolveUserDashboard, setLastActiveMode } from "@/lib/auth/roles";

describe("resolveUserDashboard", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("routes admins directly to /admin", () => {
    expect(resolveUserDashboard(["customer"], true)).toBe("/admin");
    expect(resolveUserDashboard(["admin"], false)).toBe("/admin");
  });

  it("routes single-role users to their dashboard", () => {
    expect(resolveUserDashboard(["business"], false)).toBe("/dashboard");
    expect(resolveUserDashboard(["customer"], false)).toBe("/customer-dashboard");
    expect(resolveUserDashboard([], false)).toBe("/auth");
  });

  it("respects last active mode for dual-role users", () => {
    setLastActiveMode("customer");
    expect(resolveUserDashboard(["business", "customer"], false)).toBe("/customer-dashboard");
    setLastActiveMode("business");
    expect(resolveUserDashboard(["business", "customer"], false)).toBe("/dashboard");
  });
});
