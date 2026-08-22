import { describe, expect, it } from "vitest";
import { DUE_SOON_MS, slaFilterBounds, slaState } from "./sla";

const NOW = new Date("2026-08-22T12:00:00Z").getTime();
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

describe("slaState", () => {
  it("returns null when there is no deadline", () => {
    expect(slaState(null, "open", NOW)).toBeNull();
    expect(slaState(undefined, "open", NOW)).toBeNull();
  });

  it("returns null for terminal statuses regardless of the deadline", () => {
    for (const status of ["approved", "rejected", "closed"]) {
      expect(slaState(at(-86_400_000), status, NOW)).toBeNull();
    }
  });

  it("returns null for unparseable dates", () => {
    expect(slaState("not-a-date", "open", NOW)).toBeNull();
  });

  it("marks past deadlines as overdue", () => {
    expect(slaState(at(-1), "open", NOW)).toBe("overdue");
    expect(slaState(at(-7 * 86_400_000), "in_review", NOW)).toBe("overdue");
  });

  it("marks deadlines inside the window as due soon", () => {
    expect(slaState(at(DUE_SOON_MS - 1), "open", NOW)).toBe("due_soon");
    expect(slaState(at(0), "open", NOW)).toBe("due_soon");
  });

  it("marks later deadlines as on track", () => {
    expect(slaState(at(DUE_SOON_MS + 1), "open", NOW)).toBe("on_track");
    expect(slaState(at(30 * 86_400_000), "in_review", NOW)).toBe("on_track");
  });
});

describe("slaFilterBounds", () => {
  it("overdue bounds end at now", () => {
    const { from, to } = slaFilterBounds("overdue", NOW);
    expect(from).toBe("");
    expect(to).toBe(new Date(NOW).toISOString());
  });

  it("due-soon bounds span now to now + window", () => {
    const { from, to } = slaFilterBounds("due_soon", NOW);
    expect(from).toBe(new Date(NOW).toISOString());
    expect(to).toBe(new Date(NOW + DUE_SOON_MS).toISOString());
  });
});
