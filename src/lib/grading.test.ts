import { describe, expect, it } from "vitest";
import { GRADE_POINTS, letterForGrade, pointsForLetter } from "@/lib/grading";

describe("letterForGrade", () => {
  it("maps boundary scores to the expected letters", () => {
    expect(letterForGrade(100)).toBe("A+");
    expect(letterForGrade(95)).toBe("A+");
    expect(letterForGrade(94)).toBe("A");
    expect(letterForGrade(90)).toBe("A");
    expect(letterForGrade(89)).toBe("A-");
    expect(letterForGrade(85)).toBe("A-");
    expect(letterForGrade(80)).toBe("B+");
    expect(letterForGrade(75)).toBe("B");
    expect(letterForGrade(70)).toBe("B-");
    expect(letterForGrade(65)).toBe("C+");
    expect(letterForGrade(60)).toBe("C");
    expect(letterForGrade(55)).toBe("C-");
    expect(letterForGrade(50)).toBe("D");
    expect(letterForGrade(49)).toBe("F");
    expect(letterForGrade(0)).toBe("F");
  });

  it("never returns a letter outside the points table", () => {
    for (let score = 0; score <= 100; score += 1) {
      expect(GRADE_POINTS).toHaveProperty(letterForGrade(score));
    }
  });

  it("is monotonic: a higher score never earns fewer points", () => {
    let previous = -1;
    for (let score = 0; score <= 100; score += 1) {
      const points = pointsForLetter(letterForGrade(score));
      expect(points).toBeGreaterThanOrEqual(previous);
      previous = points;
    }
  });
});

describe("pointsForLetter", () => {
  it("returns the table value for known letters", () => {
    expect(pointsForLetter("A")).toBe(4);
    expect(pointsForLetter("B-")).toBe(2.7);
    expect(pointsForLetter("F")).toBe(0);
  });

  it("falls back to zero for unknown or empty letters", () => {
    expect(pointsForLetter("Z")).toBe(0);
    expect(pointsForLetter("")).toBe(0);
  });

  it("computes a weighted GPA the way transcripts do", () => {
    const rows = [
      { letter: "A", credits: 3 },
      { letter: "B", credits: 3 },
      { letter: "C", credits: 2 },
    ];
    const credits = rows.reduce((sum, r) => sum + r.credits, 0);
    const points = rows.reduce((sum, r) => sum + pointsForLetter(r.letter) * r.credits, 0);
    expect(Number((points / credits).toFixed(2))).toBe(3.13);
  });
});
