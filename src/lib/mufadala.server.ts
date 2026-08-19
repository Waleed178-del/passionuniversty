/**
 * Course selection ("Mufadala") rounds.
 *
 * A round collects one ranked preference list per student, then the database
 * routine `allocate_preference_round` walks every submission in hand-in order
 * and awards the highest-ranked offering that passes prerequisites and still has
 * a free seat. Allocation, seat accounting, and the resulting enrolments happen
 * inside that single transaction under an advisory lock — the application never
 * splits them, so two operators cannot over-fill a section.
 *
 * Everything a student can reach goes through their own RLS-scoped client;
 * officer-only reads and writes are additionally gated here so the UI gets a
 * clean `forbidden` instead of an empty list.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type {
  DecideSubmissionValue,
  ListSubmissionsValue,
  SavePreferencesValue,
  SetRoundStatusValue,
  UpsertRoundValue,
} from "@/lib/mufadala.schemas";
import { roundIsOpen } from "@/lib/mufadala.schemas";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

const OFFICER_ROLES = [
  "staff",
  "super_admin",
  "registrar",
  "student_affairs",
  "department_head",
  "dean",
];

const ROUND_COLS =
  "id,term_id,name_ar,name_en,status,opens_at,closes_at,min_preferences,max_preferences,max_credits,instructions_ar,instructions_en,allocated_at,created_at";

const SUBMISSION_COLS =
  "id,round_id,student_id,status,submitted_at,validated_at,decided_at,reviewed_by,review_note,created_at";

const ITEM_COLS = "id,submission_id,offering_id,rank,outcome,outcome_reason";

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r) => r.role as string);
}

export async function isSelectionOfficer(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return OFFICER_ROLES.some((r) => roles.includes(r));
}

async function requireOfficer(ctx: Ctx) {
  if (!(await isSelectionOfficer(ctx))) throw new Error("forbidden");
}

async function writeAudit(
  ctx: Ctx,
  action: string,
  entityId: string | null,
  metadata: Record<string, unknown>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity: "preference_rounds",
    entity_id: entityId,
    metadata: metadata as never,
  });
}

async function myStudentId(ctx: Ctx): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("students")
    .select("id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  return data?.id ?? null;
}

/* ------------------------------------------------------------------ *
 * Rounds
 * ------------------------------------------------------------------ */

export async function listRounds(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("preference_rounds")
    .select(`${ROUND_COLS},academic_terms(name_ar,name_en,is_active)`)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function upsertRound(ctx: Ctx, input: UpsertRoundValue) {
  await requireOfficer(ctx);
  if (input.minPreferences > input.maxPreferences) throw new Error("invalid_bounds");

  const row = {
    term_id: input.termId,
    name_ar: input.nameAr,
    name_en: input.nameEn,
    opens_at: input.opensAt ?? null,
    closes_at: input.closesAt ?? null,
    min_preferences: input.minPreferences,
    max_preferences: input.maxPreferences,
    max_credits: input.maxCredits ?? null,
    instructions_ar: input.instructionsAr ?? null,
    instructions_en: input.instructionsEn ?? null,
  };

  const query = input.id
    ? ctx.supabase.from("preference_rounds").update(row).eq("id", input.id)
    : ctx.supabase.from("preference_rounds").insert({ ...row, created_by: ctx.userId });

  const { data, error } = await query.select(ROUND_COLS).single();
  if (error) throw error;

  await writeAudit(ctx, input.id ? "preference_round.update" : "preference_round.create", data.id, {
    name_en: input.nameEn,
    term_id: input.termId,
  });
  return data;
}

export async function setRoundStatus(ctx: Ctx, input: SetRoundStatusValue) {
  await requireOfficer(ctx);
  const { data, error } = await ctx.supabase
    .from("preference_rounds")
    .update({ status: input.status })
    .eq("id", input.roundId)
    .select(ROUND_COLS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");

  await writeAudit(ctx, "preference_round.status", input.roundId, { status: input.status });
  return data;
}

/** Offerings a student may rank in this round: open sections of the round's term. */
export async function roundOfferings(ctx: Ctx, roundId: string) {
  const { data: round, error: roundError } = await ctx.supabase
    .from("preference_rounds")
    .select("id,term_id")
    .eq("id", roundId)
    .maybeSingle();
  if (roundError) throw roundError;
  if (!round) throw new Error("not_found");

  const { data, error } = await ctx.supabase
    .from("course_offerings")
    .select(
      "id,course_id,section_number,capacity,enrolled_count,enrollment_status,courses(code,title_ar,title_en,credits)",
    )
    .eq("term_id", round.term_id)
    .eq("enrollment_status", "open")
    .order("section_number")
    .limit(500);
  if (error) throw error;
  return data ?? [];
}

/* ------------------------------------------------------------------ *
 * Student side
 * ------------------------------------------------------------------ */

/** The round a student should be looking at, plus their own list. */
export async function myRoundView(ctx: Ctx, roundId?: string) {
  const studentId = await myStudentId(ctx);

  let round;
  if (roundId) {
    const { data, error } = await ctx.supabase
      .from("preference_rounds")
      .select(ROUND_COLS)
      .eq("id", roundId)
      .maybeSingle();
    if (error) throw error;
    round = data;
  } else {
    const { data, error } = await ctx.supabase
      .from("preference_rounds")
      .select(ROUND_COLS)
      .in("status", ["open", "closed", "allocated", "published"])
      .order("status")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    round = data;
  }

  if (!round) return { round: null, submission: null, items: [], offerings: [], studentId };

  const [{ data: submission }, offerings] = await Promise.all([
    studentId
      ? ctx.supabase
          .from("preference_submissions")
          .select(SUBMISSION_COLS)
          .eq("round_id", round.id)
          .eq("student_id", studentId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    roundOfferings(ctx, round.id),
  ]);

  let items: Awaited<ReturnType<typeof itemsOf>> = [];
  if (submission) items = await itemsOf(ctx, submission.id);

  return { round, submission: submission ?? null, items, offerings, studentId };
}

async function itemsOf(ctx: Ctx, submissionId: string) {
  const { data, error } = await ctx.supabase
    .from("preference_items")
    .select(`${ITEM_COLS},course_offerings(section_number,courses(code,title_ar,title_en,credits))`)
    .eq("submission_id", submissionId)
    .order("rank");
  if (error) throw error;
  return data ?? [];
}

/**
 * Replaces the student's ranked list. Ranks are derived from array order, so the
 * client never sends a rank that could collide with the unique index.
 */
export async function savePreferences(ctx: Ctx, input: SavePreferencesValue) {
  const studentId = await myStudentId(ctx);
  if (!studentId) throw new Error("forbidden");

  const { data: round, error: roundError } = await ctx.supabase
    .from("preference_rounds")
    .select("id,status,opens_at,closes_at,max_preferences")
    .eq("id", input.roundId)
    .maybeSingle();
  if (roundError) throw roundError;
  if (!round) throw new Error("not_found");
  if (!roundIsOpen(round)) throw new Error("round_closed");
  if (input.offeringIds.length > round.max_preferences) throw new Error("too_many");
  if (new Set(input.offeringIds).size !== input.offeringIds.length) throw new Error("duplicate");

  const { data: existing } = await ctx.supabase
    .from("preference_submissions")
    .select("id,status")
    .eq("round_id", round.id)
    .eq("student_id", studentId)
    .maybeSingle();

  let submissionId = existing?.id ?? null;
  if (existing && existing.status !== "draft") throw new Error("already_submitted");

  if (!submissionId) {
    const { data, error } = await ctx.supabase
      .from("preference_submissions")
      .insert({ round_id: round.id, student_id: studentId })
      .select("id")
      .single();
    if (error) throw error;
    submissionId = data.id;
  }

  const { error: deleteError } = await ctx.supabase
    .from("preference_items")
    .delete()
    .eq("submission_id", submissionId);
  if (deleteError) throw deleteError;

  if (input.offeringIds.length > 0) {
    const { error: insertError } = await ctx.supabase.from("preference_items").insert(
      input.offeringIds.map((offeringId, index) => ({
        submission_id: submissionId as string,
        offering_id: offeringId,
        rank: index + 1,
      })),
    );
    if (insertError) throw insertError;
  }

  return { submissionId, count: input.offeringIds.length };
}

/** Hands the list in. The database checks min/max count and the legal transition. */
export async function submitPreferences(ctx: Ctx, roundId: string) {
  const studentId = await myStudentId(ctx);
  if (!studentId) throw new Error("forbidden");

  const { data, error } = await ctx.supabase
    .from("preference_submissions")
    .update({ status: "submitted", submitted_at: new Date().toISOString() })
    .eq("round_id", roundId)
    .eq("student_id", studentId)
    .eq("status", "draft")
    .select(SUBMISSION_COLS)
    .maybeSingle();

  if (error) {
    if (error.message.includes("TOO_FEW_PREFERENCES")) throw new Error("too_few");
    if (error.message.includes("TOO_MANY_PREFERENCES")) throw new Error("too_many");
    if (error.message.includes("ILLEGAL_TRANSITION")) throw new Error("already_submitted");
    throw error;
  }
  if (!data) throw new Error("not_found");
  return data;
}

/** Pulls a hand-in back to draft while the round is still open. */
export async function withdrawPreferences(ctx: Ctx, roundId: string) {
  const studentId = await myStudentId(ctx);
  if (!studentId) throw new Error("forbidden");

  const { data: round } = await ctx.supabase
    .from("preference_rounds")
    .select("id,status,opens_at,closes_at")
    .eq("id", roundId)
    .maybeSingle();
  if (!round || !roundIsOpen(round)) throw new Error("round_closed");

  const { data, error } = await ctx.supabase
    .from("preference_submissions")
    .update({ status: "draft", submitted_at: null })
    .eq("round_id", roundId)
    .eq("student_id", studentId)
    .eq("status", "submitted")
    .select(SUBMISSION_COLS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

/* ------------------------------------------------------------------ *
 * Officer side
 * ------------------------------------------------------------------ */

export async function listSubmissions(ctx: Ctx, input: ListSubmissionsValue) {
  await requireOfficer(ctx);

  let query = ctx.supabase
    .from("preference_submissions")
    .select(
      `${SUBMISSION_COLS},students(student_number,profiles(full_name_ar,full_name_en)),preference_items(${ITEM_COLS},course_offerings(section_number,courses(code,title_ar,title_en)))`,
    )
    .eq("round_id", input.roundId)
    .order("submitted_at", { ascending: true, nullsFirst: false })
    .limit(500);

  if (input.status !== "all") query = query.eq("status", input.status);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function decideSubmission(ctx: Ctx, input: DecideSubmissionValue) {
  await requireOfficer(ctx);

  const { data, error } = await ctx.supabase
    .from("preference_submissions")
    .update({
      status: input.decision,
      review_note: input.note || null,
      reviewed_by: ctx.userId,
      ...(input.decision === "validated" ? { validated_at: new Date().toISOString() } : {}),
    })
    .eq("id", input.submissionId)
    .select(SUBMISSION_COLS)
    .maybeSingle();

  if (error) {
    if (error.message.includes("ILLEGAL_TRANSITION")) throw new Error("illegal_transition");
    if (error.message.includes("forbidden")) throw new Error("forbidden");
    throw error;
  }
  if (!data) throw new Error("not_found");

  await writeAudit(ctx, "preference_submission.decide", input.submissionId, {
    decision: input.decision,
    note: input.note || null,
  });
  return data;
}

/**
 * Runs the allocation transaction and reports the tallies.
 *
 * The routine is service-role only; the officer check happens here and the
 * verified actor is passed through, where the routine authorises it again.
 */
export async function allocateRound(ctx: Ctx, roundId: string) {
  await requireOfficer(ctx);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("allocate_preference_round", {
    _round_id: roundId,
    _actor: ctx.userId,
  });
  if (error) {
    if (error.message.includes("forbidden")) throw new Error("forbidden");
    if (error.message.includes("not_found")) throw new Error("not_found");
    if (error.message.includes("round_busy")) throw new Error("round_busy");
    if (error.message.includes("ROUND_NOT_CLOSED")) throw new Error("round_not_closed");
    throw error;
  }
  return data as { ok: boolean; confirmed: number; rejected: number };
}
