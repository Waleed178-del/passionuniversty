import { enrollmentResult, enrollmentGpaCode } from "@/lib/enrollment-result";
/**
 * Curriculum server logic: program requirements, prerequisite rules, degree
 * audit, and the enrolment guard.
 *
 * Eligibility is decided by `evaluatePrerequisites` in `@/lib/curriculum`, the
 * same pure function the UI renders, so the reason shown to a registrar is
 * exactly the reason the enrolment was refused. The database trigger
 * `enforce_prerequisites` is the backstop for any write that bypasses this path.
 */
import {
  buildDegreeAudit,
  evaluatePrerequisites,
  type CompletedCourse,
  type PrereqGroup,
  type Requirement,
  type StudentStanding,
} from "@/lib/curriculum";
import type {
  AddPrereqItemValue,
  EnrollValue,
  UpsertPrereqGroupValue,
  UpsertRequirementValue,
} from "@/lib/curriculum.schemas";
import { metric, METRICS } from "@/lib/log.server";

type Ctx = { supabase: any; userId: string };

const STAFF_ROLES = ["staff", "registrar", "super_admin", "dean", "department_head"];

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

export async function isStaff(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return STAFF_ROLES.some((r) => roles.includes(r));
}

async function requireStaff(ctx: Ctx) {
  if (!(await isStaff(ctx))) throw new Error("forbidden");
}

async function writeAudit(
  ctx: Ctx,
  action: string,
  entity: string,
  entityId: string | null,
  metadata: Record<string, unknown> | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity,
    entity_id: entityId,
    metadata: (metadata ?? null) as never,
  });
}

/* ------------------------------------------------------------------ *
 * Program requirements
 * ------------------------------------------------------------------ */

export async function programRequirements(ctx: Ctx, programId: string) {
  const { data, error } = await ctx.supabase
    .from("program_requirements")
    .select(
      "id, program_id, course_id, category, is_required, credits_toward_degree, recommended_term_number, courses(code,title_ar,title_en,credits)",
    )
    .eq("program_id", programId)
    .order("recommended_term_number", { ascending: true, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map(toRequirement);
}

function toRequirement(row: any): Requirement {
  return {
    id: row.id,
    courseId: row.course_id,
    category: row.category,
    isRequired: row.is_required,
    creditsTowardDegree: row.credits_toward_degree ?? 0,
    recommendedTermNumber: row.recommended_term_number ?? null,
    course: row.courses ?? null,
  };
}

export async function upsertRequirement(ctx: Ctx, input: UpsertRequirementValue) {
  await requireStaff(ctx);
  const payload = {
    program_id: input.programId,
    course_id: input.courseId,
    category: input.category,
    is_required: input.isRequired,
    credits_toward_degree: input.creditsTowardDegree,
    recommended_term_number: input.recommendedTermNumber ?? null,
  };

  const query = input.id
    ? ctx.supabase
        .from("program_requirements")
        .update(payload)
        .eq("id", input.id)
        .select("id")
        .single()
    : ctx.supabase.from("program_requirements").insert(payload).select("id").single();
  const { data, error } = await query;
  if (error) throw error;

  await writeAudit(
    ctx,
    input.id ? "program_requirements.update" : "program_requirements.create",
    "program_requirements",
    data.id,
    payload,
  );
  return { id: data.id as string };
}

export async function deleteRequirement(ctx: Ctx, requirementId: string) {
  await requireStaff(ctx);
  const { error } = await ctx.supabase
    .from("program_requirements")
    .delete()
    .eq("id", requirementId);
  if (error) throw error;
  await writeAudit(ctx, "program_requirements.delete", "program_requirements", requirementId, null);
  return { ok: true };
}

/* ------------------------------------------------------------------ *
 * Prerequisite rules
 * ------------------------------------------------------------------ */

export async function coursePrereqGroups(ctx: Ctx, courseId: string): Promise<PrereqGroup[]> {
  const { data: groups, error } = await ctx.supabase
    .from("prerequisite_groups")
    .select("id, label, logic, position, min_credits_completed, min_standing_term")
    .eq("course_id", courseId)
    .order("position")
    .limit(50);
  if (error) throw error;

  const ids = (groups ?? []).map((g: { id: string }) => g.id);
  let items: any[] = [];
  if (ids.length > 0) {
    const { data, error: itemError } = await ctx.supabase
      .from("prerequisite_group_items")
      .select(
        "id, group_id, prerequisite_course_id, min_grade_letter, is_corequisite, courses:prerequisite_course_id(code,title_ar,title_en),enrollment_marks(*)",
      )
      .in("group_id", ids)
      .limit(500);
    if (itemError) throw itemError;
    items = data ?? [];
  }

  return (groups ?? []).map((g: any) => ({
    id: g.id,
    label: g.label ?? null,
    logic: g.logic,
    position: g.position ?? 0,
    minCreditsCompleted: g.min_credits_completed ?? null,
    minStandingTerm: g.min_standing_term ?? null,
    items: items
      .filter((i) => i.group_id === g.id)
      .map((i) => ({
        id: i.id,
        prerequisiteCourseId: i.prerequisite_course_id,
        minGradeLetter: i.min_grade_letter ?? null,
        isCorequisite: i.is_corequisite,
        course: i.courses ?? null,
      })),
  }));
}

export async function upsertPrereqGroup(ctx: Ctx, input: UpsertPrereqGroupValue) {
  await requireStaff(ctx);
  const payload = {
    course_id: input.courseId,
    label: input.label ?? null,
    logic: input.logic,
    position: input.position,
    min_credits_completed: input.minCreditsCompleted ?? null,
    min_standing_term: input.minStandingTerm ?? null,
  };
  const query = input.id
    ? ctx.supabase
        .from("prerequisite_groups")
        .update(payload)
        .eq("id", input.id)
        .select("id")
        .single()
    : ctx.supabase.from("prerequisite_groups").insert(payload).select("id").single();
  const { data, error } = await query;
  if (error) throw error;
  await writeAudit(
    ctx,
    input.id ? "prerequisite_groups.update" : "prerequisite_groups.create",
    "prerequisite_groups",
    data.id,
    payload,
  );
  return { id: data.id as string };
}

export async function deletePrereqGroup(ctx: Ctx, groupId: string) {
  await requireStaff(ctx);
  const { error } = await ctx.supabase.from("prerequisite_groups").delete().eq("id", groupId);
  if (error) throw error;
  await writeAudit(ctx, "prerequisite_groups.delete", "prerequisite_groups", groupId, null);
  return { ok: true };
}

export async function addPrereqItem(ctx: Ctx, input: AddPrereqItemValue) {
  await requireStaff(ctx);
  const { data, error } = await ctx.supabase
    .from("prerequisite_group_items")
    .insert({
      group_id: input.groupId,
      prerequisite_course_id: input.prerequisiteCourseId,
      min_grade_letter: input.minGradeLetter ?? null,
      is_corequisite: input.isCorequisite,
    })
    .select("id")
    .single();
  if (error) throw error;
  await writeAudit(ctx, "prerequisite_group_items.create", "prerequisite_group_items", data.id, {
    group_id: input.groupId,
    prerequisite_course_id: input.prerequisiteCourseId,
  });
  return { id: data.id as string };
}

export async function deletePrereqItem(ctx: Ctx, itemId: string) {
  await requireStaff(ctx);
  const { error } = await ctx.supabase.from("prerequisite_group_items").delete().eq("id", itemId);
  if (error) throw error;
  await writeAudit(
    ctx,
    "prerequisite_group_items.delete",
    "prerequisite_group_items",
    itemId,
    null,
  );
  return { ok: true };
}

/* ------------------------------------------------------------------ *
 * Standing + audit
 * ------------------------------------------------------------------ */

/** Everything the evaluator needs about one student, read once. */
export async function studentStanding(ctx: Ctx, studentId: string): Promise<StudentStanding> {
  const { data, error } = await ctx.supabase
    .from("enrollments")
    .select(
      "course_id, grade, grade_letter, grade_code, term_id, courses(credits),enrollment_marks(*)",
    )
    .eq("student_id", studentId)
    .limit(1000);
  if (error) throw error;

  const rows = (data ?? []).map(enrollmentResult);
  const completed: CompletedCourse[] = [];
  const inProgress: string[] = [];

  for (const r of rows as any[]) {
    const graded = r.grade != null || r.grade_code != null;
    if (graded) {
      completed.push({
        courseId: r.course_id,
        gradeLetter: r.grade_letter ?? null,
        gradeCode: enrollmentGpaCode(r) ?? null,
        grade: r.grade == null ? null : Number(r.grade),
        credits: r.courses?.credits ?? 0,
      });
    } else {
      inProgress.push(r.course_id);
    }
  }

  const creditsCompleted = completed
    .filter((c) => c.gradeCode === "P" || (c.gradeCode == null && (c.grade ?? 0) >= 50))
    .reduce((acc, c) => acc + c.credits, 0);

  const terms = new Set(rows.map((r: any) => r.term_id));

  return {
    completed,
    inProgressCourseIds: inProgress,
    creditsCompleted,
    standingTerm: terms.size === 0 ? null : terms.size,
  };
}

async function resolveStudentId(ctx: Ctx, requested: string | null): Promise<string> {
  if (requested) {
    if (await isStaff(ctx)) return requested;
    const { data } = await ctx.supabase
      .from("students")
      .select("id")
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (!data || data.id !== requested) throw new Error("forbidden");
    return requested;
  }
  const { data } = await ctx.supabase
    .from("students")
    .select("id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (!data) throw new Error("not_found");
  return data.id;
}

export async function degreeAudit(ctx: Ctx, requestedStudentId: string | null) {
  const studentId = await resolveStudentId(ctx, requestedStudentId);

  const { data: student, error } = await ctx.supabase
    .from("students")
    .select(
      "id, student_number, program_id, academic_stage, programs(code,name_ar,name_en,degree_level)",
    )
    .eq("id", studentId)
    .maybeSingle();
  if (error) throw error;
  if (!student) throw new Error("not_found");

  const [requirements, standing] = await Promise.all([
    student.program_id ? programRequirements(ctx, student.program_id) : Promise.resolve([]),
    studentStanding(ctx, studentId),
  ]);

  return {
    student,
    standing: {
      creditsCompleted: standing.creditsCompleted,
      standingTerm: standing.standingTerm,
    },
    audit: buildDegreeAudit(requirements, standing),
  };
}

/* ------------------------------------------------------------------ *
 * Eligibility + guarded enrolment
 * ------------------------------------------------------------------ */

export async function checkEligibility(ctx: Ctx, studentId: string, courseId: string) {
  const [groups, standing] = await Promise.all([
    coursePrereqGroups(ctx, courseId),
    studentStanding(ctx, studentId),
  ]);
  return {
    verdict: evaluatePrerequisites(groups, standing),
    creditsCompleted: standing.creditsCompleted,
    standingTerm: standing.standingTerm,
  };
}

export async function enrollStudent(ctx: Ctx, input: EnrollValue) {
  await requireStaff(ctx);

  const { verdict } = await checkEligibility(ctx, input.studentId, input.courseId);

  if (!verdict.satisfied && !input.override) {
    const error = new Error("prerequisites_not_met");
    (error as Error & { missing?: string[] }).missing = verdict.missingCodes;
    throw error;
  }

  // Single database transaction: the enrollment row and its audit entry commit
  // together or not at all, so the audit trail can never silently miss an
  // enrollment. Staff role and eligibility were verified above; the routine is
  // executable by the service role only, and the capacity, prerequisite and
  // billing triggers still fire on the insert (override waivers pass the
  // database guard because the function runs with definer rights).
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("enroll_student_atomic", {
    _student_id: input.studentId,
    _course_id: input.courseId,
    _term_id: input.termId,
    _actor: ctx.userId,
    _overridden: !verdict.satisfied,
    _override_reason: input.overrideReason ?? undefined,
    _missing: verdict.missingCodes,
  });
  if (error) throw error;

  metric(METRICS.enrollments);

  return { ok: true, overridden: !verdict.satisfied };
}
