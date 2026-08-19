import { describe, expect, it } from "vitest";
import { roundIsOpen, SavePreferencesInput, UpsertRoundInput } from "@/lib/mufadala.schemas";

const HOUR = 60 * 60 * 1000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

describe("roundIsOpen", () => {
  it("is closed unless the status says open", () => {
    expect(roundIsOpen({ status: "closed", opens_at: null, closes_at: null })).toBe(false);
    expect(roundIsOpen({ status: "draft", opens_at: null, closes_at: null })).toBe(false);
    expect(roundIsOpen({ status: "open", opens_at: null, closes_at: null })).toBe(true);
  });

  it("respects the window on both sides", () => {
    expect(roundIsOpen({ status: "open", opens_at: iso(HOUR), closes_at: null })).toBe(false);
    expect(roundIsOpen({ status: "open", opens_at: iso(-HOUR), closes_at: iso(HOUR) })).toBe(true);
    expect(roundIsOpen({ status: "open", opens_at: iso(-2 * HOUR), closes_at: iso(-HOUR) })).toBe(
      false,
    );
  });
});

describe("SavePreferencesInput", () => {
  const roundId = "11111111-1111-1111-1111-111111111111";
  const offering = "22222222-2222-2222-2222-222222222222";

  it("accepts an empty list so a student can clear their draft", () => {
    expect(SavePreferencesInput.parse({ roundId, offeringIds: [] }).offeringIds).toEqual([]);
  });

  it("rejects more than the hard ceiling of thirty ranks", () => {
    const many = Array.from({ length: 31 }, () => offering);
    expect(SavePreferencesInput.safeParse({ roundId, offeringIds: many }).success).toBe(false);
  });

  it("rejects non-uuid offerings", () => {
    expect(SavePreferencesInput.safeParse({ roundId, offeringIds: ["nope"] }).success).toBe(false);
  });
});

describe("UpsertRoundInput", () => {
  const termId = "33333333-3333-3333-3333-333333333333";
  const base = { termId, nameAr: "جولة", nameEn: "Round" };

  it("defaults the preference bounds", () => {
    const parsed = UpsertRoundInput.parse(base);
    expect(parsed.minPreferences).toBe(1);
    expect(parsed.maxPreferences).toBe(8);
  });

  it("keeps the maximum inside the database check constraint", () => {
    expect(UpsertRoundInput.safeParse({ ...base, maxPreferences: 31 }).success).toBe(false);
    expect(UpsertRoundInput.safeParse({ ...base, maxPreferences: 30 }).success).toBe(true);
  });
});
