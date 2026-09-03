import { isTeachingRole } from "@/lib/roles";
/**
 * Unified calendar event aggregation.
 *
 * One range query returns every event the signed-in user should see, already
 * normalised to a single shape so the calendar grid never has to know which
 * domain a row came from. Role decides which sources are queried; row-level
 * rules still apply underneath because the caller's own client is used.
 */

type Ctx = { supabase: any; userId: string };

export type CalendarEventType = "session" | "deadline" | "exam" | "milestone";

export type CalendarEvent = {
  id: string;
  type: CalendarEventType;
  title: string;
  titleAr?: string | null;
  start: string;
  end?: string | null;
  allDay: boolean;
  link?: string | null;
  description?: string | null;
};

function iso(date: string, time?: string | null) {
  return time ? `${date}T${time.slice(0, 8)}` : `${date}T00:00:00`;
}

export async function buildCalendar(
  ctx: Ctx,
  start: string,
  end: string,
): Promise<{ events: CalendarEvent[]; scope: string[] }> {
  const [{ data: roleRows }, { data: student }] = await Promise.all([
    ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId),
    ctx.supabase.from("students").select("id").eq("user_id", ctx.userId).maybeSingle(),
  ]);
  const roles = (roleRows ?? []).map((r: any) => r.role as string);
  const isStaff = ["staff", "registrar", "super_admin", "dean", "department_head"].some((r) =>
    roles.includes(r),
  );
  const isTeacher = isTeachingRole(roles);

  // Which courses matter for this user: enrolled (student) or taught (teacher).
  let courseIds: string[] = [];
  if (student?.id) {
    const { data } = await ctx.supabase
      .from("enrollments")
      .select("course_id")
      .eq("student_id", student.id);
    courseIds = (data ?? []).map((r: any) => r.course_id);
  }
  if (isTeacher) {
    const { data } = await ctx.supabase
      .from("course_instructors")
      .select("course_id")
      .eq("teacher_id", ctx.userId);
    courseIds = [...courseIds, ...(data ?? []).map((r: any) => r.course_id)];
  }
  courseIds = [...new Set(courseIds)];

  const events: CalendarEvent[] = [];
  const scope: string[] = [];

  const courseFilter = <T>(q: any, fn: (q: any) => T) =>
    isStaff ? fn(q) : fn(q.in("course_id", courseIds));

  if (isStaff || courseIds.length > 0) {
    scope.push("courses");
    const [sessionRes, assignRes, examRes] = await Promise.all([
      courseFilter(
        ctx.supabase
          .from("class_sessions")
          .select(
            "id,course_id,scheduled_date,start_time,end_time,session_type,is_cancelled,notes,rooms(room_number,name_ar),courses(code,title_ar,title_en)",
          )
          .gte("scheduled_date", start)
          .lte("scheduled_date", end),
        (q: any) => q,
      ),
      courseFilter(
        ctx.supabase
          .from("assignments")
          .select("id,course_id,title_ar,title_en,due_date,max_score,courses(code)")
          .gte("due_date", start)
          .lte("due_date", `${end}T23:59:59`),
        (q: any) => q,
      ),
      courseFilter(
        ctx.supabase
          .from("exams")
          .select("id,course_id,title_ar,title_en,starts_at,ends_at,is_published,courses(code)")
          .gte("starts_at", start)
          .lte("starts_at", `${end}T23:59:59`),
        (q: any) => q,
      ),
    ]);

    for (const s of sessionRes.data ?? []) {
      if (s.is_cancelled) continue;
      const code = s.courses?.code ? `${s.courses.code} — ` : "";
      events.push({
        id: `session-${s.id}`,
        type: "session",
        title: `${code}${s.courses?.title_en ?? s.session_type}`,
        titleAr: `${code}${s.courses?.title_ar ?? s.session_type}`,
        start: iso(s.scheduled_date, s.start_time),
        end: iso(s.scheduled_date, s.end_time),
        allDay: false,
        link: `/courses/${s.course_id}`,
        description: s.rooms?.room_number ?? s.notes ?? null,
      });
    }

    for (const a of assignRes.data ?? []) {
      const code = a.courses?.code ? `${a.courses.code} — ` : "";
      events.push({
        id: `deadline-${a.id}`,
        type: "deadline",
        title: `${code}${a.title_en ?? a.title_ar}`,
        titleAr: `${code}${a.title_ar}`,
        start: a.due_date,
        allDay: false,
        link: `/courses/${a.course_id}`,
        description: `${a.max_score}`,
      });
    }

    for (const e of examRes.data ?? []) {
      if (!e.starts_at) continue;
      const code = e.courses?.code ? `${e.courses.code} — ` : "";
      events.push({
        id: `exam-${e.id}`,
        type: "exam",
        title: `${code}${e.title_en ?? e.title_ar}`,
        titleAr: `${code}${e.title_ar}`,
        start: e.starts_at,
        end: e.ends_at,
        allDay: false,
        link: `/exams`,
      });
    }
  }

  if (isStaff) {
    scope.push("milestones");
    const { data: terms } = await ctx.supabase
      .from("academic_terms")
      .select("id,name_ar,name_en,start_date,end_date")
      .or(`and(start_date.lte.${end},end_date.gte.${start})`);
    for (const t of terms ?? []) {
      if (t.start_date >= start && t.start_date <= end)
        events.push({
          id: `term-start-${t.id}`,
          type: "milestone",
          title: `${t.name_en} — start`,
          titleAr: `${t.name_ar}`,
          start: iso(t.start_date),
          allDay: true,
          link: "/administration",
        });
      if (t.end_date >= start && t.end_date <= end)
        events.push({
          id: `term-end-${t.id}`,
          type: "milestone",
          title: `${t.name_en} — end`,
          titleAr: `${t.name_ar}`,
          start: iso(t.end_date),
          allDay: true,
          link: "/administration",
        });
    }
  }

  events.sort((a, b) => a.start.localeCompare(b.start));
  return { events, scope };
}
