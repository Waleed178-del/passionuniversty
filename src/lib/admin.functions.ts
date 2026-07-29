import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: any; userId: string };

async function rolesOf(context: Ctx): Promise<string[]> {
  const { data } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId);
  return (data ?? []).map((r: { role: string }) => r.role);
}

/** Writes an audit entry as the service role (audit_log inserts are locked down). */
export const recordAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    action: string;
    entity: string;
    entityId?: string | null;
    metadata?: Record<string, unknown> | null;
  }) => input)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("audit_log").insert({
      actor_id: context.userId,
      action: data.action,
      entity: data.entity,
      entity_id: data.entityId ?? null,
      metadata: (data.metadata ?? null) as never,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Grants or revokes a role. Super admin only. */
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; role: string; grant: boolean }) => input)
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context as Ctx);
    if (!roles.includes("super_admin")) throw new Error("Forbidden");
    if (data.userId === context.userId && data.role === "super_admin" && !data.grant) {
      throw new Error("You cannot revoke your own super admin role");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.grant) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: data.role as never }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", data.role as never);
      if (error) throw new Error(error.message);
    }
    await supabaseAdmin.from("audit_log").insert({
      actor_id: context.userId,
      action: data.grant ? "role.grant" : "role.revoke",
      entity: "user_roles",
      entity_id: data.userId,
      metadata: { role: data.role } as never,
    });
    return { ok: true };
  });

const POINTS: Record<string, number> = {
  "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7,
  "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, F: 0,
};

function letterFor(grade: number): string {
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

/** Snapshots a student's enrollments into transcripts and computes the GPA. */
export const generateTranscript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { studentId: string }) => input)
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context as Ctx);
    const privileged = roles.includes("staff") || roles.includes("super_admin");
    if (!privileged) {
      const { data: own } = await context.supabase
        .from("students")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!own || own.id !== data.studentId) throw new Error("Forbidden");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: student, error: sErr } = await supabaseAdmin
      .from("students")
      .select("id, user_id, student_number, program_id, enrolled_at, programs(name_ar,name_en)")
      .eq("id", data.studentId)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!student) throw new Error("Student not found");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name_ar, full_name_en")
      .eq("id", student.user_id)
      .maybeSingle();

    const { data: rows, error: eErr } = await supabaseAdmin
      .from("enrollments")
      .select("grade, grade_letter, courses(code,title_ar,title_en,credits), academic_terms:term_id(name_ar,name_en,start_date)")
      .eq("student_id", data.studentId);
    if (eErr) throw new Error(eErr.message);

    let credits = 0;
    let points = 0;
    const courses = (rows ?? []).map((r: any) => {
      const c = r.courses;
      const letter = r.grade_letter || (r.grade != null ? letterFor(Number(r.grade)) : null);
      if (letter && c?.credits) {
        credits += c.credits;
        points += (POINTS[letter] ?? 0) * c.credits;
      }
      return {
        code: c?.code ?? "",
        title_ar: c?.title_ar ?? "",
        title_en: c?.title_en ?? "",
        credits: c?.credits ?? 0,
        grade: r.grade,
        grade_letter: letter,
        term_ar: r.academic_terms?.name_ar ?? "",
        term_en: r.academic_terms?.name_en ?? "",
        term_start: r.academic_terms?.start_date ?? "",
      };
    });

    const gpa = credits > 0 ? Number((points / credits).toFixed(2)) : 0;

    const snapshot = {
      student_number: student.student_number,
      full_name_ar: (student as any).profiles?.full_name_ar ?? null,
      full_name_en: (student as any).profiles?.full_name_en ?? null,
      program_ar: (student as any).programs?.name_ar ?? null,
      program_en: (student as any).programs?.name_en ?? null,
      enrolled_at: student.enrolled_at,
      total_credits: credits,
      gpa,
      courses,
    };

    const { data: inserted, error: tErr } = await supabaseAdmin
      .from("transcripts")
      .insert({ student_id: data.studentId, snapshot_json: snapshot as never })
      .select("id, generated_at, snapshot_json")
      .single();
    if (tErr) throw new Error(tErr.message);

    await supabaseAdmin.from("audit_log").insert({
      actor_id: context.userId,
      action: "transcript.generate",
      entity: "transcripts",
      entity_id: inserted.id,
      metadata: { student_id: data.studentId, gpa } as never,
    });

    return inserted;
  });
