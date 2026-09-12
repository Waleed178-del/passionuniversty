/** Courses — المواد المسجّلة للفصل الحالي (م11 ب5). */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { MCard, MScreen, MState } from "./-lib/shell";
import { useMobileCourses, useMobileProfile } from "./-lib/queries";

export const Route = createFileRoute("/m/courses/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileCourses,
});

function MobileCourses() {
  const { t } = useTranslation();
  const profile = useMobileProfile();
  const courses = useMobileCourses();
  const items = courses.data ?? [];

  return (
    <MScreen title={t("m.courses.title")} subtitle={profile.data?.termName ?? null}>
      <MState
        loading={profile.isLoading || courses.isLoading}
        error={courses.error}
        empty={items.length === 0}
        emptyText={t("m.courses.none")}
      >
        <ul className="space-y-3">
          {items.map((course) => (
            <li key={course.id}>
              <Link to="/m/courses/$courseId" params={{ courseId: course.id }} className="block">
                <MCard className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {course.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {course.code}
                      {course.credits ? ` · ${course.credits} ${t("sis.credits")}` : ""}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180"
                    aria-hidden
                  />
                </MCard>
              </Link>
            </li>
          ))}
        </ul>
      </MState>
    </MScreen>
  );
}
