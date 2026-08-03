import { describe, expect, it } from "vitest";
import {
  buildDegreeAudit,
  evaluatePrerequisites,
  type PrereqGroup,
  type Requirement,
  type StudentStanding,
} from "@/lib/curriculum";

const group = (over: Partial<PrereqGroup> = {}): PrereqGroup => ({
  id: "g1",
  label: null,
  logic: "all",
  position: 0,
  minCreditsCompleted: null,
  minStandingTerm: null,
  items: [],
  ...over,
});

const item = (courseId: string, min: string | null = null, coreq = false) => ({
  id: `i-${courseId}`,
  prerequisiteCourseId: courseId,
  minGradeLetter: min,
  isCorequisite: coreq,
  course: { code: courseId.toUpperCase() },
});

const standing = (over: Partial<StudentStanding> = {}): StudentStanding => ({
  completed: [],
  inProgressCourseIds: [],
  creditsCompleted: 0,
  standingTerm: null,
  ...over,
});

const passed = (courseId: string, letter = "B") => ({
  courseId,
  gradeLetter: letter,
  gradeCode: null,
  grade: 78,
  credits: 3,
});

describe("evaluatePrerequisites", () => {
  it("passes when there are no groups", () => {
    expect(evaluatePrerequisites([], standing()).satisfied).toBe(true);
  });

  it("blocks a course whose prerequisite was never taken", () => {
    const v = evaluatePrerequisites([group({ items: [item("c1")] })], standing());
    expect(v.satisfied).toBe(false);
    expect(v.groups[0].items[0].reason).toBe("not_taken");
    expect(v.missingCodes).toEqual(["C1"]);
  });

  it("allows a course when the prerequisite is passed", () => {
    const v = evaluatePrerequisites(
      [group({ items: [item("c1")] })],
      standing({ completed: [passed("c1")] }),
    );
    expect(v.satisfied).toBe(true);
  });

  it("rejects a failing grade in the prerequisite", () => {
    const v = evaluatePrerequisites(
      [group({ items: [item("c1")] })],
      standing({
        completed: [{ courseId: "c1", gradeLetter: "F", gradeCode: null, grade: 30, credits: 3 }],
      }),
    );
    expect(v.satisfied).toBe(false);
    expect(v.groups[0].items[0].reason).toBe("grade_too_low");
  });

  it("enforces a minimum grade letter", () => {
    const groups = [group({ items: [item("c1", "B+")] })];
    expect(evaluatePrerequisites(groups, standing({ completed: [passed("c1", "B")] })).satisfied).toBe(
      false,
    );
    expect(
      evaluatePrerequisites(groups, standing({ completed: [passed("c1", "A-")] })).satisfied,
    ).toBe(true);
  });

  it("treats `any` logic as one-of", () => {
    const groups = [group({ logic: "any", items: [item("c1"), item("c2")] })];
    expect(evaluatePrerequisites(groups, standing({ completed: [passed("c2")] })).satisfied).toBe(
      true,
    );
    expect(evaluatePrerequisites(groups, standing()).satisfied).toBe(false);
  });

  it("accepts a corequisite that is currently in progress", () => {
    const groups = [group({ items: [item("c1", null, true)] })];
    expect(
      evaluatePrerequisites(groups, standing({ inProgressCourseIds: ["c1"] })).satisfied,
    ).toBe(true);
  });

  it("does not accept a plain prerequisite that is only in progress", () => {
    const v = evaluatePrerequisites(
      [group({ items: [item("c1")] })],
      standing({ inProgressCourseIds: ["c1"] }),
    );
    expect(v.satisfied).toBe(false);
    expect(v.groups[0].items[0].reason).toBe("in_progress");
  });

  it("enforces credit and standing minimums", () => {
    const groups = [group({ minCreditsCompleted: 60, minStandingTerm: 5 })];
    const v = evaluatePrerequisites(groups, standing({ creditsCompleted: 45, standingTerm: 3 }));
    expect(v.satisfied).toBe(false);
    expect(v.groups[0].creditsShortfall).toBe(15);
    expect(v.groups[0].standingShortfall).toBe(2);

    const ok = evaluatePrerequisites(groups, standing({ creditsCompleted: 60, standingTerm: 5 }));
    expect(ok.satisfied).toBe(true);
  });
});

describe("buildDegreeAudit", () => {
  const req = (id: string, courseId: string, category: any, credits = 3): Requirement => ({
    id,
    courseId,
    category,
    isRequired: true,
    creditsTowardDegree: credits,
    recommendedTermNumber: 1,
    course: { code: courseId.toUpperCase(), credits },
  });

  it("summarises credits by category and overall", () => {
    const audit = buildDegreeAudit(
      [req("r1", "c1", "core"), req("r2", "c2", "core"), req("r3", "c3", "major")],
      { completed: [passed("c1")], inProgressCourseIds: ["c2"] },
    );
    expect(audit.creditsRequired).toBe(9);
    expect(audit.creditsEarned).toBe(3);
    expect(audit.creditsInProgress).toBe(3);
    expect(audit.creditsRemaining).toBe(6);
    expect(audit.percent).toBeCloseTo(33.33, 1);
    const core = audit.categories.find((c) => c.category === "core")!;
    expect(core.creditsRequired).toBe(6);
    expect(core.percent).toBe(50);
  });

  it("marks a failed requirement as outstanding, not completed", () => {
    const audit = buildDegreeAudit([req("r1", "c1", "core")], {
      completed: [{ courseId: "c1", gradeLetter: "F", gradeCode: null, grade: 20, credits: 3 }],
      inProgressCourseIds: [],
    });
    expect(audit.categories[0].rows[0].status).toBe("failed");
    expect(audit.creditsEarned).toBe(0);
    expect(audit.outstanding).toHaveLength(1);
  });

  it("banks credit for a P grade code", () => {
    const audit = buildDegreeAudit([req("r1", "c1", "core")], {
      completed: [{ courseId: "c1", gradeLetter: null, gradeCode: "P", grade: null, credits: 3 }],
      inProgressCourseIds: [],
    });
    expect(audit.categories[0].rows[0].status).toBe("completed");
    expect(audit.creditsEarned).toBe(3);
  });

  it("falls back to the course credits when the requirement has none", () => {
    const audit = buildDegreeAudit(
      [{ ...req("r1", "c1", "core"), creditsTowardDegree: 0, course: { code: "C1", credits: 4 } }],
      { completed: [], inProgressCourseIds: [] },
    );
    expect(audit.creditsRequired).toBe(4);
  });

  it("drops categories that have no requirements", () => {
    const audit = buildDegreeAudit([req("r1", "c1", "core")], {
      completed: [],
      inProgressCourseIds: [],
    });
    expect(audit.categories.map((c) => c.category)).toEqual(["core"]);
  });
});
