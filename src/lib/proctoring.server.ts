/**
 * Cross-exam proctoring overview.
 *
 * Violations are only ever read here through the service-role client after the
 * caller's role has been verified, because an instructor needs to see the
 * integrity trail of students they do not otherwise own rows for. Severity and
 * lock semantics are not re-derived: they come from the same
 * `@/lib/exam-integrity` rules that recorded the event.
 */
import { severityFor, type ViolationKind } from "@/lib/exam-integrity";

type Ctx = { supabase: { from: (t: string) => any }; userId: string };

const STAFF_ROLES = [
  "teacher",
  "trainer",
  "staff",
  "registrar",
  "dean",
  "department_head",
  "super_admin",
];
const INSTITUTION_ROLES = ["staff", "registrar", "dean", "department_head", "super_admin"];

/**
 * Returns the caller's roles plus, for teachers without an institution-wide
 * role, the exact set of course ids they are assigned to. `null` means
 * unrestricted.
 */
async function requireStaff(ctx: Ctx): Promise<{ roles: string[]; courseIds: string[] | null }> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  const roles = (data ?? []).map((r: { role: string }) => r.role as string);
  if (!STAFF_ROLES.some((r) => roles.includes(r))) throw new Error("forbidden");
  if (INSTITUTION_ROLES.some((r) => roles.includes(r))) return { roles, courseIds: null };
  const { taughtCourseIds } = await import("@/lib/course-access.server");
  return { roles, courseIds: await taughtCourseIds(ctx.userId) };
}

export type ViolationRow = {
  id: string;
  kind: string;
  severity: string;
  createdAt: string;
  attemptId: string;
  examId: string;
  examTitleAr: string;
  examTitleEn: string | null;
  courseCode: string | null;
  studentId: string;
  studentNumber: string | null;
  studentName: string | null;
  attemptLocked: boolean;
  attemptVoided: boolean;
  violationCount: number;
  threshold: number;
};

export type ProctoringFilters = {
  examId?: string | null;
  studentId?: string | null;
  severity?: "warning" | "violation" | null;
  page?: number;
  pageSize?: number;
};

export type ProctoringOverview = {
  rows: ViolationRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    totalEvents: number;
    countedViolations: number;
    lockedAttempts: number;
    flaggedStudents: number;
  };
  exams: { id: string; titleAr: string; titleEn: string | null; courseCode: string | null }[];
};

/** Flat, filterable list of every integrity event across every exam. */
export async function getProctoringOverview(
  ctx: Ctx,
  filters: ProctoringFilters,
): Promise<ProctoringOverview> {
  const scope = await requireStaff(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));

  // Exams available as filter options (and to label rows).
  let examListQuery = supabaseAdmin
    .from("exams")
    .select("id, title_ar, title_en, violation_threshold, course_id, courses(code)")
    .order("starts_at", { ascending: false })
    .limit(200);
  if (scope.courseIds) {
    if (scope.courseIds.length === 0) {
      return {
        rows: [],
        total: 0,
        page,
        pageSize,
        summary: { totalEvents: 0, countedViolations: 0, lockedAttempts: 0, flaggedStudents: 0 },
        exams: [],
      };
    }
    examListQuery = examListQuery.in("course_id", scope.courseIds);
  }
  const { data: examRows } = await examListQuery;

  const exams = (examRows ?? []).map((e: any) => ({
    id: e.id as string,
    titleAr: e.title_ar as string,
    titleEn: (e.title_en ?? null) as string | null,
    courseCode: (e.courses?.code ?? null) as string | null,
    threshold: (e.violation_threshold ?? 3) as number,
  }));
  const examById = new Map(exams.map((e) => [e.id, e]));

  // Attempts scoped by the exam/student filters, so violations can be narrowed
  // by attempt id (exam_violations only stores attempt_id).
  let attemptQuery = supabaseAdmin
    .from("exam_attempts")
    .select("id, exam_id, student_id, locked, voided, violation_count")
    .gt("violation_count", -1)
    .limit(2000);
  if (filters.examId) attemptQuery = attemptQuery.eq("exam_id", filters.examId);
  if (filters.studentId) attemptQuery = attemptQuery.eq("student_id", filters.studentId);
  // Teachers only ever see attempts for exams in the courses they teach.
  if (scope.courseIds) attemptQuery = attemptQuery.in("exam_id", [...examById.keys()]);
  const { data: attemptRows, error: attemptError } = await attemptQuery;
  if (attemptError) throw attemptError;

  const attempts = (attemptRows ?? []) as {
    id: string;
    exam_id: string;
    student_id: string;
    locked: boolean;
    voided: boolean;
    violation_count: number;
  }[];
  const attemptById = new Map(attempts.map((a) => [a.id, a]));

  if (attempts.length === 0) {
    return {
      rows: [],
      total: 0,
      page,
      pageSize,
      summary: { totalEvents: 0, countedViolations: 0, lockedAttempts: 0, flaggedStudents: 0 },
      exams: exams.map(({ id, titleAr, titleEn, courseCode }) => ({
        id,
        titleAr,
        titleEn,
        courseCode,
      })),
    };
  }

  const attemptIds = attempts.map((a) => a.id);

  let countQuery = supabaseAdmin
    .from("exam_violations")
    .select("id", { count: "exact", head: true })
    .in("attempt_id", attemptIds);
  if (filters.severity) countQuery = countQuery.eq("severity", filters.severity);
  const { count } = await countQuery;

  let listQuery = supabaseAdmin
    .from("exam_violations")
    .select("id, kind, severity, created_at, attempt_id")
    .in("attempt_id", attemptIds)
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (filters.severity) listQuery = listQuery.eq("severity", filters.severity);
  const { data: violationRows, error } = await listQuery;
  if (error) throw error;

  const studentIds = [...new Set(attempts.map((a) => a.student_id))];
  const { data: studentRows } = await supabaseAdmin
    .from("students")
    .select("id, student_number, user_id")
    .in("id", studentIds);
  const students = (studentRows ?? []) as {
    id: string;
    student_number: string | null;
    user_id: string | null;
  }[];
  const userIds = students.map((s) => s.user_id).filter(Boolean) as string[];
  const { data: profileRows } = userIds.length
    ? await supabaseAdmin.from("profiles").select("id, full_name").in("id", userIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const nameByUser = new Map(
    ((profileRows ?? []) as { id: string; full_name: string | null }[]).map((p) => [
      p.id,
      p.full_name,
    ]),
  );
  const studentById = new Map(students.map((s) => [s.id, s]));

  const rows: ViolationRow[] = ((violationRows ?? []) as any[]).map((v) => {
    const attempt = attemptById.get(v.attempt_id as string);
    const exam = attempt ? examById.get(attempt.exam_id) : undefined;
    const student = attempt ? studentById.get(attempt.student_id) : undefined;
    return {
      id: v.id as string,
      kind: v.kind as string,
      severity: (v.severity ?? severityFor(v.kind as ViolationKind)) as string,
      createdAt: v.created_at as string,
      attemptId: v.attempt_id as string,
      examId: attempt?.exam_id ?? "",
      examTitleAr: exam?.titleAr ?? "—",
      examTitleEn: exam?.titleEn ?? null,
      courseCode: exam?.courseCode ?? null,
      studentId: attempt?.student_id ?? "",
      studentNumber: student?.student_number ?? null,
      studentName: student?.user_id ? (nameByUser.get(student.user_id) ?? null) : null,
      attemptLocked: attempt?.locked ?? false,
      attemptVoided: attempt?.voided ?? false,
      violationCount: attempt?.violation_count ?? 0,
      threshold: exam?.threshold ?? 3,
    };
  });

  const totalEvents = count ?? 0;
  const countedViolations = attempts.reduce((sum, a) => sum + (a.violation_count ?? 0), 0);
  const lockedAttempts = attempts.filter((a) => a.locked).length;
  const flaggedStudents = new Set(
    attempts.filter((a) => (a.violation_count ?? 0) > 0).map((a) => a.student_id),
  ).size;

  return {
    rows,
    total: totalEvents,
    page,
    pageSize,
    summary: { totalEvents, countedViolations, lockedAttempts, flaggedStudents },
    exams: exams.map(({ id, titleAr, titleEn, courseCode }) => ({
      id,
      titleAr,
      titleEn,
      courseCode,
    })),
  };
}

/** Everything recorded for one attempt, for the drill-down panel. */
export async function getAttemptIntegrity(ctx: Ctx, attemptId: string) {
  const scope = await requireStaff(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  if (scope.courseIds) {
    const { courseIdForAttempt } = await import("@/lib/course-access.server");
    const courseId = await courseIdForAttempt(attemptId);
    if (!courseId || !scope.courseIds.includes(courseId)) throw new Error("forbidden");
  }

  const { data: attempt, error } = await supabaseAdmin
    .from("exam_attempts")
    .select(
      "id, exam_id, student_id, started_at, submitted_at, locked, locked_reason, locked_at, voided, void_reason, violation_count, mfa_verified",
    )
    .eq("id", attemptId)
    .maybeSingle();
  if (error) throw error;
  if (!attempt) throw new Error("not_found");

  const { data: events } = await supabaseAdmin
    .from("exam_violations")
    .select("id, kind, severity, created_at, detail")
    .eq("attempt_id", attemptId)
    .order("created_at", { ascending: false })
    .limit(500);

  const { data: exam } = await supabaseAdmin
    .from("exams")
    .select("id, title_ar, title_en, violation_threshold, courses(code)")
    .eq("id", (attempt as any).exam_id)
    .maybeSingle();

  return {
    attempt: attempt as any,
    events: (events ?? []) as any[],
    exam: exam as any,
  };
}
