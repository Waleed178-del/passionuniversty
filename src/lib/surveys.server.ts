/**
 * Surveys — server logic.
 *
 * Anonymity is structural, not a promise: a submitted response carries no
 * person on it at all. The only thing recorded about a person is that their
 * invitation was answered. Because of that, submission and every read of the
 * answers has to run through the service-role client here, behind role checks,
 * and results are refused entirely until enough responses exist to make a
 * single respondent unidentifiable.
 */
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  answerIsEmpty,
  averageRating,
  canShowResults,
  isOpen,
  tally,
} from "@/lib/surveys.schemas";

type Ctx = { supabase: any; userId: string; correlationId?: string | null };

export const SURVEY_OFFICER_ROLES = [
  "super_admin",
  "admin",
  "registrar",
  "student_affairs",
  "dean",
] as const;

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

async function assertOfficer(ctx: Ctx, reason: string) {
  const roles = await rolesOf(ctx);
  if (!roles.some((r) => SURVEY_OFFICER_ROLES.includes(r as never))) {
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
    entity: "survey",
    entity_id: entityId,
    metadata: {
      ...metadata,
      ...(ctx.correlationId ? { correlation_id: ctx.correlationId } : {}),
    } as never,
  });
}

/* ------------------------------- authoring ------------------------------- */

export async function listForms(ctx: Ctx) {
  await assertOfficer(ctx, "not survey officer");
  const db = await admin();
  const { data, error } = await db
    .from("survey_forms")
    .select(
      "*, academic_terms(name_ar, name_en), survey_questions(id, ordinal, kind, prompt_ar, prompt_en, options, is_required), survey_invitations(count), survey_responses(count)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}

export async function saveForm(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not survey officer");
  const db = await admin();
  const payload = {
    kind: input.kind,
    title_ar: input.titleAr,
    title_en: input.titleEn,
    intro_ar: input.introAr ?? null,
    intro_en: input.introEn ?? null,
    term_id: input.termId ?? null,
    ...(input.opensAt ? { opens_at: input.opensAt } : {}),
    closes_at: input.closesAt ?? null,
    is_published: input.isPublished ?? false,
    min_responses: input.minResponses,
    created_by: ctx.userId,
  };
  const { data, error } = input.id
    ? await db.from("survey_forms").update(payload).eq("id", input.id).select().single()
    : await db.from("survey_forms").insert(payload).select().single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  await audit(input.id ? "survey.updated" : "survey.created", ctx, data.id, {
    published: payload.is_published,
  });
  return data;
}

export async function saveQuestion(ctx: Ctx, input: any) {
  await assertOfficer(ctx, "not survey officer");
  if (
    (input.kind === "single_choice" || input.kind === "multi_choice") &&
    (input.options ?? []).length < 2
  ) {
    fail(ErrorCode.INVALID_INPUT, "choice_question_needs_options");
  }
  const db = await admin();
  const payload = {
    form_id: input.formId,
    ordinal: input.ordinal,
    kind: input.kind,
    prompt_ar: input.promptAr,
    prompt_en: input.promptEn,
    options: input.options ?? [],
    is_required: input.isRequired ?? true,
  };
  const { data, error } = input.id
    ? await db.from("survey_questions").update(payload).eq("id", input.id).select().single()
    : await db.from("survey_questions").insert(payload).select().single();
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  return data;
}

export async function deleteQuestion(ctx: Ctx, input: { id: string }) {
  await assertOfficer(ctx, "not survey officer");
  const db = await admin();
  const { error } = await db.from("survey_questions").delete().eq("id", input.id);
  if (error) fail(ErrorCode.INVALID_INPUT, error);
  return { ok: true };
}

/**
 * Draw up the invitation list. Course feedback invites every student enrolled
 * in the term, once per course they took. The graduate survey invites every
 * graduate with a linked account. Re-running it only adds what is missing.
 */
export async function inviteAudience(ctx: Ctx, input: { formId: string }) {
  await assertOfficer(ctx, "not survey officer");
  const db = await admin();
  const { data: form, error: formError } = await db
    .from("survey_forms")
    .select("*")
    .eq("id", input.formId)
    .maybeSingle();
  if (formError) fail(ErrorCode.INTERNAL, formError);
  if (!form) fail(ErrorCode.NOT_FOUND, "unknown_form");

  let rows: { form_id: string; user_id: string; course_id: string | null }[] = [];

  if (form.kind === "course_feedback") {
    if (!form.term_id) fail(ErrorCode.INVALID_INPUT, "term_required");
    const { data, error } = await db
      .from("enrollments")
      .select("course_id, students(user_id)")
      .eq("term_id", form.term_id);
    if (error) fail(ErrorCode.INTERNAL, error);
    rows = (data ?? [])
      .filter((e: any) => e.students?.user_id)
      .map((e: any) => ({
        form_id: form.id,
        user_id: e.students.user_id as string,
        course_id: e.course_id as string,
      }));
  } else {
    const { data, error } = await db.from("alumni").select("user_id").not("user_id", "is", null);
    if (error) fail(ErrorCode.INTERNAL, error);
    rows = (data ?? []).map((a: any) => ({
      form_id: form.id,
      user_id: a.user_id as string,
      course_id: null,
    }));
  }

  if (rows.length === 0) return { invited: 0 };

  const { error: insertError } = await db
    .from("survey_invitations")
    .upsert(rows, { onConflict: "form_id,user_id,course_id", ignoreDuplicates: true });
  if (insertError) fail(ErrorCode.INTERNAL, insertError);

  await db.from("notifications").insert(
    [...new Set(rows.map((r) => r.user_id))].map((userId) => ({
      user_id: userId,
      source_system: "sis",
      title: form.title_en,
      message: "A questionnaire is waiting for your answers.",
      link: "/surveys",
    })) as never,
  );

  await audit("survey.invited", ctx, form.id, { count: rows.length });
  return { invited: rows.length };
}

/* ------------------------------ responding ------------------------------ */

export async function myInvitations(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("survey_invitations")
    .select(
      "id, form_id, course_id, has_responded, responded_at, survey_forms(id, kind, title_ar, title_en, intro_ar, intro_en, is_published, opens_at, closes_at), courses(code, name_ar:title_ar, name_en:title_en)",
    )
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []).filter((row: any) => isOpen(row.survey_forms ?? {}) || row.has_responded);
}

export async function surveyQuestions(ctx: Ctx, input: { formId: string }) {
  const { data, error } = await ctx.supabase
    .from("survey_questions")
    .select("*")
    .eq("form_id", input.formId)
    .order("ordinal");
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}

export async function submitSurvey(
  ctx: Ctx,
  input: {
    invitationId: string;
    answers: {
      questionId: string;
      rating?: number;
      choices: string[];
      textValue?: string;
    }[];
  },
) {
  const db = await admin();

  const { data: invitation, error: invError } = await db
    .from("survey_invitations")
    .select("*, survey_forms(*)")
    .eq("id", input.invitationId)
    .maybeSingle();
  if (invError) fail(ErrorCode.INTERNAL, invError);
  if (!invitation || invitation.user_id !== ctx.userId) {
    const { denyForbidden } = await import("@/lib/deny");
    denyForbidden(ctx, "invitation not owned");
  }
  if (invitation.has_responded) fail(ErrorCode.INVALID_INPUT, "already_answered");
  if (!isOpen(invitation.survey_forms ?? {})) fail(ErrorCode.INVALID_INPUT, "survey_closed");

  const { data: questions, error: qError } = await db
    .from("survey_questions")
    .select("id, kind, options, is_required")
    .eq("form_id", invitation.form_id);
  if (qError) fail(ErrorCode.INTERNAL, qError);

  const byId = new Map<string, any>((questions ?? []).map((q: any) => [q.id as string, q]));
  for (const q of questions ?? []) {
    const answer = input.answers.find((a) => a.questionId === q.id);
    if (q.is_required && (!answer || answerIsEmpty(answer))) {
      fail(ErrorCode.INVALID_INPUT, "missing_required_answer");
    }
  }
  for (const answer of input.answers) {
    const q = byId.get(answer.questionId);
    if (!q) fail(ErrorCode.INVALID_INPUT, "unknown_question");
    const allowed: string[] = Array.isArray(q.options) ? (q.options as string[]) : [];
    if (q.kind === "single_choice" && answer.choices.length > 1) {
      fail(ErrorCode.INVALID_INPUT, "one_choice_only");
    }
    if (
      (q.kind === "single_choice" || q.kind === "multi_choice") &&
      answer.choices.some((c) => !allowed.includes(c))
    ) {
      fail(ErrorCode.INVALID_INPUT, "choice_not_offered");
    }
  }

  // The response carries the course, never the person.
  const { data: response, error: rError } = await db
    .from("survey_responses")
    .insert({ form_id: invitation.form_id, course_id: invitation.course_id })
    .select()
    .single();
  if (rError) fail(ErrorCode.INTERNAL, rError);

  const { error: aError } = await db.from("survey_answers").insert(
    input.answers.map((a) => ({
      response_id: response.id,
      question_id: a.questionId,
      rating: a.rating ?? null,
      choices: a.choices ?? [],
      text_value: a.textValue ?? null,
    })) as never,
  );
  if (aError) fail(ErrorCode.INTERNAL, aError);

  await db
    .from("survey_invitations")
    .update({ has_responded: true, responded_at: new Date().toISOString() })
    .eq("id", invitation.id);

  return { ok: true };
}

/* -------------------------------- results -------------------------------- */

export async function surveyResults(ctx: Ctx, input: { formId: string; courseId?: string }) {
  const roles = await rolesOf(ctx);
  const isOfficer = roles.some((r) => SURVEY_OFFICER_ROLES.includes(r as never));
  if (!isOfficer) {
    if (!input.courseId) {
      const { denyForbidden } = await import("@/lib/deny");
      denyForbidden(ctx, "course required for teachers");
    }
    const { assertCourseGrader } = await import("@/lib/course-access.server");
    await assertCourseGrader(ctx.userId, input.courseId ?? null);
  }

  const db = await admin();
  const { data: form, error: formError } = await db
    .from("survey_forms")
    .select("*, survey_questions(id, ordinal, kind, prompt_ar, prompt_en, options)")
    .eq("id", input.formId)
    .maybeSingle();
  if (formError) fail(ErrorCode.INTERNAL, formError);
  if (!form) fail(ErrorCode.NOT_FOUND, "unknown_form");

  let responseQuery = db.from("survey_responses").select("id").eq("form_id", input.formId);
  if (input.courseId) responseQuery = responseQuery.eq("course_id", input.courseId);
  const { data: responses, error: rError } = await responseQuery;
  if (rError) fail(ErrorCode.INTERNAL, rError);

  const responseCount = (responses ?? []).length;
  if (!canShowResults(responseCount, form.min_responses)) {
    return {
      form,
      responseCount,
      minResponses: form.min_responses,
      withheld: true as const,
      questions: [],
    };
  }

  const { data: answers, error: aError } = await db
    .from("survey_answers")
    .select("question_id, rating, choices, text_value")
    .in(
      "response_id",
      (responses ?? []).map((r: any) => r.id),
    );
  if (aError) fail(ErrorCode.INTERNAL, aError);

  const questions = [...(form.survey_questions ?? [])]
    .sort((a: any, b: any) => a.ordinal - b.ordinal)
    .map((q: any) => {
      const mine = (answers ?? []).filter((a: any) => a.question_id === q.id);
      return {
        id: q.id,
        ordinal: q.ordinal,
        kind: q.kind,
        prompt_ar: q.prompt_ar,
        prompt_en: q.prompt_en,
        answered: mine.length,
        average:
          q.kind === "rating"
            ? averageRating(mine.map((a: any) => a.rating).filter((r: any) => typeof r === "number"))
            : null,
        counts:
          q.kind === "single_choice" || q.kind === "multi_choice"
            ? tally(mine.flatMap((a: any) => (a.choices ?? []) as string[]))
            : null,
        comments:
          q.kind === "text"
            ? mine
                .map((a: any) => (a.text_value ?? "").trim())
                .filter((v: string) => v.length > 0)
            : null,
      };
    });

  return {
    form,
    responseCount,
    minResponses: form.min_responses,
    withheld: false as const,
    questions,
  };
}

/** Courses a teacher may read feedback for, with response counts. */
export async function myFeedbackCourses(ctx: Ctx, input: { formId: string }) {
  const db = await admin();
  const { data: taught, error } = await db
    .from("course_instructors")
    .select("course_id, courses(code, name_ar:title_ar, name_en:title_en)")
    .eq("teacher_id", ctx.userId);
  if (error) fail(ErrorCode.INTERNAL, error);
  const courseIds = (taught ?? []).map((t: any) => t.course_id);
  if (courseIds.length === 0) return [];

  const { data: responses } = await db
    .from("survey_responses")
    .select("course_id")
    .eq("form_id", input.formId)
    .in("course_id", courseIds);

  const counts = tally((responses ?? []).map((r: any) => r.course_id as string));
  return (taught ?? []).map((t: any) => ({
    course_id: t.course_id,
    courses: t.courses,
    responses: counts[t.course_id] ?? 0,
  }));
}

export async function publishedFeedbackForms(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("survey_forms")
    .select("id, kind, title_ar, title_en, min_responses, term_id, is_published")
    .eq("kind", "course_feedback")
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) fail(ErrorCode.INTERNAL, error);
  return (data ?? []) as any[];
}
