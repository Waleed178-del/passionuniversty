import { describe, expect, it } from "vitest";
import {
  LENDABLE_CONDITIONS,
  LOAN_RULES,
  canRenew,
  daysOverdue,
  isOverdue,
} from "@/lib/library.schemas";

const day = 24 * 60 * 60 * 1000;
const at = (isoDay: string) => new Date(`${isoDay}T12:00:00Z`);

describe("overdue is derived, never stored", () => {
  it("allows a three day grace period", () => {
    expect(isOverdue("2026-01-10", at("2026-01-12"))).toBe(false);
    expect(isOverdue("2026-01-10", at("2026-01-13"))).toBe(false);
    expect(isOverdue("2026-01-10", at("2026-01-14"))).toBe(true);
  });

  it("counts the days past the due date", () => {
    expect(daysOverdue("2026-01-10", at("2026-01-05"))).toBe(0);
    expect(daysOverdue("2026-01-10", at("2026-01-15"))).toBe(5);
  });
});

describe("damaged and withdrawn copies are never lendable", () => {
  it("only good and worn copies can leave the shelf", () => {
    expect(LENDABLE_CONDITIONS).toEqual(["good", "worn"]);
    for (const bad of ["damaged", "missing", "withdrawn"] as const) {
      expect(LENDABLE_CONDITIONS.includes(bad)).toBe(false);
    }
  });
});

describe("renewal rules", () => {
  const base = {
    status: "active",
    dueOn: new Date(Date.now() + 5 * day).toISOString().slice(0, 10),
    renewals: 0,
    reservationsWaiting: 0,
    isStaff: false,
  };

  it("permits a student two renewals", () => {
    expect(canRenew({ ...base, renewals: 1 })).toBe(true);
    expect(canRenew({ ...base, renewals: 2 })).toBe(false);
    expect(LOAN_RULES.student.maxRenewals).toBe(2);
  });

  it("refuses while someone is waiting for the title", () => {
    expect(canRenew({ ...base, reservationsWaiting: 1 })).toBe(false);
  });

  it("refuses an overdue or closed loan", () => {
    const past = new Date(Date.now() - 2 * day).toISOString().slice(0, 10);
    expect(canRenew({ ...base, dueOn: past })).toBe(false);
    expect(canRenew({ ...base, status: "returned" })).toBe(false);
  });

  it("gives staff longer loans and more items", () => {
    expect(LOAN_RULES.staff.days).toBe(42);
    expect(LOAN_RULES.staff.maxItems).toBe(10);
    expect(canRenew({ ...base, isStaff: true, renewals: 9 })).toBe(true);
  });
});
