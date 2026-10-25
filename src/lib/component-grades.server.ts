import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ComponentMarksInput, type ComponentMarksValue } from "./component-grades";

export async function saveComponentMarks(
  ctx: { supabase: SupabaseClient<Database>; userId: string },
  input: ComponentMarksValue,
) {
  const parsed = ComponentMarksInput.parse(input);
  // The caller-scoped enrollment read and marks write both retain RLS.
  const { data: enrollment, error: readError } = await ctx.supabase
    .from("enrollments")
    .select("id,course_id,term_id,student_id,grade_code")
    .eq("id", parsed.enrollmentId)
    .maybeSingle();
  if (readError) throw readError;
  if (!enrollment) throw new Error("forbidden");
  const { data: roles, error: roleError } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId);
  if (roleError) throw roleError;
  const staff = (roles ?? []).some((r) => r.role === "staff" || r.role === "super_admin");
  if (!staff) {
    const { data: teaching, error } = await ctx.supabase
      .from("course_instructors")
      .select("id")
      .eq("teacher_id", ctx.userId)
      .eq("course_id", enrollment.course_id)
      .limit(1);
    if (error) throw error;
    if (!teaching?.length) throw new Error("forbidden");
  }
  if (enrollment.grade_code) throw new Error("special_grade_active");
  const { error } = await ctx.supabase.from("enrollment_marks").upsert({
    enrollment_id: parsed.enrollmentId,
    practical_max: parsed.practicalMax,
    practical_score: parsed.practicalScore,
    theoretical_max: parsed.theoreticalMax,
    theoretical_score: parsed.theoreticalScore,
    released: parsed.released,
    updated_by: ctx.userId,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return { ok: true };
}
