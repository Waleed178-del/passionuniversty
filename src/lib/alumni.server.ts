/**
 * Alumni tracking — server logic.
 *
 * The database owns the rules: one record per graduate, one open job at a
 * time, no end date before a start date, and no outreach for anyone who has
 * not consented. This layer decides who may ask and shapes what they see.
 */
import { ErrorCode, fail } from "@/lib/server-errors";

type Ctx = { supabase: any; userId: string; correlationId?: string | null };

/** The alumni office. */
export const ALUMNI_OFFICER_ROLES = [
  "super_admin",
  "admin",
  "registrar",
  "student_affairs",
] as const;

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

async function assertOfficer(ctx: Ctx, reason: string) {
  const roles = await rolesOf(ctx);
  if (!roles.some((r) => ALUMNI_OFFICER_ROLES.includes(r as never))) {
    const { denyForbidden } = await import("@/lib/deny");
    denyForbidden(ctx, reason);
  }
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function audit(
  action: string,
  ctx: Ctx,
  entityId: string | null,
  metadata: Record<string, unknown>,
) {
  const db = await admin();
  await db.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity: "alumni",
    entity_id: entityId,
    metadata: {
      ...metadata,
      ...(ctx.correlationId ? { correlation_id: ctx.correlationId } : {}),
    } as never,
  });
}

/* ------------------------------- register ------------------------------- */

export async function alumniRegister(
  ctx: Ctx,
  input: { search?: string; graduationYear?: number; page: number; pageSize: number },
) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  const from = (input.page - 1) * input.pageSize;

  let query = db
    .from("alumni")
    .select(
      "*, students(student_number, user_id, profiles(full_name_ar, full_name_en)), programs(name_ar, name_en), alumni_employment(id, employer, job_title, sector, country, related_to_study, started_on, ended_on), alumni_further_study(id, institution, qualification, field, started_on, ended_on)",
      { count: "exact" },
    )
    .order("graduation_year", { ascending: false })
    .range(from, from + input.pageSize - 1);

  if (input.graduationYear) query = query.eq("graduation_year", input.graduationYear);

  const { data, error, count } = await query;
  if (error) fail(ErrorCode.INTERNAL, error);

  let rows = (data ?? []) as any[];
  if (input.search) {
    const needle = input.search.toLowerCase();
    rows = rows.filter((r) => {
      const p = r.students?.profiles ?? {};
      return [r.students?.student_number, p.full_name_ar, p.full_name_en, r.contact_email]
        .filter(Boolean)
        .some((v: string) => v.toLowerCase().includes(needle));
    });
  }

  const withOutcome = rows.filter(
    (r) => (r.alumni_employment ?? []).length > 0 || (r.alumni_further_study ?? []).length > 0,
  ).length;

  return { rows, total: count ?? rows.length, withOutcome };
}

export async function graduationCandidates(ctx: Ctx, input: { search?: string }) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  let query = db
    .from("students")
    .select("id, student_number, user_id, program_id, profiles(full_name_ar, full_name_en)")
    .limit(25);
  if (input.search) query = query.ilike("student_number", `%${input.search}%`);
  const { data, error } = await query;
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}

export async function saveAlumnus(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();

  const { data: student } = await db
    .from("students")
    .select("id, user_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student) fail(ErrorCode.NOT_FOUND, "unknown_student");

  const payload = {
    student_id: input.studentId,
    user_id: student.user_id ?? null,
    graduation_year: input.graduationYear,
    program_id: input.programId ?? null,
    contact_email: input.contactEmail ?? null,
    contact_phone: input.contactPhone ?? null,
    city: input.city ?? null,
    country: input.country ?? null,
    linkedin_url: input.linkedinUrl ?? null,
    contact_consent: input.contactConsent ?? false,
    notes: input.notes ?? null,
  };

  const { data, error } = input.id
    ? await db.from("alumni").update(payload).eq("id", input.id).select().single()
    : await db.from("alumni").insert(payload).select().single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit(input.id ? "alumni.updated" : "alumni.created", ctx, data.id, {
    student_id: input.studentId,
  });
  return data;
}

/* ------------------------------- outcomes ------------------------------- */

export async function saveEmployment(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  const payload = {
    alumni_id: input.alumniId,
    employer: input.employer,
    job_title: input.jobTitle,
    sector: input.sector ?? null,
    country: input.country ?? null,
    related_to_study: input.relatedToStudy ?? true,
    started_on: input.startedOn,
    ended_on: input.endedOn ?? null,
  };
  const { data, error } = input.id
    ? await db.from("alumni_employment").update(payload).eq("id", input.id).select().single()
    : await db.from("alumni_employment").insert(payload).select().single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit("alumni.employment.saved", ctx, data.id, { alumni_id: input.alumniId });
  return data;
}

export async function saveFurtherStudy(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  const payload = {
    alumni_id: input.alumniId,
    institution: input.institution,
    qualification: input.qualification,
    field: input.field ?? null,
    started_on: input.startedOn,
    ended_on: input.endedOn ?? null,
  };
  const { data, error } = input.id
    ? await db.from("alumni_further_study").update(payload).eq("id", input.id).select().single()
    : await db.from("alumni_further_study").insert(payload).select().single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit("alumni.study.saved", ctx, data.id, { alumni_id: input.alumniId });
  return data;
}

/* ------------------------------- outreach ------------------------------- */

/**
 * Requests outreach. Nothing counts as contact until a supervisor approves it,
 * so this only records the intent — the database keeps it `pending`.
 */
export async function logOutreach(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  const { data, error } = await db
    .from("alumni_outreach")
    .insert({
      alumni_id: input.alumniId,
      channel: input.channel,
      summary: input.summary,
      response: input.response ?? null,
      contacted_by: ctx.userId,
      requested_by: ctx.userId,
      status: "pending",
    })
    .select()
    .single();
  // The consent trigger refuses this insert when the graduate has opted out.
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit("alumni.outreach.requested", ctx, data.id, { channel: input.channel });
  return data;
}

export async function outreachFor(ctx: Ctx, input: { alumniId: string }) {
  await assertOfficer(ctx, "not alumni office");
  const db = await admin();
  const { data, error } = await db
    .from("alumni_outreach")
    .select("*")
    .eq("alumni_id", input.alumniId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}

async function assertApprover(ctx: Ctx) {
  const { OUTREACH_APPROVER_ROLE_NAMES } = await import("@/lib/alumni-client");
  const roles = await rolesOf(ctx);
  if (!roles.some((r) => (OUTREACH_APPROVER_ROLE_NAMES as readonly string[]).includes(r))) {
    const { denyForbidden } = await import("@/lib/deny");
    denyForbidden(ctx, "not an outreach approver");
  }
}

/** Every outreach request still awaiting a decision, newest first. */
export async function pendingOutreach(ctx: Ctx) {
  await assertApprover(ctx);
  const db = await admin();
  const { data, error } = await db
    .from("alumni_outreach")
    .select("*, alumni(id, contact_consent, students(profiles(full_name_en, full_name_ar)))")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}

/**
 * Approves or refuses one outreach request. The database re-checks consent at
 * this moment and refuses self-approval, so a lapsed opt-in cannot slip through.
 */
export async function decideOutreach(
  ctx: Ctx,
  input: { id: string; approve: boolean; note?: string },
) {
  await assertApprover(ctx);
  const db = await admin();
  const { data: row, error: readError } = await db
    .from("alumni_outreach")
    .select("id, status, requested_by")
    .eq("id", input.id)
    .maybeSingle();
  if (readError) fail(ErrorCode.INTERNAL, readError);
  if (!row) fail(ErrorCode.NOT_FOUND, "outreach_not_found");
  if (row.status !== "pending") fail(ErrorCode.INVALID_INPUT, "already_decided");
  if (row.requested_by === ctx.userId) fail(ErrorCode.FORBIDDEN, "self_approval");

  const { data, error } = await db
    .from("alumni_outreach")
    .update({
      status: input.approve ? "approved" : "rejected",
      decided_by: ctx.userId,
      decided_at: new Date().toISOString(),
      decision_note: input.note ?? null,
      ...(input.approve ? { contacted_at: new Date().toISOString() } : {}),
    })
    .eq("id", input.id)
    .select()
    .single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit(
    input.approve ? "alumni.outreach.approved" : "alumni.outreach.rejected",
    ctx,
    data.id,
    {
      alumni_id: data.alumni_id,
    },
  );
  return data;
}

/* ------------------------------ own record ------------------------------ */

export async function myAlumniRecord(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("alumni")
    .select("*, alumni_employment(*), alumni_further_study(*)")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  return data ?? null;
}

export async function updateOwnAlumniProfile(ctx: Ctx, input: any) {
  const { data, error } = await ctx.supabase
    .from("alumni")
    .update({
      contact_email: input.contactEmail ?? null,
      contact_phone: input.contactPhone ?? null,
      city: input.city ?? null,
      country: input.country ?? null,
      linkedin_url: input.linkedinUrl ?? null,
      contact_consent: input.contactConsent,
    })
    .eq("user_id", ctx.userId)
    .select()
    .maybeSingle();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  if (!data) fail(ErrorCode.NOT_FOUND, "no_alumni_record");
  await audit("alumni.self.updated", ctx, data.id, { consent: input.contactConsent });
  return data;
}
