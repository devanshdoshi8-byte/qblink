import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const now = new Date();
const tenMinsAgo = new Date(now.getTime() - 10 * 60_000).toISOString();
const twentyMinsAgo = new Date(now.getTime() - 20 * 60_000).toISOString();
const thirtyMinsAgo = new Date(now.getTime() - 30 * 60_000).toISOString();

const mockBusinesses = [
  { id: "b1", name: "Acme Clinic", category: "Healthcare", created_at: now.toISOString() },
  { id: "b2", name: "Byte Cafe", category: "Food", created_at: now.toISOString() },
];

const mockCustomers = [
  { created_at: now.toISOString() },
  { created_at: now.toISOString() },
  { created_at: now.toISOString() },
];

const mockQueues = [
  { id: "q1", name: "Main Desk", status: "active", business_id: "b1", updated_at: now.toISOString() },
  { id: "q2", name: "Express", status: "active", business_id: "b2", updated_at: now.toISOString() },
];

const mockVisitors = [
  { queue_id: "q1", status: "served", joined_at: thirtyMinsAgo, served_at: tenMinsAgo },
  { queue_id: "q1", status: "served", joined_at: twentyMinsAgo, served_at: tenMinsAgo },
  { queue_id: "q1", status: "no_show", joined_at: tenMinsAgo, served_at: null },
  { queue_id: "q2", status: "served", joined_at: twentyMinsAgo, served_at: tenMinsAgo },
];

vi.mock("@/integrations/supabase/client", () => {
  const createChannel = () => {
    const ch = {
      on: () => ch,
      subscribe: () => ch,
    };
    return ch;
  };

  const withLimit = <T,>(res: T) => {
    const p = Promise.resolve(res) as Promise<T> & { limit: () => Promise<T> };
    p.limit = () => p;
    return p;
  };

  return {
    supabase: {
      channel: createChannel,
      removeChannel: vi.fn(),
      from: (table: string) => {
        if (table === "businesses") {
          return {
            select: (_cols: string, opts?: { count?: string; head?: boolean }) =>
              opts?.head
                ? Promise.resolve({ count: mockBusinesses.length, data: null })
                : withLimit({ data: mockBusinesses }),
          };
        }
        if (table === "customer_profiles") {
          return {
            select: (_cols: string, opts?: { count?: string; head?: boolean }) =>
              opts?.head
                ? Promise.resolve({ count: mockCustomers.length, data: null })
                : withLimit({ data: mockCustomers }),
          };
        }
        if (table === "queues") {
          return {
            select: () => withLimit({ data: mockQueues }),
            update: () => ({ in: () => Promise.resolve({ data: null }) }),
          };
        }
        if (table === "queue_visitors") {
          return {
            select: () => ({
              gte: () => withLimit({ data: mockVisitors }),
            }),
          };
        }
        return { select: () => withLimit({ data: [] }) };
      },
    },
  };
});

vi.mock("@/components/admin/AdminLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/admin/AdminOnboardingChecklist", () => ({
  default: () => null,
}));

vi.mock("@/components/reactbits/MagicBento", () => ({
  default: ({ cards }: { cards: Array<{ id: string; label: string; value: string | number }> }) => (
    <div>
      {cards.map((c) => (
        <div key={c.id} data-testid={`kpi-${c.id}`}>
          {c.label}: {c.value}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="responsive-chart" style={{ width: 600, height: 240 }}>
        {children}
      </div>
    ),
  };
});

import AdminOverview from "@/pages/admin/AdminOverview";

describe("AdminOverview graphs and insights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads overview data without runtime errors and populates insights and all 4 charts", async () => {
    render(<AdminOverview />);

    await waitFor(() => {
      expect(screen.getAllByText("Acme Clinic").length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByTestId("kpi-total-businesses")).toHaveTextContent("2");
    expect(screen.getByTestId("kpi-total-customers")).toHaveTextContent("3");
    expect(screen.getByTestId("kpi-served-today")).toHaveTextContent("3");

    // Insights populated
    expect(screen.getByText("3 tokens today")).toBeInTheDocument();
    expect(screen.getByText("Main Desk")).toBeInTheDocument();
    expect(screen.getByText("Express")).toBeInTheDocument();
    expect(screen.getAllByText("Healthcare").length).toBeGreaterThanOrEqual(2);

    // Industry distribution chart legend populated (not empty state)
    expect(screen.queryByText("No data yet")).not.toBeInTheDocument();
    expect(screen.getAllByText("50%").length).toBeGreaterThanOrEqual(2);

    // All 4 chart containers rendered
    expect(screen.getByText("Platform Growth")).toBeInTheDocument();
    expect(screen.getByText("Industry Distribution")).toBeInTheDocument();
    expect(screen.getByText("Daily Queue Activity")).toBeInTheDocument();
    expect(screen.getByText("Peak Usage Hours")).toBeInTheDocument();
    expect(screen.getAllByTestId("responsive-chart")).toHaveLength(4);
  });
});
