import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  EMERGENCY_COPY,
  isEmergencyEligible,
  isHospitalCategory,
  isMedicalCategory,
  sortMedicalWaitingRows,
} from "@/lib/emergencyMode";
import { EmergencyModeNotice } from "@/components/EmergencyModeNotice";

describe("Emergency Mode eligibility", () => {
  it("keeps medical category helpers strict", () => {
    expect(isMedicalCategory("Clinic")).toBe(true);
    expect(isMedicalCategory("  HOSPITAL ")).toBe(true);
    expect(isMedicalCategory("Restaurant")).toBe(false);
    expect(isHospitalCategory("Hospital")).toBe(true);
    expect(isHospitalCategory("Clinic")).toBe(false);
  });

  it("enables Emergency Mode for all clinics and hospitals only", () => {
    expect(isEmergencyEligible("Clinic", false)).toBe(true);
    expect(isEmergencyEligible("  clinic  ", null)).toBe(true);
    expect(isEmergencyEligible("Hospital", false)).toBe(true);
    expect(isEmergencyEligible("HOSPITAL", null)).toBe(true);
    expect(isEmergencyEligible("Restaurant", true)).toBe(false);
    expect(isEmergencyEligible("Salon", true)).toBe(false);
    expect(isEmergencyEligible(null, null)).toBe(false);
  });
});

describe("Emergency Mode priority ordering", () => {
  it("orders 43, 41, 42 when 43 gains priority and restores 41, 42, 43 on removal", () => {
    const base = [
      { id: "id-41", token_number: 41, joined_at: "2026-12-31T08:00:00Z", is_priority: false },
      { id: "id-42", token_number: 42, joined_at: "2026-12-31T08:01:00Z", is_priority: false },
      { id: "id-43", token_number: 43, joined_at: "2026-12-31T08:02:00Z", is_priority: false },
    ];

    const prioritised = sortMedicalWaitingRows(
      base.map((r) => (r.token_number === 43 ? { ...r, is_priority: true } : r)),
    );
    expect(prioritised.map((r) => r.token_number)).toEqual([43, 41, 42]);
    expect(sortMedicalWaitingRows(base).map((r) => r.token_number)).toEqual([41, 42, 43]);
  });
});

describe("EmergencyModeNotice", () => {
  it("renders exact waiting, prejoin, called, and compact copy", () => {
    const { rerender } = render(<EmergencyModeNotice variant="full" context="waiting" />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Emergency Mode active")).toBeInTheDocument();
    expect(
      screen.getByText("Wait times may change due to an emergency. Your token is still valid."),
    ).toBeInTheDocument();

    rerender(<EmergencyModeNotice variant="full" context="prejoin" />);
    expect(screen.getByText("Wait times may change due to an emergency.")).toBeInTheDocument();
    expect(screen.queryByText(/Your token is still valid/i)).not.toBeInTheDocument();

    rerender(<EmergencyModeNotice variant="full" context="called" />);
    expect(screen.getByText("Emergency Mode is active for this queue.")).toBeInTheDocument();

    rerender(<EmergencyModeNotice variant="compact" />);
    expect(screen.getByText(EMERGENCY_COPY.label)).toBeInTheDocument();
  });
});
