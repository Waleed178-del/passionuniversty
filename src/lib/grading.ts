/**
 * Single source of truth for grade letters, weighted course totals and GPA.
 *
 * No view recomputes any of this itself: the instructor gradebook, the student
 * gradebook and the registrar transcript all call the functions below so a
 * student never sees a number the instructor cannot reproduce.
 */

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

/* ------------------------------------------------------------------ *
 * Special grade codes
 * ------------------------------------------------------------------ */

/** I = incomplete, P = pass, NC = no credit, AU = audit. */
export const SPECIAL_GRADE_CODES = ["I", "P", "NC", "AU"] as const;
export type SpecialGradeCode = (typeof SPECIAL_GRADE_CODES)[number];

export function isSpecialCode(code: string | null | undefined): code is SpecialGradeCode {
  return !!code && (SPECIAL_GRADE_CODES as readonly string[]).includes(code);
}

/** Special grades never contribute grade points to the GPA average. */
export function countsTowardGpa(code: string | null | undefined): boolean {
  return !isSpecialCode(code);
}

/** P earns the credit toward the degree; I / NC / AU do not. */
export function earnsCredit(
  code: string | null | undefined,
  numericGrade?: number | null,
): boolean {
  if (isSpecialCode(code)) return code === "P";
  return typeof numericGrade === "number" && numericGrade >= 50;
}

/* ------------------------------------------------------------------ *
 * Weighted category maths
 * ------------------------------------------------------------------ */

export type GradedItem = {
  /** Points the student earned; null means "not graded yet" and is skipped. */
  score: number | null;
  /** Points available for this item. */
  max: number;
};

export type WeightedCategory = {
  id: string;
  label: string;
  /** Percentage of the course grade, e.g. 40 for 40%. */
  weight: number;
  items: GradedItem[];
};

export type CategoryResult = {
  id: string;
  label: string;
  weight: number;
  /** 0-100 average across graded items, or null when nothing is graded yet. */
  average: number | null;
  gradedCount: number;
  itemCount: number;
  /** Points this category contributes to the course total (weight applied). */
  contribution: number | null;
};

export type CourseTotalResult = {
  categories: CategoryResult[];
  /** 0-100 weighted total over the categories that have graded work. */
  total: number | null;
  /** Sum of the weights actually used (excludes categories with no grades). */
  effectiveWeight: number;
  letter: string | null;
};

function round(value: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/**
 * Percentage average of the graded items in one category. Ungraded items are
 * ignored rather than counted as zero, so a mid-term total is not depressed by
 * work that has not been handed in yet.
 */
export function categoryAverage(items: GradedItem[]): number | null {
  const graded = items.filter((i) => i.score !== null && i.max > 0);
  if (graded.length === 0) return null;
  const earned = graded.reduce((s, i) => s + (i.score as number), 0);
  const max = graded.reduce((s, i) => s + i.max, 0);
  if (max === 0) return null;
  return round((earned / max) * 100);
}

/**
 * Weighted course total. Categories with no graded work are dropped and the
 * remaining weights are renormalised, so the number always reads as "the grade
 * so far" out of 100 rather than a partial fraction of it.
 */
export function courseTotal(categories: WeightedCategory[]): CourseTotalResult {
  const results: CategoryResult[] = categories.map((c) => {
    const average = categoryAverage(c.items);
    return {
      id: c.id,
      label: c.label,
      weight: c.weight,
      average,
      gradedCount: c.items.filter((i) => i.score !== null).length,
      itemCount: c.items.length,
      contribution: average === null ? null : round((average * c.weight) / 100),
    };
  });

  const used = results.filter((r) => r.average !== null && r.weight > 0);
  const effectiveWeight = used.reduce((s, r) => s + r.weight, 0);
  if (used.length === 0 || effectiveWeight === 0) {
    return { categories: results, total: null, effectiveWeight: 0, letter: null };
  }

  const weighted = used.reduce((s, r) => s + (r.average as number) * r.weight, 0);
  const total = round(weighted / effectiveWeight);
  return {
    categories: results,
    total,
    effectiveWeight: round(effectiveWeight),
    letter: letterForGrade(total),
  };
}

/* ------------------------------------------------------------------ *
 * GPA
 * ------------------------------------------------------------------ */

export type GpaEntry = {
  credits: number;
  /** 0-100 numeric grade, or null when only a special code applies. */
  grade: number | null;
  /** I / P / NC / AU — excluded from the average. */
  code?: string | null;
};

export type GpaResult = {
  gpa: number | null;
  /** Credits that fed the average (special codes excluded). */
  gradedCredits: number;
  /** Credits earned toward the degree (P counts, I / NC / AU do not). */
  earnedCredits: number;
};

/** Credit-weighted GPA. Special grade codes are excluded from the average. */
export function gpa(entries: GpaEntry[]): GpaResult {
  let points = 0;
  let gradedCredits = 0;
  let earnedCredits = 0;

  for (const e of entries) {
    const credits = Number(e.credits) || 0;
    if (earnsCredit(e.code, e.grade)) earnedCredits += credits;
    if (!countsTowardGpa(e.code) || e.grade === null || credits <= 0) continue;
    points += pointsForLetter(letterForGrade(e.grade)) * credits;
    gradedCredits += credits;
  }

  return {
    gpa: gradedCredits === 0 ? null : round(points / gradedCredits),
    gradedCredits,
    earnedCredits,
  };
}
