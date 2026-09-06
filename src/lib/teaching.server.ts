/**
 * Teacher self-service (read-only load + record-only leave).
 *
 * Teaching load is derived, never stored: `course_instructors` says who teaches
 * what in which term, `course_offerings` carries the section and the enrolled
 * count the enrolment trigger maintains, and `room_schedules` carries the weekly
 * timetable rows from which contact hours are computed. Nothing here writes
 * academic state.
 *
 * Leave is filed through the existing `requests` workflow (type `leave`, head
 * review then registry recording). It is NOT record-only any more: on approval
 * the workflow opens one mandatory timetable task per affected class
 * (`src/lib/leave-schedule.server.ts`), and the leave counts as fully processed
 * only once each of those classes has a substitute or is cancelled.
 */
import { ErrorCode, fail } from "@/lib/server-errors";

type Ctx = { supabase: any; userId: string; correlationId?: string | null };

const TEACHING_ROLES = ["teacher", "trainer"];

export type LoadRow = {
  offeringId: string | null;
  courseId: string;
  code: string | null;
  titleAr: string | null;
  titleEn: string | null;
  credits: number | null;
  sectionNumber: string | null;
  termId: string;
  termNameAr: string | null;
  termNameEn: string | null;
  enrolledCount: number;
  capacity: number | null;
  /** Scheduled minutes per week, summed from the timetable rows. */
  weeklyMinutes: number;
  sessionsPerWeek: number;
};

function minutesBetween(start: string, end: string): number {
  const toMin = (t: string) => {
    const [h, m] = t.split(":");
    return Number(h) * 60 + Number(m ?? 0);
  };
  return Math.max(0, toMin(end) - toMin(start));
}

/** Roles of the caller, used only to decide what the page may show. */
export async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

/**
 * The caller's teaching load, newest term first. Reads go through the caller's
 * own client, so RLS is the authorisation: a teacher only ever sees their rows.
 */
export async function teachingLoad(ctx: Ctx) {
  const roles = await rolesOf(ctx);

  const { data: assignments, error } = await ctx.supabase
    .from("course_instructors")
    .select(
      "id, course_id, term_id, courses(code,title_ar,title_en,credits), academic_terms:term_id(name_ar,name_en,start_date)",
    )
    .eq("teacher_id", ctx.userId)
    .limit(200);
  if (error) fail(ErrorCode.INTERNAL, error);

  const rows = assignments ?? [];
  const courseIds = [...new Set(rows.map((r: any) => r.course_id))];
  const termIds = [...new Set(rows.map((r: any) => r.term_id))];

  const offerings = new Map<string, any>();
  if (courseIds.length > 0 && termIds.length > 0) {
    const { data: offeringRows } = await ctx.supabase
      .from("course_offerings")
      .select("id, course_id, term_id, section_number, capacity, enrolled_count")
      .in("course_id", courseIds)
      .in("term_id", termIds);
    for (const o of offeringRows ?? []) offerings.set(`${o.course_id}:${o.term_id}`, o);
  }

  const schedule = new Map<string, { minutes: number; sessions: number }>();
  const offeringIds = [...offerings.values()].map((o) => o.id);
  if (offeringIds.length > 0) {
    const { data: slots } = await ctx.supabase
      .from("room_schedules")
      .select("offering_id, start_time, end_time")
      .in("offering_id", offeringIds);
    for (const s of slots ?? []) {
      const entry = schedule.get(s.offering_id) ?? { minutes: 0, sessions: 0 };
      entry.minutes += minutesBetween(s.start_time, s.end_time);
      entry.sessions += 1;
      schedule.set(s.offering_id, entry);
    }
  }

  const load: LoadRow[] = rows.map((r: any) => {
    const offering = offerings.get(`${r.course_id}:${r.term_id}`) ?? null;
    const sched = offering ? schedule.get(offering.id) : undefined;
    return {
      offeringId: offering?.id ?? null,
      courseId: r.course_id,
      code: r.courses?.code ?? null,
      titleAr: r.courses?.title_ar ?? null,
      titleEn: r.courses?.title_en ?? null,
      credits: r.courses?.credits ?? null,
      sectionNumber: offering?.section_number ?? null,
      termId: r.term_id,
      termNameAr: r.academic_terms?.name_ar ?? null,
      termNameEn: r.academic_terms?.name_en ?? null,
      enrolledCount: offering?.enrolled_count ?? 0,
      capacity: offering?.capacity ?? null,
      weeklyMinutes: sched?.minutes ?? 0,
      sessionsPerWeek: sched?.sessions ?? 0,
    };
  });

  load.sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""));

  return {
    isTeacher: TEACHING_ROLES.some((r) => roles.includes(r)),
    roles,
    totals: {
      courses: new Set(load.map((r) => r.courseId)).size,
      students: load.reduce((sum, r) => sum + r.enrolledCount, 0),
      credits: load.reduce((sum, r) => sum + (r.credits ?? 0), 0),
      weeklyMinutes: load.reduce((sum, r) => sum + r.weeklyMinutes, 0),
    },
    rows: load,
  };
}

/** The caller's own leave requests, read through the `requests` workflow. */
export async function myLeaveRequests(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("requests")
    .select("id, title, description, status, current_stage, metadata, created_at, due_at")
    .eq("requester_id", ctx.userId)
    .eq("type", "leave")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) fail(ErrorCode.INTERNAL, error);
  return data ?? [];
}

/**
 * Files a leave request. The workflow module owns the stage chain, assignment,
 * notification and audit row — this only enforces that the requester teaches.
 */
export async function submitLeaveRequest(
  ctx: Ctx,
  input: { startDate: string; endDate: string; reason: string; kind: string },
) {
  const roles = await rolesOf(ctx);
  const privileged = ["super_admin", "department_head", "dean", "staff"];
  if (
    !TEACHING_ROLES.some((r) => roles.includes(r)) &&
    !privileged.some((r) => roles.includes(r))
  ) {
    fail(ErrorCode.FORBIDDEN, "not teaching staff");
  }
  if (input.endDate < input.startDate) fail(ErrorCode.INVALID_INPUT, "invalid_range");

  const { createRequest } = await import("@/lib/requests-workflow.server");
  return createRequest(ctx, {
    type: "leave",
    title: `${input.kind}: ${input.startDate} → ${input.endDate}`,
    description: input.reason,
    metadata: {
      leave_kind: input.kind,
      start_date: input.startDate,
      end_date: input.endDate,
      // Set to "pending" on approval, then "resolved" once every affected class
      // has a substitute or is cancelled.
      schedule_impact: "not_approved",
    },
  });
}
