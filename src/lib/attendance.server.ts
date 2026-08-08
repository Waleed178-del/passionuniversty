/**
 * Attendance server logic.
 *
 * Roll call is a bulk upsert: the sheet the teacher sees is the roster of the
 * offering (enrollments matching the offering's course and term), and saving it
 * replaces the marks for that session in one statement. Access is checked once
 * here — staff, or the instructor of the session's course — because RLS alone
 * would let an instructor write a row while telling us nothing useful for the UI.
 */
import { computeAttendanceStats, type AttendanceStats } from "@/lib/attendance-calc";
import type { CreateSessionInputValue, SaveRollCallInputValue } from "@/lib/attendance.schemas";

type Ctx = { supabase: any; userId: string };

const STAFF_ROLES = ["staff", "registrar", "super_admin", "dean", "department_head"];

export async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

export async function isStaff(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return STAFF_ROLES.some((r) => roles.includes(r));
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

/** Can the caller mark attendance for this course? */
export async function canMarkCourse(ctx: Ctx, courseId: string): Promise<boolean> {
  if (await isStaff(ctx)) return true;
  const { data } = await ctx.supabase
    .from("course_instructors")
    .select("id")
    .eq("course_id", courseId)
    .eq("teacher_id", ctx.userId)
    .limit(1);
  return (data ?? []).length > 0;
}

async function offeringOrThrow(ctx: Ctx, offeringId: string) {
  const { data, error } = await ctx.supabase
    .from("course_offerings")
    .select(
      "id, course_id, term_id, section_number, capacity, courses(code,title_ar,title_en,credits), academic_terms:term_id(name_ar,name_en)",
    )
    .eq("id", offeringId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

/** Offerings the caller may take attendance for, newest term first. */
export async function markableOfferings(ctx: Ctx) {
  const staff = await isStaff(ctx);
  let query = ctx.supabase
    .from("course_offerings")
    .select(
      "id, section_number, course_id, term_id, courses(code,title_ar,title_en), academic_terms:term_id(name_ar,name_en,start_date)",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (!staff) {
    const { data: mine } = await ctx.supabase
      .from("course_instructors")
      .select("course_id")
      .eq("teacher_id", ctx.userId);
    const courseIds = (mine ?? []).map((r: { course_id: string }) => r.course_id);
    if (courseIds.length === 0) return [];
    query = query.in("course_id", courseIds);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** Paginated session list for one offering, with how many marks each already has. */
export async function offeringSessions(ctx: Ctx, offeringId: string, page: number, limit: number) {
  const offering = await offeringOrThrow(ctx, offeringId);
  const from = (page - 1) * limit;

  const { data, error, count } = await ctx.supabase
    .from("class_sessions")
    .select(
      "id, scheduled_date, start_time, end_time, session_type, is_cancelled, notes, room_id, rooms(code,name_ar,name_en)",
      {
        count: "exact",
      },
    )
    .eq("offering_id", offeringId)
    .order("scheduled_date", { ascending: false })
    .order("start_time", { ascending: false })
    .range(from, from + limit - 1);
  if (error) throw error;

  const sessions = data ?? [];
  const ids = sessions.map((s: { id: string }) => s.id);
  const marked = new Map<string, number>();
  if (ids.length > 0) {
    const { data: rows } = await ctx.supabase
      .from("attendance_records")
      .select("session_id")
      .in("session_id", ids);
    for (const r of rows ?? []) {
      marked.set(r.session_id, (marked.get(r.session_id) ?? 0) + 1);
    }
  }

  return {
    offering,
    canMark: await canMarkCourse(ctx, offering.course_id),
    total: count ?? 0,
    sessions: sessions.map((s: any) => ({ ...s, markedCount: marked.get(s.id) ?? 0 })),
  };
}

export async function createSession(ctx: Ctx, input: CreateSessionInputValue) {
  const offering = await offeringOrThrow(ctx, input.offeringId);
  if (!(await canMarkCourse(ctx, offering.course_id))) throw new Error("forbidden");

  const { data, error } = await ctx.supabase
    .from("class_sessions")
    .insert({
      offering_id: offering.id,
      course_id: offering.course_id,
      room_id: input.roomId ?? null,
      instructor_id: ctx.userId,
      scheduled_date: input.scheduledDate,
      start_time: input.startTime,
      end_time: input.endTime,
      session_type: input.sessionType,
      notes: input.notes ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;

  await writeAudit(ctx, "class_sessions.create", "class_sessions", data.id, {
    offering_id: offering.id,
    date: input.scheduledDate,
  });
  return { id: data.id as string };
}

export async function cancelSession(ctx: Ctx, sessionId: string) {
  const { data: session, error: readError } = await ctx.supabase
    .from("class_sessions")
    .select("id, course_id, is_cancelled")
    .eq("id", sessionId)
    .maybeSingle();
  if (readError) throw readError;
  if (!session) throw new Error("not_found");
  if (!(await canMarkCourse(ctx, session.course_id))) throw new Error("forbidden");

  const { error } = await ctx.supabase
    .from("class_sessions")
    .update({ is_cancelled: !session.is_cancelled })
    .eq("id", sessionId);
  if (error) throw error;
  await writeAudit(ctx, "class_sessions.update", "class_sessions", sessionId, {
    is_cancelled: !session.is_cancelled,
  });
  return { ok: true, isCancelled: !session.is_cancelled };
}

/** The roll-call sheet: every enrolled student plus their existing mark. */
export async function rollCallSheet(ctx: Ctx, sessionId: string) {
  const { data: session, error } = await ctx.supabase
    .from("class_sessions")
    .select(
      "id, offering_id, course_id, scheduled_date, start_time, end_time, session_type, is_cancelled, courses(code,title_ar,title_en)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!session) throw new Error("not_found");

  const canMark = await canMarkCourse(ctx, session.course_id);
  const offering = await offeringOrThrow(ctx, session.offering_id);

  const { data: enrollments } = await ctx.supabase
    .from("enrollments")
    .select("student_id, students(id,student_number,user_id)")
    .eq("course_id", offering.course_id)
    .eq("term_id", offering.term_id)
    .limit(500);

  const students = (enrollments ?? []).map((e: any) => e.students).filter(Boolean) as {
    id: string;
    student_number: string;
    user_id: string;
  }[];

  const namesById = new Map<string, any>();
  const userIds = students.map((s) => s.user_id).filter(Boolean);
  if (userIds.length > 0) {
    const { data: profiles } = await ctx.supabase
      .from("profiles")
      .select("id, full_name_ar, full_name_en")
      .in("id", userIds);
    for (const p of profiles ?? []) namesById.set(p.id, p);
  }

  const { data: existing } = await ctx.supabase
    .from("attendance_records")
    .select("student_id, status, notes")
    .eq("session_id", sessionId);
  const marks = new Map<string, { status: string; notes: string | null }>();
  for (const r of existing ?? []) marks.set(r.student_id, { status: r.status, notes: r.notes });

  return {
    session,
    offering,
    canMark,
    alreadyMarked: (existing ?? []).length > 0,
    rows: students
      .map((s) => ({
        studentId: s.id,
        studentNumber: s.student_number,
        profile: namesById.get(s.user_id) ?? null,
        status: marks.get(s.id)?.status ?? "present",
        notes: marks.get(s.id)?.notes ?? null,
      }))
      .sort((a, b) => a.studentNumber.localeCompare(b.studentNumber)),
  };
}

export async function saveRollCall(ctx: Ctx, input: SaveRollCallInputValue) {
  const { data: session, error: readError } = await ctx.supabase
    .from("class_sessions")
    .select("id, course_id, offering_id")
    .eq("id", input.sessionId)
    .maybeSingle();
  if (readError) throw readError;
  if (!session) throw new Error("not_found");
  if (!(await canMarkCourse(ctx, session.course_id))) throw new Error("forbidden");

  const { error: deleteError } = await ctx.supabase
    .from("attendance_records")
    .delete()
    .eq("session_id", input.sessionId);
  if (deleteError) throw deleteError;

  const { error } = await ctx.supabase.from("attendance_records").insert(
    input.entries.map((e) => ({
      session_id: input.sessionId,
      student_id: e.studentId,
      status: e.status,
      notes: e.notes ?? null,
      marked_by: ctx.userId,
      marked_at: new Date().toISOString(),
    })),
  );
  if (error) throw error;

  await writeAudit(ctx, "attendance_records.update", "class_sessions", input.sessionId, {
    marked: input.entries.length,
  });
  return { ok: true, marked: input.entries.length };
}

export type AttendanceReportRow = {
  studentId: string;
  studentNumber: string;
  profile: any;
  stats: AttendanceStats;
};

/** Per-offering report: one row per enrolled student, sorted worst-first. */
export async function offeringReport(ctx: Ctx, offeringId: string) {
  const offering = await offeringOrThrow(ctx, offeringId);
  if (!(await canMarkCourse(ctx, offering.course_id))) throw new Error("forbidden");

  const { data: sessions } = await ctx.supabase
    .from("class_sessions")
    .select("id")
    .eq("offering_id", offeringId)
    .eq("is_cancelled", false)
    .limit(500);
  const sessionIds = (sessions ?? []).map((s: { id: string }) => s.id);

  const { data: enrollments } = await ctx.supabase
    .from("enrollments")
    .select("students(id,student_number,user_id)")
    .eq("course_id", offering.course_id)
    .eq("term_id", offering.term_id)
    .limit(500);
  const students = (enrollments ?? []).map((e: any) => e.students).filter(Boolean) as {
    id: string;
    student_number: string;
    user_id: string;
  }[];

  const byStudent = new Map<string, string[]>();
  if (sessionIds.length > 0) {
    const { data: records } = await ctx.supabase
      .from("attendance_records")
      .select("student_id, status")
      .in("session_id", sessionIds);
    for (const r of records ?? []) {
      const list = byStudent.get(r.student_id) ?? [];
      list.push(r.status);
      byStudent.set(r.student_id, list);
    }
  }

  const namesById = new Map<string, any>();
  const userIds = students.map((s) => s.user_id).filter(Boolean);
  if (userIds.length > 0) {
    const { data: profiles } = await ctx.supabase
      .from("profiles")
      .select("id, full_name_ar, full_name_en")
      .in("id", userIds);
    for (const p of profiles ?? []) namesById.set(p.id, p);
  }

  const rows: AttendanceReportRow[] = students.map((s) => ({
    studentId: s.id,
    studentNumber: s.student_number,
    profile: namesById.get(s.user_id) ?? null,
    stats: computeAttendanceStats(byStudent.get(s.id) ?? []),
  }));
  rows.sort((a, b) => a.stats.attendanceRate - b.stats.attendanceRate);

  return {
    offering,
    sessionCount: sessionIds.length,
    atRisk: rows.filter((r) => r.stats.atRisk).length,
    rows,
  };
}

/** A student's own attendance, grouped per course. */
export async function studentAttendance(ctx: Ctx, studentId: string) {
  const { data: records } = await ctx.supabase
    .from("attendance_records")
    .select(
      "id, status, class_sessions!inner(id, course_id, scheduled_date, courses(code,title_ar,title_en))",
    )
    .eq("student_id", studentId)
    .limit(1000);

  const byCourse = new Map<string, { course: any; statuses: string[] }>();
  for (const r of (records ?? []) as any[]) {
    const session = r.class_sessions;
    if (!session) continue;
    const key = session.course_id as string;
    const entry = byCourse.get(key) ?? { course: session.courses ?? null, statuses: [] };
    entry.statuses.push(r.status);
    byCourse.set(key, entry);
  }

  const courses = [...byCourse.entries()].map(([courseId, entry]) => ({
    courseId,
    course: entry.course,
    stats: computeAttendanceStats(entry.statuses),
  }));
  courses.sort((a, b) => a.stats.attendanceRate - b.stats.attendanceRate);

  const overall = computeAttendanceStats([...byCourse.values()].flatMap((e) => e.statuses));
  return { overall, courses };
}
