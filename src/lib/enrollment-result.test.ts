import { expect, it } from "vitest";
import { enrollmentGpaCode, enrollmentResult } from "./enrollment-result";
const marks = {
  total: 60,
  released: false,
  practical_max: 40,
  practical_score: 20,
  theoretical_max: 60,
  theoretical_score: 40,
};
it("hides every official result until publication", () => {
  const row = enrollmentResult({ grade: 80, grade_letter: "A", enrollment_marks: marks });
  expect(row.grade).toBeNull();
  expect(row.grade_letter).toBeNull();
});
it("shows the released component result without legacy letters", () => {
  const row = enrollmentResult({
    grade: 80,
    grade_letter: "A",
    enrollment_marks: { ...marks, released: true },
  });
  expect(row.grade).toBe(60);
  expect(row.grade_letter).toBe("ناجح / Pass");
  expect(enrollmentGpaCode(row)).toBe("P");
});
it("does not reinterpret legacy grades", () => {
  const row = { grade: 55, grade_letter: "D", enrollment_marks: null };
  expect(enrollmentResult(row)).toBe(row);
});
