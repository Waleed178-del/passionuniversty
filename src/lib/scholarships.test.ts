import { describe, expect, it } from "vitest";
import { APPEAL_WINDOW_DAYS, awardAmount, canAppeal } from "@/lib/scholarships.schemas";

describe("scholarship amounts", () => {
  it("takes a percentage of the term tuition", () => {
    expect(awardAmount("percentage", 25, 1000)).toBe(250);
  });

  it("never exceeds the tuition billed for the term", () => {
    expect(awardAmount("fixed", 5000, 1200)).toBe(1200);
    expect(awardAmount("percentage", 300, 1000)).toBe(1000);
  });

  it("treats a full waiver as the whole tuition", () => {
    expect(awardAmount("full_waiver", 0, 840.5)).toBe(840.5);
  });

  it("never goes negative", () => {
    expect(awardAmount("fixed", -50, 1000)).toBe(0);
    expect(awardAmount("percentage", 50, -10)).toBe(0);
  });
});

describe("appeal window", () => {
  const now = new Date("2026-01-20T00:00:00Z");
  const deadline = (days: number) =>
    new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

  it("is open only for a rejected or revoked award", () => {
    expect(canAppeal("rejected", deadline(3), now)).toBe(true);
    expect(canAppeal("revoked", deadline(3), now)).toBe(true);
    expect(canAppeal("active", deadline(3), now)).toBe(false);
    expect(canAppeal("proposed", deadline(3), now)).toBe(false);
  });

  it("closes once the deadline has passed", () => {
    expect(canAppeal("rejected", deadline(-1), now)).toBe(false);
    expect(canAppeal("rejected", null, now)).toBe(false);
  });

  it("keeps the approved 14-day window", () => {
    expect(APPEAL_WINDOW_DAYS).toBe(14);
  });
});
