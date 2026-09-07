import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type CourseLite = { id: string; code: string; title_ar: string; title_en: string };

/** Returns the list of courses the current user can access (student: enrolled; teacher: instructing; staff/admin: all). */
export function useAccessibleCourses() {
  const { user, hasAnyRole, hasRole } = useAuth();
  const isPrivileged = hasAnyRole(["staff", "super_admin"]);
  const isTeacher = hasRole("teacher") || hasRole("trainer");
  const isStudent = hasRole("student");

  return useQuery({
    queryKey: ["accessible-courses", user?.id, isPrivileged, isTeacher, isStudent],
    enabled: !!user,
    // Perf: course membership changes at enrolment time, not while browsing —
    // holding it for 15 minutes removes a query from almost every LMS screen.
    staleTime: 15 * 60 * 1000,
    queryFn: async (): Promise<CourseLite[]> => {
      if (isPrivileged) {
        const { data, error } = await supabase
          .from("courses")
          .select("id,code,title_ar,title_en")
          .order("code");
        if (error) throw error;
        return data ?? [];
      }
      const ids = new Set<string>();
      if (isTeacher) {
        const { data } = await supabase
          .from("course_instructors")
          .select("course_id")
          .eq("teacher_id", user!.id);
        data?.forEach((r) => ids.add(r.course_id));
      }
      if (isStudent) {
        const { data: s } = await supabase
          .from("students")
          .select("id")
          .eq("user_id", user!.id)
          .maybeSingle();
        if (s) {
          const { data: en } = await supabase
            .from("enrollments")
            .select("course_id")
            .eq("student_id", s.id);
          en?.forEach((r) => ids.add(r.course_id));
        }
      }
      if (ids.size === 0) return [];
      const { data, error } = await supabase
        .from("courses")
        .select("id,code,title_ar,title_en")
        .in("id", Array.from(ids))
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Look up the current user's student.id (for submission inserts). */
export function useStudentId() {
  const { user, hasRole } = useAuth();
  return useQuery({
    queryKey: ["my-student-id", user?.id],
    enabled: !!user && hasRole("student"),
    // Perf: a person's student row id never changes during a session.
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data?.id ?? null;
    },
  });
}
