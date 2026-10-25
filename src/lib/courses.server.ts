import { enrollmentResult } from "@/lib/enrollment-result";
/**
 * Single-course overview assembly.
 *
 * The course page needs content, assignments, exams and grades at once. Doing
 * that from the browser means many round trips and repeated access checks, so
 * it is assembled here behind one role/enrollment check. Every query runs
 * through the caller's own client, so row-level rules still apply.
 */

type Ctx = { supabase: any; userId: string };

export type CourseOverview = {
  course: any;
  term: any;
  instructors: any[];
  enrollmentCount: number;
  viewer: {
    isStaff: boolean;
    isInstructor: boolean;
    isEnrolled: boolean;
    studentId: string | null;
  };
  lessons: any[];
  assignments: any[];
  exams: any[];
  grades: {
    categories: any[];
    enrollment: any | null;
  };
  announcements: any[];
};

export async function resolveCourseAccess(ctx: Ctx, courseId: string) {
  const [{ data: roleRows }, { data: student }] = await Promise.all([
    ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId),
    ctx.supabase.from("students").select("id").eq("user_id", ctx.userId).maybeSingle(),
  ]);
  const roles = (roleRows ?? []).map((r: any) => r.role as string);
  const isStaff = ["staff", "registrar", "super_admin", "dean", "department_head"].some((r) =>
    roles.includes(r),
  );

  const [{ data: instructorRows }, { data: enrolRows }] = await Promise.all([
    ctx.supabase
      .from("course_instructors")
      .select("id")
      .eq("course_id", courseId)
      .eq("teacher_id", ctx.userId),
    student?.id
      ? ctx.supabase
          .from("enrollments")
          .select("id")
          .eq("course_id", courseId)
          .eq("student_id", student.id)
      : Promise.resolve({ data: [] }),
  ]);

  const isInstructor = (instructorRows ?? []).length > 0;
  const isEnrolled = (enrolRows ?? []).length > 0;
  return {
    roles,
    isStaff,
    isInstructor,
    isEnrolled,
    studentId: student?.id ?? null,
    allowed: isStaff || isInstructor || isEnrolled,
  };
}

export async function buildCourseOverview(
  ctx: Ctx,
  courseId: string,
  access: Awaited<ReturnType<typeof resolveCourseAccess>>,
): Promise<CourseOverview | null> {
  const { data: course } = await ctx.supabase
    .from("courses")
    .select(
      "id,code,credits,title_ar,title_en,description_ar,description_en,program_id,programs(id,code,name_ar,name_en)",
    )
    .eq("id", courseId)
    .maybeSingle();
  if (!course) return null;

  const { data: term } = await ctx.supabase
    .from("academic_terms")
    .select("id,name_ar,name_en,start_date,end_date")
    .eq("is_active", true)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  const [instrRes, enrolCountRes, lessonRes, assignRes, examRes, catRes] = await Promise.all([
    ctx.supabase
      .from("course_instructors")
      .select("id,teacher_id,term_id")
      .eq("course_id", courseId),
    ctx.supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId),
    ctx.supabase
      .from("course_content")
      .select("id,unit,type,title_ar,title_en,body,file_url,video_url,order,created_at")
      .eq("course_id", courseId)
      .order("order"),
    ctx.supabase
      .from("assignments")
      .select("id,title_ar,title_en,description,due_date,max_score,grades_released,category_id")
      .eq("course_id", courseId)
      .order("due_date"),
    ctx.supabase
      .from("exams")
      .select(
        "id,title_ar,title_en,starts_at,ends_at,duration_minutes,is_published,grades_released,requires_mfa,term_id",
      )
      .eq("course_id", courseId)
      .order("starts_at", { ascending: true, nullsFirst: false }),
    ctx.supabase
      .from("course_grade_categories")
      .select("id,name_ar,name_en,weight,position")
      .eq("course_id", courseId),
  ]);

  const instructorIds = (instrRes.data ?? []).map((r: any) => r.teacher_id);
  const { data: instructorProfiles } = instructorIds.length
    ? await ctx.supabase
        .from("profiles")
        .select("id,full_name_ar,full_name_en,email,avatar_url")
        .in("id", instructorIds)
    : { data: [] as any[] };

  const assignments = assignRes.data ?? [];
  const assignmentIds = assignments.map((a: any) => a.id);

  let submissions: any[] = [];
  let enrollment: any = null;
  if (access.studentId) {
    const [subRes, enrRes] = await Promise.all([
      assignmentIds.length
        ? ctx.supabase
            .from("assignment_submissions")
            .select("id,assignment_id,submitted_at,score,graded_at,feedback")
            .eq("student_id", access.studentId)
            .in("assignment_id", assignmentIds)
        : Promise.resolve({ data: [] }),
      ctx.supabase
        .from("enrollments")
        .select(
          "id,term_id,grade,grade_letter,grade_code,computed_total,final_released,enrollment_marks(*)",
        )
        .eq("course_id", courseId)
        .eq("student_id", access.studentId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    submissions = subRes.data ?? [];
    enrollment = enrRes.data ? enrollmentResult(enrRes.data) : null;
  }

  const { data: announcements } = await ctx.supabase
    .from("notifications")
    .select("id,title,message,link,created_at,source_system")
    .eq("user_id", ctx.userId)
    .like("link", `%${courseId}%`)
    .order("created_at", { ascending: false })
    .limit(20);

  const subByAssignment = new Map(submissions.map((s: any) => [s.assignment_id, s]));

  return {
    course,
    term: term ?? null,
    instructors: instructorProfiles ?? [],
    enrollmentCount: enrolCountRes.count ?? 0,
    viewer: {
      isStaff: access.isStaff,
      isInstructor: access.isInstructor,
      isEnrolled: access.isEnrolled,
      studentId: access.studentId,
    },
    lessons: lessonRes.data ?? [],
    assignments: assignments.map((a: any) => {
      const sub = subByAssignment.get(a.id);
      const status = !access.studentId
        ? null
        : !sub
          ? "not_submitted"
          : sub.graded_at
            ? "graded"
            : "submitted";
      return {
        ...a,
        submission_status: status,
        score: sub?.graded_at && a.grades_released ? sub.score : null,
        submitted_at: sub?.submitted_at ?? null,
      };
    }),
    exams: (examRes.data ?? []).map((e: any) => {
      const now = Date.now();
      const open =
        e.is_published &&
        (!e.starts_at || new Date(e.starts_at).getTime() <= now) &&
        (!e.ends_at || new Date(e.ends_at).getTime() >= now);
      return { ...e, window_open: open };
    }),
    grades: { categories: catRes.data ?? [], enrollment },
    announcements: announcements ?? [],
  };
}
