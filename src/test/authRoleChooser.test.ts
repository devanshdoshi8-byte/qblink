import { describe, it, expect } from "vitest";
import { isAllowedGoogleAdminEmail } from "@/lib/auth/authService";

describe("isAllowedGoogleAdminEmail", () => {
  it("allows only vihaan9820@gmail.com and devanshdoshi8@gmail.com", () => {
    expect(isAllowedGoogleAdminEmail("vihaan9820@gmail.com")).toBe(true);
    expect(isAllowedGoogleAdminEmail("Vihaan9820@Gmail.com ")).toBe(true);
    expect(isAllowedGoogleAdminEmail("devanshdoshi8@gmail.com")).toBe(true);
    expect(isAllowedGoogleAdminEmail("DEVANSHDOSHI8@GMAIL.COM")).toBe(true);
  });

  it("rejects other emails and empty values", () => {
    expect(isAllowedGoogleAdminEmail("someone@gmail.com")).toBe(false);
    expect(isAllowedGoogleAdminEmail("admin@qblink.tech")).toBe(false);
    expect(isAllowedGoogleAdminEmail(null)).toBe(false);
    expect(isAllowedGoogleAdminEmail(undefined)).toBe(false);
    expect(isAllowedGoogleAdminEmail("")).toBe(false);
  });
});
