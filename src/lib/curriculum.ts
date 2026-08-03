/**
 * Curriculum arithmetic: prerequisite evaluation and degree audit.
 *
 * Pure functions only, so the enrolment guard (server) and the audit screen
 * (client) can never disagree about whether a student has met a requirement.
 */
import { earnsCredit, pointsForLetter } from "@/lib/grading";

export type CompletedCourse = {
  courseId: string;
  gradeLetter: string | null;
  gradeCode: string | null;
  grade: number | null;
  credits: number;
};

export type PrereqItem = {
  id: string;
  prerequisiteCourseId: string;
  minGradeLetter: string | null;
  isCorequisite: boolean;
  /** For display only. */
  course?: { code?: string; title_ar?: string; title_en?: string } | null;
};

export type PrereqGroup = {
  id: string;
  label: string | null;
  logic: "all" | "any";
  position: number;
  minCreditsCompleted: number | null;
  minStandingTerm: number | null;
  items: PrereqItem[];
};

export type StudentStanding = {
  /** Courses the student has finished, passed or not. */
  completed: CompletedCourse[];
  /** Courses the student is enrolled in right now (satisfies corequisites). */
  inProgressCourseIds: string[];
  /** Credits already earned toward the degree. */
  creditsCompleted: number;
  /** 1-based term the student is currently in, when known. */
  standingTerm: number | null;
};

export type ItemVerdict = {
  item: PrereqItem;
  satisfied: boolean;
  /** Why it failed: missing entirely, still running, or graded too low. */
  reason: "ok" | "not_taken" | "in_progress" | "grade_too_low";
  actualLetter: string | null;
};

export type GroupVerdict = {
  group: PrereqGroup;
  satisfied: boolean;
  items: ItemVerdict[];
  creditsShortfall: number;
  standingShortfall: number;
};

export type PrereqVerdict = {
  satisfied: boolean;
  groups: GroupVerdict[];
  /** Flat list of unmet course codes, handy for a one-line error message. */
  missingCodes: string[];
};

/** Did this completed course clear the item's minimum grade? */
function meetsGrade(completion: CompletedCourse, minGradeLetter: string | null): boolean {
  if (!earnsCredit(completion.gradeCode, completion.grade)) return false;
  if (!minGradeLetter) return true;
  if (!completion.gradeLetter) return false;
  return pointsForLetter(completion.gradeLetter) >= pointsForLetter(minGradeLetter);
}

export function evaluatePrerequisites(
  groups: PrereqGroup[],
  standing: StudentStanding,
): PrereqVerdict {
  const completedById = new Map(standing.completed.map((c) => [c.courseId, c]));
  const inProgress = new Set(standing.inProgressCourseIds);

  const groupVerdicts: GroupVerdict[] = [...groups]
    .sort((a, b) => a.position - b.position)
    .map((group) => {
      const items: ItemVerdict[] = group.items.map((item) => {
        const completion = completedById.get(item.prerequisiteCourseId);
        if (completion && meetsGrade(completion, item.minGradeLetter)) {
          return { item, satisfied: true, reason: "ok", actualLetter: completion.gradeLetter };
        }
        if (item.isCorequisite && inProgress.has(item.prerequisiteCourseId)) {
          return { item, satisfied: true, reason: "ok", actualLetter: null };
        }
        if (completion) {
          return {
            item,
            satisfied: false,
            reason: "grade_too_low",
            actualLetter: completion.gradeLetter,
          };
        }
        if (inProgress.has(item.prerequisiteCourseId)) {
          return { item, satisfied: false, reason: "in_progress", actualLetter: null };
        }
        return { item, satisfied: false, reason: "not_taken", actualLetter: null };
      });

      const coursesOk =
        items.length === 0
          ? true
          : group.logic === "all"
            ? items.every((i) => i.satisfied)
            : items.some((i) => i.satisfied);

      const creditsShortfall = Math.max(
        0,
        (group.minCreditsCompleted ?? 0) - standing.creditsCompleted,
      );
      const standingShortfall = Math.max(
        0,
        (group.minStandingTerm ?? 0) - (standing.standingTerm ?? 0),
      );

      return {
        group,
        items,
        creditsShortfall,
        standingShortfall,
        satisfied: coursesOk && creditsShortfall === 0 && standingShortfall === 0,
      };
    });

  const missingCodes = groupVerdicts
    .filter((g) => !g.satisfied)
    .flatMap((g) =>
      g.items.filter((i) => !i.satisfied).map((i) => i.item.course?.code ?? "?"),
    );

  return {
    satisfied: groupVerdicts.every((g) => g.satisfied),
    groups: groupVerdicts,
    missingCodes: [...new Set(missingCodes)],
  };
}

/* ------------------------------------------------------------------ *
 * Degree audit
 * ------------------------------------------------------------------ */

export type RequirementCategory =
  | "core"
  | "major"
  | "elective"
  | "general"
  | "capstone";

export const REQUIREMENT_CATEGORIES: RequirementCategory[] = [
  "core",
  "major",
  "elective",
  "general",
  "capstone",
];

export type Requirement = {
  id: string;
  courseId: string;
  category: RequirementCategory;
  isRequired: boolean;
  creditsTowardDegree: number;
  recommendedTermNumber: number | null;
  course?: {
    code?: string;
    title_ar?: string;
    title_en?: string;
    credits?: number | null;
  } | null;
};

export type AuditRowStatus = "completed" | "in_progress" | "failed" | "remaining";

export type AuditRow = {
  requirement: Requirement;
  status: AuditRowStatus;
  gradeLetter: string | null;
  gradeCode: string | null;
  /** Credits actually banked from this requirement (0 unless completed). */
  creditsEarned: number;
  creditsRequired: number;
};

export type CategorySummary = {
  category: RequirementCategory;
  rows: AuditRow[];
  creditsRequired: number;
  creditsEarned: number;
  creditsInProgress: number;
  /** 0-100 completion of this category by credits. */
  percent: number;
};

export type DegreeAudit = {
  categories: CategorySummary[];
  creditsRequired: number;
  creditsEarned: number;
  creditsInProgress: number;
  creditsRemaining: number;
  percent: number;
  /** Requirements not yet started or failed, in recommended-term order. */
  outstanding: AuditRow[];
};

export function buildDegreeAudit(
  requirements: Requirement[],
  standing: Pick<StudentStanding, "completed" | "inProgressCourseIds">,
): DegreeAudit {
  const completedById = new Map(standing.completed.map((c) => [c.courseId, c]));
  const inProgress = new Set(standing.inProgressCourseIds);

  const rows: AuditRow[] = requirements.map((requirement) => {
    const creditsRequired =
      requirement.creditsTowardDegree > 0
        ? requirement.creditsTowardDegree
        : (requirement.course?.credits ?? 0);
    const completion = completedById.get(requirement.courseId);

    let status: AuditRowStatus = "remaining";
    if (completion) {
      status = earnsCredit(completion.gradeCode, completion.grade) ? "completed" : "failed";
    } else if (inProgress.has(requirement.courseId)) {
      status = "in_progress";
    }

    return {
      requirement,
      status,
      gradeLetter: completion?.gradeLetter ?? null,
      gradeCode: completion?.gradeCode ?? null,
      creditsEarned: status === "completed" ? creditsRequired : 0,
      creditsRequired,
    };
  });

  const categories: CategorySummary[] = REQUIREMENT_CATEGORIES.map((category) => {
    const catRows = rows
      .filter((r) => r.requirement.category === category)
      .sort(sortByRecommendedTerm);
    const creditsRequired = sum(catRows.map((r) => r.creditsRequired));
    const creditsEarned = sum(catRows.map((r) => r.creditsEarned));
    const creditsInProgress = sum(
      catRows.filter((r) => r.status === "in_progress").map((r) => r.creditsRequired),
    );
    return {
      category,
      rows: catRows,
      creditsRequired,
      creditsEarned,
      creditsInProgress,
      percent: creditsRequired === 0 ? 0 : round2((creditsEarned / creditsRequired) * 100),
    };
  }).filter((c) => c.rows.length > 0);

  const creditsRequired = sum(rows.map((r) => r.creditsRequired));
  const creditsEarned = sum(rows.map((r) => r.creditsEarned));
  const creditsInProgress = sum(
    rows.filter((r) => r.status === "in_progress").map((r) => r.creditsRequired),
  );

  return {
    categories,
    creditsRequired,
    creditsEarned,
    creditsInProgress,
    creditsRemaining: Math.max(0, creditsRequired - creditsEarned),
    percent: creditsRequired === 0 ? 0 : round2((creditsEarned / creditsRequired) * 100),
    outstanding: rows
      .filter((r) => r.status === "remaining" || r.status === "failed")
      .sort(sortByRecommendedTerm),
  };
}

function sortByRecommendedTerm(a: AuditRow, b: AuditRow) {
  const at = a.requirement.recommendedTermNumber ?? 99;
  const bt = b.requirement.recommendedTermNumber ?? 99;
  if (at !== bt) return at - bt;
  return (a.requirement.course?.code ?? "").localeCompare(b.requirement.course?.code ?? "");
}

function sum(values: number[]) {
  return values.reduce((acc, v) => acc + v, 0);
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
