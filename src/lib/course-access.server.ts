/**
 * Course-scoped authorization helpers.
 *
 * A blanket `teacher` role must never be enough to touch another course's
 * grading data: every teacher action is scoped to the courses they are actually
 * assigned to through `course_instructors`. Registrar-level roles keep
 * institution-wide access.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isTeachingRole } from "@/lib/roles";

const REGISTRAR_ROLES = ["staff", "super_admin", "registrar", "dean", "department_head"];

export type GraderScope = {
  roles: string[];
  /** Institution-wide access (registrar / staff / admin). */
  isRegistrar: boolean;
  isTeacher: boolean;
};

export async function graderScope(userId: string): Promise<GraderScope> {
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  const roles = ((data ?? []) as { role: string }[]).map((r) => r.role);
  return {
    roles,
    isRegistrar: roles.some((r) => REGISTRAR_ROLES.includes(r)),
    isTeacher: isTeachingRole(roles),
  };
}

/** Course ids the user is assigned to teach. */
export async function taughtCourseIds(userId: string): Promise<string[]> {
  const { data } = await supabaseAdmin
    .from("course_instructors")
    .select("course_id")
    .eq("teacher_id", userId);
  return ((data ?? []) as { course_id: string }[]).map((r) => r.course_id);
}

export async function canGradeCourse(userId: string, courseId: string | null): Promise<boolean> {
  const scope = await graderScope(userId);
  if (scope.isRegistrar) return true;
  if (!scope.isTeacher || !courseId) return false;
  const { data } = await supabaseAdmin
    .from("course_instructors")
    .select("course_id")
    .eq("teacher_id", userId)
    .eq("course_id", courseId)
    .maybeSingle();
  return Boolean(data);
}

/** Throws `forbidden` unless the caller may grade this course. */
export async function assertCourseGrader(userId: string, courseId: string | null): Promise<void> {
  if (!(await canGradeCourse(userId, courseId))) throw new Error("forbidden");
}

export async function courseIdForExam(examId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("exams")
    .select("course_id")
    .eq("id", examId)
    .maybeSingle();
  return ((data as { course_id: string } | null)?.course_id ?? null) as string | null;
}

export async function courseIdForAttempt(attemptId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("exam_attempts")
    .select("exam_id")
    .eq("id", attemptId)
    .maybeSingle();
  const examId = (data as { exam_id: string } | null)?.exam_id;
  return examId ? await courseIdForExam(examId) : null;
}

export async function courseIdForAssignment(assignmentId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("assignments")
    .select("course_id")
    .eq("id", assignmentId)
    .maybeSingle();
  return ((data as { course_id: string } | null)?.course_id ?? null) as string | null;
}

export async function courseIdForSubmission(submissionId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("assignment_submissions")
    .select("assignment_id")
    .eq("id", submissionId)
    .maybeSingle();
  const assignmentId = (data as { assignment_id: string } | null)?.assignment_id;
  return assignmentId ? await courseIdForAssignment(assignmentId) : null;
}
