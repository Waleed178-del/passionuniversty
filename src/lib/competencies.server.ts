/**
 * Substitute-eligibility model (leave → timetable, Phase 2).
 *
 * Phase 1 let a scheduler pick any teacher by hand. This module makes the pick
 * evidence-based: `public.substitute_candidates(session_id)` returns only people
 * who hold a competency the course requires (or have taught the course before),
 * who are not themselves on approved leave that day, and who have no overlapping
 * class. The approved rule is unchanged — when nobody qualifies, the class is
 * cancelled rather than quietly handed to someone unqualified.
 *
 * The SQL function is service-role only, so every call here authorises the
 * caller first. Curating the registers is limited to registry/heads/deans/admins
 * (`private.is_competency_curator`).
 */
import { ErrorCode, fail } from "@/lib/server-errors";
import type {
  SetCourseCompetenciesValue,
  SetInstructorCompetenciesValue,
  SubstituteSuggestion,
  CompetencyCodeValue,
} from "@/lib/competencies.schemas";

type Ctx = { supabase: any; userId: string; correlationId?: string | null };

/** Roles allowed to curate the qualification registers (mirrors the SQL guard). */
export const COMPETENCY_CURATOR_ROLES = [
  "super_admin",
  "admin",
  "registrar",
  "department_head",
  "dean",
] as const;

/** Roles allowed to see and act on substitute suggestions. */
export const SCHEDULE_OFFICER_ROLES = [
  "super_admin",
  "admin",
  "registrar",
  "staff",
  "department_head",
  "dean",
] as const;

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

async function assertRole(ctx: Ctx, allowed: readonly string[], reason: string) {
  const roles = await rolesOf(ctx);
  if (!roles.some((r) => allowed.includes(r))) {
    const { denyForbidden } = await import("@/lib/deny");
    denyForbidden(ctx, reason);
  }
}

/**
 * Ranked substitutes for one pending leave task. Empty means "nobody qualifies",
 * which the UI must present as "cancel this class", not as a loading state.
 */
export async function suggestSubstitutes(
  ctx: Ctx,
  input: { taskId: string },
): Promise<SubstituteSuggestion[]> {
  await assertRole(ctx, SCHEDULE_OFFICER_ROLES, "not a schedule officer");

  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: task } = await admin
    .from("leave_schedule_tasks")
    .select("id,session_id")
    .eq("id", input.taskId)
    .maybeSingle();
  if (!task) fail(ErrorCode.NOT_FOUND, "task missing");

  return candidatesForSession(admin, (task as { session_id: string }).session_id);
}

/** Raw eligibility read, shared with the reassign guard. */
export async function candidatesForSession(
  admin: any,
  sessionId: string,
): Promise<SubstituteSuggestion[]> {
  const { data, error } = await admin.rpc("substitute_candidates", { _session_id: sessionId });
  if (error) fail(ErrorCode.INTERNAL, error);
  return ((data ?? []) as any[]).map((row) => ({
    userId: row.user_id as string,
    fullName: (row.full_name as string) || "",
    competencyMatch: !!row.competency_match,
    taughtBefore: !!row.taught_before,
    matchedCompetencies: (row.matched_competencies ?? []) as CompetencyCodeValue[],
    score: Number(row.score ?? 0),
  }));
}

/** Both registers, for the curation screen. */
export async function competencyRegisters(ctx: Ctx) {
  await assertRole(ctx, COMPETENCY_CURATOR_ROLES, "not a competency curator");

  const [{ data: holders }, { data: courseRows }, { data: teachers }, { data: courses }] =
    await Promise.all([
      ctx.supabase.from("instructor_competencies").select("user_id,competency"),
      ctx.supabase.from("course_competencies").select("course_id,competency"),
      ctx.supabase.from("user_roles").select("user_id,role").in("role", ["teacher", "trainer"]),
      ctx.supabase.from("courses").select("id,code,title_ar,title_en").order("code").limit(500),
    ]);

  const teacherIds = [...new Set(((teachers ?? []) as any[]).map((r) => r.user_id as string))];
  const { data: profiles } = teacherIds.length
    ? await ctx.supabase
        .from("profiles")
        .select("id,full_name_ar,full_name_en,email")
        .in("id", teacherIds)
    : { data: [] as any[] };

  const byUser = new Map<string, CompetencyCodeValue[]>();
  for (const row of (holders ?? []) as any[]) {
    byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row.competency]);
  }
  const byCourse = new Map<string, CompetencyCodeValue[]>();
  for (const row of (courseRows ?? []) as any[]) {
    byCourse.set(row.course_id, [...(byCourse.get(row.course_id) ?? []), row.competency]);
  }

  return {
    instructors: teacherIds.map((id) => {
      const p = ((profiles ?? []) as any[]).find((x) => x.id === id);
      return {
        userId: id,
        name: p?.full_name_en || p?.full_name_ar || p?.email || id.slice(0, 8),
        competencies: byUser.get(id) ?? [],
      };
    }),
    courses: ((courses ?? []) as any[]).map((c) => ({
      courseId: c.id as string,
      code: c.code as string | null,
      titleAr: c.title_ar as string | null,
      titleEn: c.title_en as string | null,
      competencies: byCourse.get(c.id) ?? [],
    })),
  };
}

async function replaceRows(
  admin: any,
  table: "instructor_competencies" | "course_competencies",
  column: "user_id" | "course_id",
  key: string,
  competencies: string[],
  extra: Record<string, unknown>,
) {
  const { error: deleteError } = await admin.from(table).delete().eq(column, key);
  if (deleteError) fail(ErrorCode.INTERNAL, deleteError);
  if (competencies.length === 0) return;
  const { error } = await admin
    .from(table)
    .insert(competencies.map((c) => ({ [column]: key, competency: c, ...extra })) as never);
  if (error) fail(ErrorCode.INTERNAL, error);
}

async function audit(
  admin: any,
  ctx: Ctx,
  action: string,
  entity: string,
  entityId: string,
  metadata: Record<string, unknown>,
) {
  await admin.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity,
    entity_id: entityId,
    metadata: {
      ...metadata,
      ...(ctx.correlationId ? { correlation_id: ctx.correlationId } : {}),
    } as never,
  });
}

/** Sets exactly the competencies a person holds. Curators only, always audited. */
export async function setInstructorCompetencies(ctx: Ctx, input: SetInstructorCompetenciesValue) {
  await assertRole(ctx, COMPETENCY_CURATOR_ROLES, "not a competency curator");
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  await replaceRows(admin, "instructor_competencies", "user_id", input.userId, input.competencies, {
    verified_by: ctx.userId,
    verified_at: new Date().toISOString(),
    note: input.note ?? null,
  });
  await audit(admin, ctx, "competency.instructor_set", "instructor_competencies", input.userId, {
    competencies: input.competencies,
  });
  return { ok: true, competencies: input.competencies };
}

/** Sets exactly the competencies a course requires. Curators only, always audited. */
export async function setCourseCompetencies(ctx: Ctx, input: SetCourseCompetenciesValue) {
  await assertRole(ctx, COMPETENCY_CURATOR_ROLES, "not a competency curator");
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  await replaceRows(
    admin,
    "course_competencies",
    "course_id",
    input.courseId,
    input.competencies,
    {},
  );
  await audit(admin, ctx, "competency.course_set", "course_competencies", input.courseId, {
    competencies: input.competencies,
  });
  return { ok: true, competencies: input.competencies };
}
