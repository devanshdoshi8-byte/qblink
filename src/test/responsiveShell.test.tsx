import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResponsiveLayout } from "@/components/layout/ResponsiveShell";

describe("ResponsiveLayout (separate Mobile vs Desktop layouts)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const mockMatchMedia = (matches: boolean) => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  };

  it("renders only the mobile layout when viewport < 768px", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 390 });
    mockMatchMedia(true);

    render(
      <ResponsiveLayout
        mobile={<div data-testid="mobile-view">Mobile</div>}
        desktop={<div data-testid="desktop-view">Desktop</div>}
      />
    );

    expect(screen.getByTestId("mobile-view")).toBeInTheDocument();
    expect(screen.queryByTestId("desktop-view")).not.toBeInTheDocument();
  });

  it("renders only the desktop layout when viewport >= 768px", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 1280 });
    mockMatchMedia(false);

    render(
      <ResponsiveLayout
        mobile={<div data-testid="mobile-view">Mobile</div>}
        desktop={<div data-testid="desktop-view">Desktop</div>}
      />
    );

    expect(screen.getByTestId("desktop-view")).toBeInTheDocument();
    expect(screen.queryByTestId("mobile-view")).not.toBeInTheDocument();
  });
});
