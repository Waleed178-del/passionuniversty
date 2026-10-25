import { enrollmentResult, enrollmentGpaCode } from "@/lib/enrollment-result";
/**
 * Reads for the student mobile surface.
 *
 * Every read goes through the browser Supabase client, so row level security
 * decides what is visible: a student only ever sees their own record, their own
 * enrolments, their own grades, their own notifications. No privileged client,
 * no service key, no business logic duplicated here.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type MobileProfile = {
  studentId: string | null;
  studentNumber: string | null;
  fullName: string;
  email: string;
  programName: string | null;
  facultyName: string | null;
  academicStage: string | null;
  admissionStatus: string | null;
  enrolledAt: string | null;
  termName: string | null;
  termId: string | null;
};

function useIsAr() {
  const { i18n } = useTranslation();
  return i18n.language.startsWith("ar");
}

/** Student identity + academic profile (م11 ب5, معلومات الطالب). */
export function useMobileProfile() {
  const { user } = useAuth();
  const isAr = useIsAr();

  return useQuery({
    queryKey: ["m", "profile", user?.id, isAr],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<MobileProfile> => {
      const [{ data: profile }, { data: student }, { data: term }] = await Promise.all([
        supabase
          .from("profiles")
          .select("email,full_name_ar,full_name_en")
          .eq("id", user!.id)
          .maybeSingle(),
        supabase
          .from("students")
          .select("id,student_number,program_id,academic_stage,admission_status,enrolled_at")
          .eq("user_id", user!.id)
          .maybeSingle(),
        supabase
          .from("academic_terms")
          .select("id,name_ar,name_en")
          .eq("is_active", true)
          .maybeSingle(),
      ]);

      let programName: string | null = null;
      let facultyName: string | null = null;
      if (student?.program_id) {
        const { data: program } = await supabase
          .from("programs")
          .select("name_ar,name_en,faculty_id")
          .eq("id", student.program_id)
          .maybeSingle();
        programName = (isAr ? program?.name_ar : program?.name_en) ?? null;
        if (program?.faculty_id) {
          const { data: faculty } = await supabase
            .from("faculties")
            .select("name_ar,name_en")
            .eq("id", program.faculty_id)
            .maybeSingle();
          facultyName = (isAr ? faculty?.name_ar : faculty?.name_en) ?? null;
        }
      }

      return {
        studentId: student?.id ?? null,
        studentNumber: student?.student_number ?? null,
        fullName:
          (isAr ? profile?.full_name_ar : profile?.full_name_en) ||
          profile?.full_name_en ||
          profile?.full_name_ar ||
          "",
        email: profile?.email ?? user!.email ?? "",
        programName,
        facultyName,
        academicStage: student?.academic_stage ?? null,
        admissionStatus: student?.admission_status ?? null,
        enrolledAt: student?.enrolled_at ?? null,
        termName: (isAr ? term?.name_ar : term?.name_en) ?? null,
        termId: term?.id ?? null,
      };
    },
  });
}

export type AdmissionDecision = {
  status: string | null;
  decision: string | null;
  decisionDate: string | null;
  decisionReason: string | null;
  conditions: string | null;
  applicationNo: number | null;
  programName: string | null;
};

/** حالة القبول/المفاضلة (م11 ب5). Read from the caller's own admission row. */
export function useMobileAdmission() {
  const { user } = useAuth();
  const isAr = useIsAr();
  const profile = useMobileProfile();
  const studentId = profile.data?.studentId ?? null;

  return useQuery({
    queryKey: ["m", "admission", user?.id, studentId, isAr],
    enabled: !!user && !profile.isLoading,
    queryFn: async (): Promise<AdmissionDecision | null> => {
      let query = supabase
        .from("admissions")
        .select(
          "status,decision,decision_date,decision_reason,conditions,application_no,program_id",
        )
        .order("created_at", { ascending: false })
        .limit(1);
      query = studentId
        ? query.eq("student_id", studentId)
        : query.eq("provisioned_user_id", user!.id);
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data) return null;

      let programName: string | null = null;
      if (data.program_id) {
        const { data: program } = await supabase
          .from("programs")
          .select("name_ar,name_en")
          .eq("id", data.program_id)
          .maybeSingle();
        programName = (isAr ? program?.name_ar : program?.name_en) ?? null;
      }

      return {
        status: data.status ?? null,
        decision: data.decision ?? null,
        decisionDate: data.decision_date ?? null,
        decisionReason: data.decision_reason ?? null,
        conditions: data.conditions ?? null,
        applicationNo: data.application_no ?? null,
        programName,
      };
    },
  });
}

export type MobileCourse = {
  id: string;
  code: string;
  title: string;
  credits: number | null;
  instructor: string | null;
};

/** Enrolled courses for the active term (م11 ب5, المواد). */
export function useMobileCourses() {
  const { user } = useAuth();
  const isAr = useIsAr();
  const profile = useMobileProfile();
  const studentId = profile.data?.studentId ?? null;
  const termId = profile.data?.termId ?? null;

  return useQuery({
    queryKey: ["m", "courses", studentId, termId, isAr],
    enabled: !!user && !!studentId,
    queryFn: async (): Promise<MobileCourse[]> => {
      let query = supabase
        .from("enrollments")
        .select("course_id,courses(id,code,title_ar,title_en,credits)")
        .eq("student_id", studentId!);
      if (termId) query = query.eq("term_id", termId);
      const { data, error } = await query;
      if (error) throw error;

      const rows = (data ?? [])
        .map((row: any) => row.courses)
        .filter(Boolean)
        .map((course: any) => ({
          id: course.id as string,
          code: course.code as string,
          title: ((isAr ? course.title_ar : course.title_en) || course.title_en || "") as string,
          credits: (course.credits ?? null) as number | null,
          instructor: null as string | null,
        }));
      rows.sort((a, b) => a.code.localeCompare(b.code));
      return rows;
    },
  });
}

export type CourseDetail = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  credits: number | null;
  instructors: string[];
  content: {
    id: string;
    type: string | null;
    title: string;
    unit: string | null;
    fileUrl: string | null;
    videoUrl: string | null;
  }[];
  assignments: { id: string; title: string; dueDate: string | null; maxScore: number | null }[];
};

/** One course: lectures and material the student is allowed to read. */
export function useMobileCourseDetail(courseId: string) {
  const { user } = useAuth();
  const isAr = useIsAr();

  return useQuery({
    queryKey: ["m", "course", courseId, isAr],
    enabled: !!user && !!courseId,
    queryFn: async (): Promise<CourseDetail | null> => {
      const { data: course, error } = await supabase
        .from("courses")
        .select("id,code,title_ar,title_en,description_ar,description_en,credits")
        .eq("id", courseId)
        .maybeSingle();
      if (error) throw error;
      if (!course) return null;

      const [{ data: content }, { data: assignments }, { data: teachers }] = await Promise.all([
        supabase
          .from("course_content")
          .select("id,type,title_ar,title_en,unit,file_url,video_url,order")
          .eq("course_id", courseId)
          .order("order", { ascending: true }),
        supabase
          .from("assignments")
          .select("id,title_ar,title_en,due_date,max_score")
          .eq("course_id", courseId)
          .order("due_date", { ascending: true }),
        supabase.from("course_instructors").select("teacher_id").eq("course_id", courseId),
      ]);

      let instructors: string[] = [];
      const teacherIds = (teachers ?? []).map((t: any) => t.teacher_id).filter(Boolean);
      if (teacherIds.length) {
        const { data: names } = await supabase
          .from("profiles")
          .select("id,full_name_ar,full_name_en")
          .in("id", teacherIds);
        instructors = (names ?? [])
          .map((n: any) => (isAr ? n.full_name_ar : n.full_name_en) || n.full_name_en || "")
          .filter(Boolean);
      }

      return {
        id: course.id,
        code: course.code,
        title: (isAr ? course.title_ar : course.title_en) || course.title_en || "",
        description:
          (isAr ? course.description_ar : course.description_en) || course.description_en || null,
        credits: course.credits ?? null,
        instructors,
        content: (content ?? []).map((row: any) => ({
          id: row.id,
          type: row.type ?? null,
          title: (isAr ? row.title_ar : row.title_en) || row.title_en || "",
          unit: row.unit ?? null,
          fileUrl: row.file_url ?? null,
          videoUrl: row.video_url ?? null,
        })),
        assignments: (assignments ?? []).map((row: any) => ({
          id: row.id,
          title: (isAr ? row.title_ar : row.title_en) || row.title_en || "",
          dueDate: row.due_date ?? null,
          maxScore: row.max_score ?? null,
        })),
      };
    },
  });
}

export type MobileGrade = {
  id: string;
  termName: string | null;
  courseCode: string;
  courseTitle: string;
  credits: number | null;
  grade: number | null;
  letter: string | null;
  released: boolean;
};

/** العلامات/النتائج (م11 ب5). Released marks only — nothing is computed here. */
export function useMobileGrades() {
  const isAr = useIsAr();
  const profile = useMobileProfile();
  const studentId = profile.data?.studentId ?? null;

  return useQuery({
    queryKey: ["m", "grades", studentId, isAr],
    enabled: !!studentId,
    queryFn: async (): Promise<MobileGrade[]> => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(
          "id,grade,grade_letter,computed_total,final_released,term_id,courses(code,title_ar,title_en,credits),academic_terms(name_ar,name_en,start_date),enrollment_marks(*)",
        )
        .eq("student_id", studentId!);
      if (error) throw error;

      const rows = (data ?? []).map(enrollmentResult).map((row: any) => ({
        id: row.id as string,
        termName: ((isAr ? row.academic_terms?.name_ar : row.academic_terms?.name_en) ?? null) as
          string | null,
        termStart: (row.academic_terms?.start_date ?? "") as string,
        courseCode: (row.courses?.code ?? "") as string,
        courseTitle: ((isAr ? row.courses?.title_ar : row.courses?.title_en) ||
          row.courses?.title_en ||
          "") as string,
        credits: (row.courses?.credits ?? null) as number | null,
        grade: row.final_released
          ? ((row.grade ?? row.computed_total ?? null) as number | null)
          : null,
        letter: row.final_released ? ((row.grade_letter ?? null) as string | null) : null,
        released: Boolean(row.final_released),
      }));
      rows.sort(
        (a, b) =>
          b.termStart.localeCompare(a.termStart) || a.courseCode.localeCompare(b.courseCode),
      );
      return rows.map(({ termStart: _t, ...rest }) => rest);
    },
  });
}

export type MobileNotification = {
  id: string;
  title: string;
  message: string | null;
  link: string | null;
  source: string | null;
  readAt: string | null;
  createdAt: string;
};

/** LMS and Requests notifications only (م1 ب5). */
export const MOBILE_NOTIFICATION_SOURCES = ["lms", "requests"] as const;

export function useMobileNotifications() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["m", "notifications", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<MobileNotification[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id,title,message,link,source_system,read_at,created_at")
        .eq("user_id", user!.id)
        .in("source_system", MOBILE_NOTIFICATION_SOURCES)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        id: row.id,
        title: row.title ?? "",
        message: row.message ?? null,
        link: row.link ?? null,
        source: row.source_system ?? null,
        readAt: row.read_at ?? null,
        createdAt: row.created_at,
      }));
    },
  });
}

/** Marks one notification read through the caller's own client. */
export async function markMobileNotificationRead(id: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .is("read_at", null);
  if (error) throw error;
}
