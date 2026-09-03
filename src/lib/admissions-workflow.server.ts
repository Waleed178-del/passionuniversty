/**
 * Admissions workflow: interview slots, self-service booking, interview
 * completion, decisions and conditional-offer responses.
 *
 * Reads use the caller's own client so row-level rules apply. Writes that must
 * touch rows the caller cannot own (booking a staff-published slot, notifying
 * another user, writing the audit trail) run with the admin client after the
 * caller's authority has been checked here.
 */
import { ErrorCode, fail } from "@/lib/server-errors";
import { requireValue } from "@/lib/self-service-guards";
import {
  CompleteInterviewSchema,
  CreateSlotsSchema,
  DecideSchema,
  InterviewIdSchema,
  OfferResponseSchema,
  SlotIdSchema,
  parseWorkflowInput,
} from "@/lib/admissions-workflow.schemas";
import { isTeachingRole } from "@/lib/roles";

type Ctx = { supabase: any; userId: string };

export type Decision = "admit" | "reject" | "conditional";
export type OfferResponse = "accepted" | "declined";

const STAFF_ROLES = ["staff", "registrar", "super_admin", "dean", "department_head"];

export async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: any) => r.role as string);
}

export async function isStaff(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return STAFF_ROLES.some((r) => roles.includes(r));
}

async function myStudentId(admin: any, userId: string): Promise<string | null> {
  const { data } = await admin.from("students").select("id").eq("user_id", userId).maybeSingle();
  return data?.id ?? null;
}

async function notify(
  admin: any,
  userId: string | null,
  title: string,
  message: string,
  link: string,
) {
  if (!userId) return;
  await admin.from("notifications").insert({
    user_id: userId,
    source_system: "sis",
    title,
    message,
    link,
  });
}

async function audit(
  admin: any,
  actorId: string,
  action: string,
  entityId: string | null,
  metadata: unknown,
) {
  await admin.from("audit_log").insert({
    actor_id: actorId,
    action,
    entity: "admissions",
    entity_id: entityId,
    metadata: metadata as never,
  });
}

/**
 * Traceable trail for self-service and decision attempts: every try is logged
 * with its outcome, so staff can see refused attempts, not only successes.
 */
async function auditAttempt(
  actorId: string,
  action: string,
  entityId: string | null,
  outcome: "attempt" | "success" | "denied",
  metadata: Record<string, unknown> = {},
) {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  await audit(admin, actorId, `${action}.${outcome}`, entityId, {
    ...metadata,
    outcome,
    at: new Date().toISOString(),
  });
}

/** Applies a rate rule to the caller and logs the refusal before throwing. */
async function throttle(
  ctx: Ctx,
  ruleKey: "slotBooking" | "interviewCancel" | "offerResponse" | "admissionDecision",
  action: string,
  entityId: string | null,
) {
  const { RATE_RULES, enforceRateLimit } = await import("@/lib/rate-limit.server");
  try {
    await enforceRateLimit(RATE_RULES[ruleKey], `user:${ctx.userId}`, {
      userId: ctx.userId,
      metadata: { action },
    });
  } catch (error) {
    await auditAttempt(ctx.userId, action, entityId, "denied", { reason: "rate_limited" });
    throw error;
  }
}

/* --------------------------------- reads --------------------------------- */

/** Open future slots plus (for staff/interviewers) their own published slots. */
export async function listSlots(ctx: Ctx) {
  const staff = await isStaff(ctx);
  let q = ctx.supabase
    .from("interview_slots")
    .select("*")
    // Applicants only see strictly-future slots; staff keep a 24h look-back
    // so recently finished interviews remain visible for follow-up.
    .gte(
      "starts_at",
      new Date(staff ? Date.now() - 86_400_000 : Date.now()).toISOString(),
    )
    .order("starts_at");
  if (!staff) q = q.eq("is_available", true).is("booked_by_student_id", null);
  const { data, error } = await q;
  if (error) fail(ErrorCode.INTERNAL, error);
  return { slots: data ?? [], isStaff: staff };
}

/** Interviews the caller may see: own (applicant) or all (staff/interviewer). */
export async function listInterviews(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("interviews")
    .select(
      "*, students(id,student_number,user_id,admission_status,program_id), interview_slots(starts_at,ends_at,mode,location_or_url)",
    )
    .order("starts_at", { ascending: false });
  if (error) fail(ErrorCode.INTERNAL, error);
  return { interviews: data ?? [] };
}

/* --------------------------------- writes -------------------------------- */

export async function createSlots(
  ctx: Ctx,
  rawInput: {
    slots: Array<{
      starts_at: string;
      ends_at: string;
      mode: "in_person" | "online";
      location_or_url?: string | null;
    }>;
    interviewerId?: string | null;
  },
) {
  const input = parseWorkflowInput("createSlots", CreateSlotsSchema, rawInput);
  const staff = await isStaff(ctx);
  const interviewerId = staff ? (input.interviewerId ?? ctx.userId) : ctx.userId;
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

  if (!staff) {
    // Non-staff may only publish slots for themselves and only if they teach.
    const { data } = await admin.from("user_roles").select("role").eq("user_id", ctx.userId);
    const roles = (data ?? []).map((r: any) => r.role as string);
    if (!isTeachingRole(roles)) fail(ErrorCode.FORBIDDEN, "not an interviewer");
  }

  const now = Date.now();
  for (const s of input.slots) {
    const start = new Date(s.starts_at).getTime();
    const end = new Date(s.ends_at).getTime();
    if (Number.isNaN(start) || Number.isNaN(end)) fail(ErrorCode.INVALID_INPUT, "bad slot time");
    if (start <= now) fail(ErrorCode.INVALID_INPUT, "slot starts in the past");
    if (end <= start) fail(ErrorCode.INVALID_INPUT, "slot ends before it starts");
  }

  const rows = input.slots.map((s) => ({
    interviewer_id: interviewerId,
    starts_at: s.starts_at,
    ends_at: s.ends_at,
    mode: s.mode,
    location_or_url: s.location_or_url ?? null,
    is_available: true,
  }));
  const { data: created, error } = await admin.from("interview_slots").insert(rows).select("id");
  if (error) fail(ErrorCode.INTERNAL, error);
  await audit(admin, ctx.userId, "interview_slots.create", null, { count: rows.length });
  return { created: created?.length ?? 0 };
}

export async function deleteSlot(ctx: Ctx, rawSlotId: string) {
  const slotId = parseWorkflowInput("deleteSlot", SlotIdSchema, rawSlotId);
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: slot } = await admin
    .from("interview_slots")
    .select("*")
    .eq("id", slotId)
    .maybeSingle();
  if (!slot) fail(ErrorCode.NOT_FOUND, slotId);
  const staff = await isStaff(ctx);
  if (!staff && slot.interviewer_id !== ctx.userId) fail(ErrorCode.FORBIDDEN, slotId);
  if (slot.booked_by_student_id) fail(ErrorCode.INVALID_INPUT, "slot already booked");
  const { error } = await admin.from("interview_slots").delete().eq("id", slotId);
  if (error) fail(ErrorCode.INTERNAL, error);
  await audit(admin, ctx.userId, "interview_slots.delete", slotId, null);
  return { deleted: true };
}

/** Applicant books an open slot; the interview row and notifications follow. */
export async function bookSlot(ctx: Ctx, rawSlotId: string) {
  const slotId = parseWorkflowInput("bookSlot", SlotIdSchema, rawSlotId);
  await throttle(ctx, "slotBooking", "interviews.book", slotId);
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const studentId = await myStudentId(admin, ctx.userId);
  await auditAttempt(ctx.userId, "interviews.book", slotId, "attempt", { studentId });

  const { data: slot } = await admin
    .from("interview_slots")
    .select("*")
    .eq("id", slotId)
    .maybeSingle();

  const { slotClaimDecision } = await import("@/lib/self-service-guards");
  const decision = slotClaimDecision(slot, studentId);
  if (!decision.ok) {
    await auditAttempt(ctx.userId, "interviews.book", slotId, "denied", {
      reason: decision.reason,
      studentId,
    });
    if (decision.reason === "no_application") fail(ErrorCode.FORBIDDEN, "no application on file");
    if (decision.reason === "not_found") fail(ErrorCode.NOT_FOUND, slotId);
    fail(ErrorCode.INVALID_INPUT, "slot taken");
  }
  // The guard above already refused a null slot/student; narrow explicitly so a
  // future refactor of the guard cannot silently pass a null id to the database.
  const bookedSlot = requireValue(slot, "slot", slotId);
  const bookedStudentId = requireValue(studentId, "studentId", slotId);

  // Conditional update: the first booker wins even under concurrent clicks.
  const { data: claimed, error: claimErr } = await admin
    .from("interview_slots")
    .update({ is_available: false, booked_by_student_id: bookedStudentId })
    .eq("id", slotId)
    .is("booked_by_student_id", null)
    .select("id")
    .maybeSingle();
  if (claimErr) fail(ErrorCode.INTERNAL, claimErr);
  if (!claimed) {
    await auditAttempt(ctx.userId, "interviews.book", slotId, "denied", { reason: "lost_race" });
    fail(ErrorCode.INVALID_INPUT, "slot taken");
  }

  const { data: admission } = await admin
    .from("admissions")
    .select("id")
    .eq("student_id", bookedStudentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: interview, error } = await admin
    .from("interviews")
    .insert({
      admission_id: admission?.id ?? null,
      student_id: bookedStudentId,
      slot_id: slotId,
      interviewer_id: bookedSlot.interviewer_id,
      starts_at: bookedSlot.starts_at,
      ends_at: bookedSlot.ends_at,
      mode: bookedSlot.mode,
      location_or_url: bookedSlot.location_or_url,
      status: "scheduled",
    })
    .select("*")
    .single();
  if (error) fail(ErrorCode.INTERNAL, error);

  const when = new Date(bookedSlot.starts_at).toLocaleString();
  await notify(
    admin,
    ctx.userId,
    "Interview scheduled",
    `Your admission interview is on ${when}. ${bookedSlot.location_or_url ?? ""}`.trim(),
    "/admissions",
  );
  await notify(
    admin,
    bookedSlot.interviewer_id,
    "Interview booked",
    `An applicant booked your slot on ${when}.`,
    "/admissions",
  );
  await audit(admin, ctx.userId, "interviews.book", interview.id, { slotId });
  await auditAttempt(ctx.userId, "interviews.book", interview.id, "success", {
    slotId,
    studentId: bookedStudentId,
  });
  return { interview };
}

export async function completeInterview(
  ctx: Ctx,
  rawInput: { interviewId: string; notes?: string | null; result: "pass" | "fail" | "inconclusive" },
) {
  const input = parseWorkflowInput("completeInterview", CompleteInterviewSchema, rawInput);
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: interview } = await admin
    .from("interviews")
    .select("*")
    .eq("id", input.interviewId)
    .maybeSingle();
  if (!interview) fail(ErrorCode.NOT_FOUND, input.interviewId);
  const staff = await isStaff(ctx);
  if (!staff && interview.interviewer_id !== ctx.userId)
    fail(ErrorCode.FORBIDDEN, input.interviewId);

  const { data: updated, error } = await admin
    .from("interviews")
    .update({ status: "completed", result: input.result, notes: input.notes ?? null })
    .eq("id", input.interviewId)
    .select("*")
    .single();
  if (error) fail(ErrorCode.INTERNAL, error);
  await audit(admin, ctx.userId, "interviews.complete", input.interviewId, {
    result: input.result,
  });
  return { interview: updated };
}

export async function cancelInterview(ctx: Ctx, rawInterviewId: string) {
  const interviewId = parseWorkflowInput("cancelInterview", InterviewIdSchema, rawInterviewId);
  await throttle(ctx, "interviewCancel", "interviews.cancel", interviewId);
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: interview } = await admin
    .from("interviews")
    .select("*")
    .eq("id", interviewId)
    .maybeSingle();
  if (!interview) fail(ErrorCode.NOT_FOUND, interviewId);
  const staff = await isStaff(ctx);
  const studentId = await myStudentId(admin, ctx.userId);
  const isOwner = studentId && interview.student_id === studentId;
  if (!staff && !isOwner && interview.interviewer_id !== ctx.userId) {
    await auditAttempt(ctx.userId, "interviews.cancel", interviewId, "denied", {
      reason: "not_permitted",
    });
    fail(ErrorCode.FORBIDDEN, interviewId);
  }

  await admin.from("interviews").update({ status: "cancelled" }).eq("id", interviewId);
  if (interview.slot_id) {
    await admin
      .from("interview_slots")
      .update({ is_available: true, booked_by_student_id: null })
      .eq("id", interview.slot_id);
  }
  await audit(admin, ctx.userId, "interviews.cancel", interviewId, null);
  await auditAttempt(ctx.userId, "interviews.cancel", interviewId, "success", {
    slotId: interview.slot_id ?? null,
    byStaff: staff,
  });
  return { cancelled: true };
}

const STATUS_FOR_DECISION = {
  admit: "final_accept",
  reject: "rejected",
  conditional: "conditional_accept",
} as const;

/** Staff decision. Writes the admission, the student status, and notifies the applicant. */
export async function decide(
  ctx: Ctx,
  rawInput: {
    admissionId: string;
    decision: Decision;
    conditions?: string | null;
    reason?: string | null;
  },
) {
  const input = parseWorkflowInput("decide", DecideSchema, rawInput);
  await throttle(ctx, "admissionDecision", "admissions.decide", input.admissionId);
  await auditAttempt(ctx.userId, "admissions.decide", input.admissionId, "attempt", {
    decision: input.decision,
  });
  if (!(await isStaff(ctx))) {
    await auditAttempt(ctx.userId, "admissions.decide", input.admissionId, "denied", {
      reason: "not_staff",
    });
    fail(ErrorCode.FORBIDDEN, "not staff");
  }
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

  const { data: admission } = await admin
    .from("admissions")
    .select("id,student_id")
    .eq("id", input.admissionId)
    .maybeSingle();
  if (!admission) fail(ErrorCode.NOT_FOUND, input.admissionId);

  const status = STATUS_FOR_DECISION[input.decision];
  const { error } = await admin
    .from("admissions")
    .update({
      status,
      decision: input.decision,
      decision_reason: input.reason ?? null,
      conditions: input.decision === "conditional" ? (input.conditions ?? null) : null,
      decision_date: new Date().toISOString(),
      offer_response: null,
      offer_responded_at: null,
    })
    .eq("id", input.admissionId);
  if (error) fail(ErrorCode.INTERNAL, error);

  // Since applications became standalone leads, `student_id` may be null until
  // the applicant is provisioned; the student-side updates then have no target.
  const studentId = admission.student_id;
  const { data: student } = studentId
    ? await admin
        .from("students")
        .select("id,user_id,programs(name_ar,name_en)")
        .eq("id", studentId)
        .maybeSingle()
    : { data: null };

  if (studentId) {
    await admin
      .from("students")
      .update({
        admission_status: status,
        enrolled_at: input.decision === "admit" ? new Date().toISOString().slice(0, 10) : null,
      })
      .eq("id", studentId);
  }

  const message =
    input.decision === "conditional"
      ? `Your application received a conditional offer. Conditions: ${input.conditions ?? "—"}`
      : input.decision === "admit"
        ? "Congratulations — your application has been accepted."
        : `Your application was not successful. ${input.reason ?? ""}`.trim();

  const { notifyAndEmail } = await import("@/lib/email.server");
  await notifyAndEmail(admin, {
    userId: student?.user_id ?? null,
    sourceSystem: "sis",
    title: "Admission decision",
    message,
    link: "/admissions",
    template: "admission_decision",
    vars: {
      program: (student as any)?.programs?.name_en ?? "your program",
      status,
      note: message,
    },
  });
  await audit(admin, ctx.userId, "admissions.decide", input.admissionId, {
    decision: input.decision,
  });
  await auditAttempt(ctx.userId, "admissions.decide", input.admissionId, "success", {
    decision: input.decision,
    status,
    studentId: admission.student_id,
  });
  return { decision: input.decision, status };
}

/** Applicant accepts or declines a conditional offer; staff are notified. */
export async function respondToOffer(
  ctx: Ctx,
  rawInput: { admissionId: string; response: OfferResponse },
) {
  const input = parseWorkflowInput("respondToOffer", OfferResponseSchema, rawInput);
  await throttle(ctx, "offerResponse", "admissions.offer_response", input.admissionId);
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const studentId = await myStudentId(admin, ctx.userId);
  await auditAttempt(ctx.userId, "admissions.offer_response", input.admissionId, "attempt", {
    response: input.response,
    studentId,
  });

  const { data: admission } = await admin
    .from("admissions")
    .select("id,student_id,decision,status,offer_response")
    .eq("id", input.admissionId)
    .maybeSingle();

  const { offerResponseDecision } = await import("@/lib/self-service-guards");
  const gate = offerResponseDecision(admission, studentId);
  if (!gate.ok) {
    await auditAttempt(ctx.userId, "admissions.offer_response", input.admissionId, "denied", {
      reason: gate.reason,
      studentId,
    });
    if (gate.reason === "not_owner") fail(ErrorCode.FORBIDDEN, input.admissionId);
    fail(ErrorCode.INVALID_INPUT, gate.reason);
  }

  const ownStudentId = requireValue(studentId, "studentId", input.admissionId);

  const { error } = await admin
    .from("admissions")
    .update({
      offer_response: input.response,
      offer_responded_at: new Date().toISOString(),
      status: input.response === "accepted" ? "final_accept" : "rejected",
    })
    .eq("id", input.admissionId);
  if (error) fail(ErrorCode.INTERNAL, error);

  await admin
    .from("students")
    .update({
      admission_status: input.response === "accepted" ? "final_accept" : "rejected",
      enrolled_at: input.response === "accepted" ? new Date().toISOString().slice(0, 10) : null,
    })
    .eq("id", ownStudentId);

  const { data: staffRows } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["staff", "registrar"])
    .limit(10);
  const { data: student } = await admin
    .from("students")
    .select("student_number")
    .eq("id", ownStudentId)
    .maybeSingle();

  for (const row of staffRows ?? []) {
    await notify(
      admin,
      row.user_id,
      "Conditional offer response",
      `Applicant ${student?.student_number ?? ""} ${input.response} the conditional offer.`,
      "/admissions",
    );
  }
  await audit(admin, ctx.userId, "admissions.offer_response", input.admissionId, {
    response: input.response,
  });
  await auditAttempt(ctx.userId, "admissions.offer_response", input.admissionId, "success", {
    response: input.response,
    studentId: ownStudentId,
  });
  return { response: input.response };
}
