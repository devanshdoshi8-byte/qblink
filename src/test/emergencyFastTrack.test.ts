import { describe, it, expect } from "vitest";
import { computeAheadWithPriority, sortWaitingWithPriority } from "@/lib/emergencyQueue";

describe("emergencyQueue priority helpers", () => {
  it("places is_priority visitors ahead of routine waiting tokens regardless of token_number", () => {
    const waiting = [
      { id: "1", token_number: 5, is_priority: false },
      { id: "2", token_number: 12, is_priority: true },
      { id: "3", token_number: 3, is_priority: false },
      { id: "4", token_number: 10, is_priority: true },
    ];
    const sorted = sortWaitingWithPriority(waiting);
    expect(sorted.map((v) => v.token_number)).toEqual([10, 12, 3, 5]);
  });

  it("includes priority visitors ahead in aheadCount for routine patients and flags hasPriorityAhead", () => {
    const rows = [
      { id: "a", token_number: 2, status: "called", is_priority: true },
      { id: "b", token_number: 3, status: "waiting", is_priority: false },
      { id: "c", token_number: 4, status: "waiting", is_priority: false },
      { id: "d", token_number: 9, status: "waiting", is_priority: true },
    ];

    const res = computeAheadWithPriority(rows, 4, "c");
    expect(res.ahead).toBe(2); // #3 (routine) and #9 (priority) are ahead of #4
    expect(res.hasPriorityAhead).toBe(true);
  });

  it("does not flag routine patients as priority ahead for an emergency patient", () => {
    const rows = [
      { id: "b", token_number: 3, status: "waiting", is_priority: false },
      { id: "d", token_number: 9, status: "waiting", is_priority: true },
    ];

    const res = computeAheadWithPriority(rows, 9, "d");
    expect(res.ahead).toBe(0);
    expect(res.hasPriorityAhead).toBe(false);
  });
});
