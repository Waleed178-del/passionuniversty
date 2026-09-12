/**
 * Shared course-selection contract for every LMS screen that scopes its data
 * to one course (assignments, exams, grading, gradebook, ...).
 *
 * Three states must be distinguishable — "you have no courses" is not the same
 * message as "pick one first", and neither is "no data":
 *   - zero courses            -> not-enrolled message, no selector
 *   - exactly one course      -> auto-selected, data loads with no interaction
 *   - more than one course    -> nothing selected, "choose a course" message
 *
 * Auto-select fires only when the count is exactly one; a default is never
 * guessed from a longer list.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/common/EmptyState";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocaleName } from "@/lib/sis";
import type { CourseLite } from "@/lib/lms";

/** Single source of truth for how a course reads in any selector: "CODE — Title". */
export function formatCourseLabel(course: CourseLite, title: string): string {
  return course.code ? `${course.code} — ${title}` : title;
}

/** Auto-select the only accessible course; never guess from a longer list. */
export function useAutoSelectSingleCourse(
  courses: CourseLite[],
  courseId: string,
  setCourseId: (id: string) => void,
) {
  useEffect(() => {
    if (courses.length === 1 && !courseId) setCourseId(courses[0]!.id);
    // Selection is cleared when the single course disappears from the list.
    if (courseId && courses.length > 0 && !courses.some((c) => c.id === courseId)) setCourseId("");
  }, [courses, courseId, setCourseId]);
}

export function CourseSelect({
  courses,
  courseId,
  onChange,
  className = "w-64",
}: {
  courses: CourseLite[];
  courseId: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  if (courses.length === 0) return null;
  return (
    <Select value={courseId} onValueChange={onChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={t("lms.selectCourse")} />
      </SelectTrigger>
      <SelectContent>
        {courses.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {formatCourseLabel(c, pick(c))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Renders the correct message for the "no course chosen yet" case.
 * Returns null once a course is selected, so callers can render `children`.
 */
export function CourseGateMessage({
  courses,
  courseId,
}: {
  courses: CourseLite[];
  courseId: string;
}) {
  const { t } = useTranslation();
  if (courseId) return null;
  if (courses.length === 0) {
    return (
      <EmptyState
        title={t("lms.notEnrolledTitle")}
        description={t("lms.notEnrolledBody")}
      />
    );
  }
  return (
    <EmptyState
      title={t("lms.chooseCoursePrompt")}
      description={t("lms.chooseCourseBody")}
    />
  );
}
