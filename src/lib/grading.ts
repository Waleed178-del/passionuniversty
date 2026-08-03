/** Single source of truth for grade letters and GPA points. */

export const GRADE_POINTS: Record<string, number> = {
  "A+": 4,
  A: 4,
  "A-": 3.7,
  "B+": 3.3,
  B: 3,
  "B-": 2.7,
  "C+": 2.3,
  C: 2,
  "C-": 1.7,
  "D+": 1.3,
  D: 1,
  F: 0,
};

/** Maps a 0-100 numeric grade onto a letter. */
export function letterForGrade(grade: number): string {
  if (grade >= 95) return "A+";
  if (grade >= 90) return "A";
  if (grade >= 85) return "A-";
  if (grade >= 80) return "B+";
  if (grade >= 75) return "B";
  if (grade >= 70) return "B-";
  if (grade >= 65) return "C+";
  if (grade >= 60) return "C";
  if (grade >= 55) return "C-";
  if (grade >= 50) return "D";
  return "F";
}

export function pointsForLetter(letter: string): number {
  return GRADE_POINTS[letter] ?? 0;
}
