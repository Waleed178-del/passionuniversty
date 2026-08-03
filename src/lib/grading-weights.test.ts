import { describe, expect, it } from "vitest";
import {
  categoryAverage,
  countsTowardGpa,
  courseTotal,
  earnsCredit,
  gpa,
  isSpecialCode,
} from "./grading";

describe("categoryAverage", () => {
  it("returns null when nothing is graded", () => {
    expect(categoryAverage([{ score: null, max: 10 }])).toBeNull();
    expect(categoryAverage([])).toBeNull();
  });

  it("ignores ungraded items instead of counting them as zero", () => {
    expect(
      categoryAverage([
        { score: 8, max: 10 },
        { score: null, max: 10 },
      ]),
    ).toBe(80);
  });

  it("averages by points, not by item", () => {
    // 5/10 and 90/100 => 95/110
    expect(
      categoryAverage([
        { score: 5, max: 10 },
        { score: 90, max: 100 },
      ]),
    ).toBe(86.36);
  });
});

describe("courseTotal", () => {
  const cats = [
    { id: "a", label: "Assignments", weight: 40, items: [{ score: 85, max: 100 }] },
    { id: "m", label: "Midterm", weight: 25, items: [{ score: 92, max: 100 }] },
    { id: "f", label: "Final", weight: 35, items: [{ score: null, max: 100 }] },
  ];

  it("renormalises over the categories that have grades", () => {
    const r = courseTotal(cats);
    // (85*40 + 92*25) / 65
    expect(r.total).toBe(87.69);
    expect(r.effectiveWeight).toBe(65);
    expect(r.letter).toBe("A-");
  });

  it("exposes each category contribution out of its own weight", () => {
    const r = courseTotal(cats);
    expect(r.categories[0]!.contribution).toBe(34);
    expect(r.categories[1]!.contribution).toBe(23);
    expect(r.categories[2]!.contribution).toBeNull();
  });

  it("returns null with no graded work at all", () => {
    const r = courseTotal([{ id: "a", label: "A", weight: 100, items: [] }]);
    expect(r.total).toBeNull();
    expect(r.letter).toBeNull();
  });

  it("uses the full weighting once every category is graded", () => {
    const r = courseTotal([
      { id: "a", label: "A", weight: 50, items: [{ score: 100, max: 100 }] },
      { id: "b", label: "B", weight: 50, items: [{ score: 0, max: 100 }] },
    ]);
    expect(r.total).toBe(50);
    expect(r.effectiveWeight).toBe(100);
  });
});

describe("special grade codes", () => {
  it("recognises only I / P / NC / AU", () => {
    expect(isSpecialCode("P")).toBe(true);
    expect(isSpecialCode("B+")).toBe(false);
    expect(isSpecialCode(null)).toBe(false);
  });

  it("excludes every special code from the GPA average", () => {
    expect(countsTowardGpa("I")).toBe(false);
    expect(countsTowardGpa(null)).toBe(true);
  });

  it("gives credit for P but not for I / NC / AU", () => {
    expect(earnsCredit("P")).toBe(true);
    expect(earnsCredit("NC")).toBe(false);
    expect(earnsCredit("AU")).toBe(false);
    expect(earnsCredit("I")).toBe(false);
    expect(earnsCredit(null, 80)).toBe(true);
    expect(earnsCredit(null, 40)).toBe(false);
  });
});

describe("gpa", () => {
  it("weights by credits", () => {
    // A (4.0) over 3 credits, C (2.0) over 1 credit => 3.5
    const r = gpa([
      { credits: 3, grade: 92 },
      { credits: 1, grade: 62 },
    ]);
    expect(r.gpa).toBe(3.5);
    expect(r.gradedCredits).toBe(4);
  });

  it("skips special codes in the average but still counts P credits", () => {
    const r = gpa([
      { credits: 3, grade: 92 },
      { credits: 3, grade: null, code: "P" },
      { credits: 3, grade: null, code: "I" },
    ]);
    expect(r.gpa).toBe(4);
    expect(r.gradedCredits).toBe(3);
    expect(r.earnedCredits).toBe(6);
  });

  it("returns null with nothing gradeable", () => {
    expect(gpa([{ credits: 3, grade: null, code: "AU" }]).gpa).toBeNull();
    expect(gpa([]).gpa).toBeNull();
  });
});
