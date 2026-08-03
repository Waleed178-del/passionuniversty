/**
 * Notifications for grade releases.
 *
 * Kept out of the grading server functions so those stay thin wrappers, and
 * best effort by design: a mail or notification problem must never undo a
 * release that already committed.
 */

export async function notifyAssessmentRelease(kind: "exam" | "assignment", id: string) {
  try {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { notifyAndEmail } = await import("@/lib/email.server");

    const table = kind === "exam" ? "exams" : "assignments";
    const { data } = await admin
      .from(table)
      .select("id, title_ar, title_en, course_id, courses(code,title_en)")
      .eq("id", id)
      .maybeSingle();
    const assessment = data as any;
    if (!assessment) return;

    const recipients = await courseStudents(admin, assessment.course_id as string);
    const courseLabel =
      assessment.courses?.code ?? assessment.courses?.title_en ?? "your course";
    const assessmentLabel = assessment.title_en || assessment.title_ar || "an assessment";

    for (const userId of recipients) {
      await notifyAndEmail(admin, {
        userId,
        sourceSystem: "lms",
        title: "Grades released",
        message: `${assessmentLabel} — ${courseLabel}`,
        link: kind === "exam" ? "/exams" : "/assignments",
        template: "grades_released",
        vars: { course: String(courseLabel), assessment: String(assessmentLabel) },
      });
    }
  } catch {
    // intentionally swallowed
  }
}

export async function notifyFinalRelease(courseId: string) {
  try {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { notifyAndEmail } = await import("@/lib/email.server");

    const { data: course } = await admin
      .from("courses")
      .select("code, title_en")
      .eq("id", courseId)
      .maybeSingle();
    const label = course?.code ?? course?.title_en ?? "your course";

    for (const userId of await courseStudents(admin, courseId)) {
      await notifyAndEmail(admin, {
        userId,
        sourceSystem: "lms",
        title: "Final grades released",
        message: `Final grades for ${label} are available.`,
        link: "/gradebook",
        template: "grades_released",
        vars: { course: String(label), assessment: "final grades" },
      });
    }
  } catch {
    // intentionally swallowed
  }
}

/** Auth user ids of students enrolled in a course, bounded for safety. */
async function courseStudents(admin: any, courseId: string): Promise<string[]> {
  const { data } = await admin
    .from("enrollments")
    .select("students(user_id)")
    .eq("course_id", courseId)
    .limit(500);
  const ids = (data ?? [])
    .map((row: any) => row.students?.user_id as string | undefined)
    .filter((v: string | undefined): v is string => !!v);
  return Array.from(new Set(ids));
}
