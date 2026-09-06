/**
 * Approved staff leave and the timetable (approved decision, September 2026).
 *
 * Leave is no longer "recorded only". Every class that falls inside an approved
 * leave must end in one of two states — a substitute takes it, or it is
 * cancelled and the enrolled students are told. If no qualified substitute can
 * be found, cancellation is the default.
 *
 * PHASE 1 (this module): the decision is made by a human. Approving leave opens
 * one mandatory `leave_schedule_tasks` row per affected session; the leave is
 * only "fully processed" once no task is pending, so classes cannot hang.
 *
 * PHASE 2 (implemented): a substitute-eligibility model backs the choice —
 * `course_competencies` × `instructor_competencies`, minus anyone on leave or
 * already teaching at that hour (`src/lib/competencies.server.ts`). A reassign
 * to someone the model does not endorse is refused unless the scheduler records
 * a written override reason, which is audited.
 *
 * Cancellation ALWAYS notifies the enrolled students. That wiring lives in
 * `cancelSession` below and must not be dropped.
 */
import { ErrorCode, fail } from "@/lib/server-errors";
import type { ResolveLeaveTaskValue } from "@/lib/leave-schedule.schemas";

type Ctx = { supabase: any; userId: string; correlationId?: string | null };

/** Who may resolve a task (mirrors `private.is_schedule_officer`). */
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

async function audit(
  admin: any,
  actorId: string,
  action: string,
  entityId: string,
  metadata: Record<string, unknown>,
  correlationId?: string | null,
) {
  await admin.from("audit_log").insert({
    actor_id: actorId,
    action,
    entity: "leave_schedule_tasks",
    entity_id: entityId,
    metadata: { ...metadata, ...(correlationId ? { correlation_id: correlationId } : {}) } as never,
  });
}

/**
 * Opens one resolution task per class session the person on leave is scheduled
 * to teach between the leave dates. Idempotent: re-running an approval does not
 * duplicate tasks, and already-resolved tasks are left alone.
 */
export async function openLeaveScheduleTasks(
  admin: any,
  input: { requestId: string; instructorId: string; startDate: string; endDate: string },
): Promise<{ opened: number; affected: number }> {
  const { data: sessions, error } = await admin
    .from("class_sessions")
    .select("id,course_id,offering_id,scheduled_date,is_cancelled")
    .eq("instructor_id", input.instructorId)
    .gte("scheduled_date", input.startDate)
    .lte("scheduled_date", input.endDate)
    .eq("is_cancelled", false)
    .limit(500);
  if (error) fail(ErrorCode.INTERNAL, error);

  const rows = (sessions ?? []).map((s: any) => ({
    request_id: input.requestId,
    session_id: s.id,
    offering_id: s.offering_id,
    course_id: s.course_id,
    instructor_id: input.instructorId,
    status: "pending",
  }));
  if (rows.length === 0) return { opened: 0, affected: 0 };

  const { error: insertError } = await admin
    .from("leave_schedule_tasks")
    .upsert(rows as never, { onConflict: "request_id,session_id", ignoreDuplicates: true });
  if (insertError) fail(ErrorCode.INTERNAL, insertError);

  // A scheduler has to act, so tell them it is waiting.
  const { data: officers } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["registrar", "department_head"]);
  const notifications = (officers ?? []).slice(0, 50).map((o: any) => ({
    user_id: o.user_id,
    source_system: "sis" as const,
    title: "Approved leave needs timetable decisions",
    message: `${rows.length} class(es) between ${input.startDate} and ${input.endDate} need a substitute or cancellation.`,
    link: `/requests?request=${input.requestId}`,
  }));
  if (notifications.length > 0) await admin.from("notifications").insert(notifications);

  return { opened: rows.length, affected: rows.length };
}

/** Pending / resolved counts for a leave request. */
export async function leaveResolutionState(
  db: any,
  requestId: string,
): Promise<{ pending: number; resolved: number; fullyProcessed: boolean }> {
  const { data } = await db
    .from("leave_schedule_tasks")
    .select("status")
    .eq("request_id", requestId);
  const rows = (data ?? []) as { status: string }[];
  const pending = rows.filter((r) => r.status === "pending").length;
  return { pending, resolved: rows.length - pending, fullyProcessed: pending === 0 };
}

/** Tasks visible to the caller: a scheduler sees all, an instructor sees theirs. */
export async function listLeaveScheduleTasks(
  ctx: Ctx,
  input: { requestId?: string; pendingOnly?: boolean },
) {
  let query = ctx.supabase
    .from("leave_schedule_tasks")
    .select(
      "id,request_id,session_id,course_id,offering_id,instructor_id,status,substitute_instructor_id,note,resolved_at,created_at," +
        "class_sessions:session_id(scheduled_date,start_time,end_time,session_type,is_cancelled)," +
        "courses:course_id(code,title_ar,title_en)",
    )
    .order("created_at", { ascending: true })
    .limit(300);
  if (input.requestId) query = query.eq("request_id", input.requestId);
  if (input.pendingOnly) query = query.eq("status", "pending");
  const { data, error } = await query;
  if (error) fail(ErrorCode.INTERNAL, error);
  return data ?? [];
}

/** Cancels the session and notifies every enrolled student. Never silent. */
async function cancelSession(
  admin: any,
  session: { id: string; course_id: string; offering_id: string | null; scheduled_date: string },
  note: string | undefined,
) {
  const { error } = await admin
    .from("class_sessions")
    .update({
      is_cancelled: true,
      notes: note ? `Cancelled (staff leave): ${note}` : "Cancelled (approved staff leave)",
    })
    .eq("id", session.id);
  if (error) fail(ErrorCode.INTERNAL, error);

  const { data: course } = await admin
    .from("courses")
    .select("code,title_en")
    .eq("id", session.course_id)
    .maybeSingle();
  const label = course?.code ? `${course.code} — ${course.title_en ?? ""}`.trim() : "your class";

  const { data: enrolled } = await admin
    .from("enrollments")
    .select("students:student_id(user_id)")
    .eq("course_id", session.course_id)
    .limit(1_000);
  const userIds = [
    ...new Set(
      (enrolled ?? [])
        .map((e: any) => e.students?.user_id)
        .filter((id: string | undefined): id is string => !!id),
    ),
  ];
  if (userIds.length > 0) {
    await admin.from("notifications").insert(
      userIds.map((uid) => ({
        user_id: uid,
        source_system: "sis" as const,
        title: "Class cancelled",
        message: `${label} on ${session.scheduled_date} is cancelled.`,
        link: "/timetable",
      })),
    );
  }
  return userIds.length;
}

/**
 * Resolves one task: assign a substitute, or cancel and notify. A `reassign`
 * without a substitute is refused — the default when nobody can be found is an
 * explicit cancellation, not a silently reassigned class.
 */
export async function resolveLeaveScheduleTask(ctx: Ctx, input: ResolveLeaveTaskValue) {
  const roles = await rolesOf(ctx);
  if (!roles.some((r) => (SCHEDULE_OFFICER_ROLES as readonly string[]).includes(r))) {
    const { denyForbidden } = await import("@/lib/deny");
    denyForbidden(ctx, "not a schedule officer");
  }

  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: task } = await admin
    .from("leave_schedule_tasks")
    .select(
      "id,request_id,session_id,course_id,offering_id,status,class_sessions:session_id(id,course_id,offering_id,scheduled_date)",
    )
    .eq("id", input.taskId)
    .maybeSingle();
  if (!task) fail(ErrorCode.NOT_FOUND, "task missing");
  if (task!.status !== "pending") fail(ErrorCode.INVALID_INPUT, "already_resolved");

  const session = (task as any).class_sessions;
  let notified = 0;

  if (input.action === "reassign") {
    // PHASE 2: the substitute must be endorsed by the eligibility model, or the
    // scheduler must record why they are overriding it.
    const { candidatesForSession } = await import("@/lib/competencies.server");
    const eligible = await candidatesForSession(admin, task!.session_id);
    const match = eligible.find((c) => c.userId === input.substituteInstructorId);
    if (!match && !input.overrideReason) {
      fail(ErrorCode.INVALID_INPUT, "substitute_not_eligible");
    }
    const { error } = await admin
      .from("class_sessions")
      .update({ instructor_id: input.substituteInstructorId! })
      .eq("id", task!.session_id);
    if (error) fail(ErrorCode.INTERNAL, error);
    if (input.substituteInstructorId) {
      await admin.from("notifications").insert({
        user_id: input.substituteInstructorId,
        source_system: "sis",
        title: "You were assigned a substitute class",
        message: `Session on ${session?.scheduled_date ?? ""} was reassigned to you.`,
        link: "/timetable",
      });
    }
  } else {
    notified = await cancelSession(
      admin,
      {
        id: task!.session_id,
        course_id: task!.course_id ?? session?.course_id,
        offering_id: task!.offering_id ?? null,
        scheduled_date: session?.scheduled_date ?? "",
      },
      input.note,
    );
  }

  const { error: updateError } = await admin
    .from("leave_schedule_tasks")
    .update({
      status: input.action === "reassign" ? "reassigned" : "cancelled",
      substitute_instructor_id: input.action === "reassign" ? input.substituteInstructorId! : null,
      note:
        input.action === "reassign" && input.overrideReason
          ? [input.note, `Eligibility override: ${input.overrideReason}`]
              .filter(Boolean)
              .join(" — ")
          : (input.note ?? null),
      resolved_by: ctx.userId,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", input.taskId);
  if (updateError) fail(ErrorCode.INTERNAL, updateError);

  const state = await leaveResolutionState(admin, task!.request_id);

  // The leave itself is only "fully processed" when no class is left hanging.
  const { data: request } = await admin
    .from("requests")
    .select("id,metadata,requester_id,title")
    .eq("id", task!.request_id)
    .maybeSingle();
  await admin
    .from("requests")
    .update({
      metadata: {
        ...((request?.metadata ?? {}) as Record<string, unknown>),
        schedule_impact: state.fullyProcessed ? "resolved" : "pending",
        schedule_pending: state.pending,
      } as never,
    })
    .eq("id", task!.request_id);

  if (state.fullyProcessed && request?.requester_id) {
    await admin.from("notifications").insert({
      user_id: request.requester_id,
      source_system: "sis",
      title: "Leave fully processed",
      message: `All classes affected by "${request.title}" have a substitute or are cancelled.`,
      link: `/requests?request=${task!.request_id}`,
    });
  }

  await audit(
    admin,
    ctx.userId,
    `leave.session_${input.action}`,
    input.taskId,
    {
      requestId: task!.request_id,
      sessionId: task!.session_id,
      studentsNotified: notified,
      ...(input.action === "reassign"
        ? {
            eligibility: input.overrideReason ? "override" : "endorsed",
            ...(input.overrideReason ? { override_reason: input.overrideReason } : {}),
          }
        : {}),
    },
    ctx.correlationId,
  );

  return { ok: true, action: input.action, studentsNotified: notified, ...state };
}
