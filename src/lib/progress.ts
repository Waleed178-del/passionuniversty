/**
 * Per-lesson learning progress (Phase 2 of the gaps plan).
 *
 * Data lives in `lesson_progress` (one row per student × content item):
 *  - students manage only their own rows (RLS);
 *  - instructors read rows for courses they teach; staff read all (RLS);
 *  - `completed_at` is stamped by the database from the state, never posted.
 *
 * Video position is saved here too (`position_seconds`) so a lesson resumes
 * where the student left off.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import type { Database } from "@/integrations/supabase/types";

type LessonProgressInsert = Database["public"]["Tables"]["lesson_progress"]["Insert"];

export type LessonState = "not_started" | "in_progress" | "completed";

export interface LessonProgressRow {
  content_id: string;
  state: LessonState;
  position_seconds: number;
  completed_at: string | null;
}

/** Every content id of a course — drives "x of y complete" across all pages. */
export function useCourseContentIds(courseId: string | null) {
  return useQuery({
    queryKey: ["course-content-ids", courseId],
    enabled: !!courseId,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("course_content")
        .select("id")
        .eq("course_id", courseId!);
      if (error) throw error;
      return (data ?? []).map((r) => r.id);
    },
  });
}

/** The signed-in student's progress rows for a course, keyed by content id. */
export function useMyCourseProgress(
  courseId: string | null,
  contentIds: string[],
  enabled: boolean,
) {
  const key = contentIds.slice().sort().join(",");
  return useQuery({
    queryKey: ["lesson-progress", courseId, key],
    enabled: enabled && !!courseId,
    queryFn: async (): Promise<Record<string, LessonProgressRow>> => {
      if (contentIds.length === 0) return {};
      const { data, error } = await supabase
        .from("lesson_progress")
        .select("content_id,state,position_seconds,completed_at")
        .in("content_id", contentIds);
      if (error) throw error;
      const map: Record<string, LessonProgressRow> = {};
      for (const r of data ?? []) map[r.content_id] = r as LessonProgressRow;
      return map;
    },
  });
}

export interface SaveProgressInput {
  studentId: string;
  contentId: string;
  state?: LessonState;
  positionSeconds?: number;
}

/** Upserts one progress row; only the provided fields are written. */
export function useSaveLessonProgress(courseId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveProgressInput) => {
      const row: LessonProgressInsert = {
        student_id: input.studentId,
        content_id: input.contentId,
        state: input.state ?? "in_progress",
        ...(input.positionSeconds != null
          ? { position_seconds: Math.max(0, Math.floor(input.positionSeconds)) }
          : {}),
      };
      const { error } = await db("lesson_progress").upsert(row, {
        onConflict: "student_id,content_id",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lesson-progress", courseId] });
      qc.invalidateQueries({ queryKey: ["roster-progress", courseId] });
    },
  });
}

/** Counts completed lessons per student from raw progress rows. */
export function countCompletedByStudent(
  rows: { student_id: string; state: string }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.state === "completed") {
      counts.set(r.student_id, (counts.get(r.student_id) ?? 0) + 1);
    }
  }
  return counts;
}

export interface RosterProgressRow {
  studentId: string;
  userId: string;
  nameEn: string;
  nameAr: string;
  studentNumber: string;
  completed: number;
  total: number;
}

/**
 * Instructor/staff aggregate: per enrolled student, how many of the course's
 * content items are completed. Read-only; RLS scopes it to the caller.
 */
export function useRosterProgress(courseId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["roster-progress", courseId],
    enabled: enabled && !!courseId,
    queryFn: async (): Promise<RosterProgressRow[]> => {
      const { data: contentRows, error: contentErr } = await supabase
        .from("course_content")
        .select("id")
        .eq("course_id", courseId!);
      if (contentErr) throw contentErr;
      const contentIds = (contentRows ?? []).map((r) => r.id);
      const total = contentIds.length;

      const { data: enrollmentRows, error: enrollErr } = await supabase
        .from("enrollments")
        .select("student_id, students(id, student_number, user_id)")
        .eq("course_id", courseId!);
      if (enrollErr) throw enrollErr;

      const students = (enrollmentRows ?? [])
        .map((e) => e.students as { id: string; student_number: string; user_id: string } | null)
        .filter((s): s is NonNullable<typeof s> => !!s);
      if (students.length === 0) return [];

      const userIds = students.map((s) => s.user_id);
      const { data: profileRows } = await supabase
        .from("profiles")
        .select("id, full_name_ar, full_name_en")
        .in("id", userIds);
      const names = new Map(
        (profileRows ?? []).map((p) => [
          p.id,
          { en: p.full_name_en ?? "", ar: p.full_name_ar ?? "" },
        ]),
      );

      let completedByStudent = new Map<string, number>();
      if (contentIds.length > 0) {
        const { data: progressRows, error: progressErr } = await supabase
          .from("lesson_progress")
          .select("student_id, state")
          .in("content_id", contentIds);
        if (progressErr) throw progressErr;
        completedByStudent = countCompletedByStudent(progressRows ?? []);
      }

      return students.map((s) => ({
        studentId: s.id,
        userId: s.user_id,
        nameEn: names.get(s.user_id)?.en ?? "",
        nameAr: names.get(s.user_id)?.ar ?? "",
        studentNumber: s.student_number,
        completed: completedByStudent.get(s.id) ?? 0,
        total,
      }));
    },
  });
}
