import { componentOutcome } from "./component-grades";
type Marks = {
  total: number | null;
  released: boolean;
  practical_max: number;
  practical_score: number | null;
  theoretical_max: number;
  theoretical_score: number | null;
};
export function enrollmentResult<T extends { enrollment_marks?: Marks | null }>(row: T) {
  const marks = row.enrollment_marks;
  if (!marks) return row;
  const total = marks.released ? marks.total : null;
  const outcome = componentOutcome(total);
  return {
    ...row,
    grade: total,
    computed_total: total,
    final_released: marks.released,
    grade_letter: outcome === "pass" ? "ناجح / Pass" : outcome === "fail" ? "راسب / Fail" : null,
    grade_code: null,
    grade_model: "components" as const,
  };
}
export function enrollmentGpaCode(row: {
  grade_model?: string;
  grade_code?: string | null;
  grade?: number | null;
}) {
  return row.grade_model === "components"
    ? row.grade == null
      ? "I"
      : row.grade >= 60
        ? "P"
        : "NC"
    : row.grade_code;
}
