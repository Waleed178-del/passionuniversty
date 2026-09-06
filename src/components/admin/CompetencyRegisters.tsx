/**
 * Qualification registers — the data behind substitute eligibility.
 *
 * Left: what each course requires. Right: what each teacher or trainer is
 * verified to teach. The leave/timetable screen offers a substitute only when
 * those two overlap, so keeping these accurate is what prevents an unqualified
 * hand-off (and what avoids cancelling a class unnecessarily).
 */
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import {
  competencyRegisters,
  setCourseCompetencies,
  setInstructorCompetencies,
} from "@/lib/competencies.functions";
import { COMPETENCY_CODES } from "@/lib/competencies.schemas";

function toggle(list: readonly string[], code: string): string[] {
  return list.includes(code) ? list.filter((c) => c !== code) : [...list, code];
}

export function CompetencyRegisters() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const load = useServerFn(competencyRegisters);
  const saveInstructor = useServerFn(setInstructorCompetencies);
  const saveCourse = useServerFn(setCourseCompetencies);

  const { data, isLoading } = useQuery({
    queryKey: ["competency-registers"],
    queryFn: () => load({}),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["competency-registers"] });
    void qc.invalidateQueries({ queryKey: ["substitute-suggestions"] });
  };
  const onError = (e: Error) =>
    toast.error(t(`errors.${e.message}`, { defaultValue: e.message }));

  const instructorMutation = useMutation({
    mutationFn: (input: { userId: string; competencies: string[] }) =>
      saveInstructor({ data: input as never }),
    onSuccess: () => {
      toast.success(t("competencies.saved"));
      invalidate();
    },
    onError,
  });

  const courseMutation = useMutation({
    mutationFn: (input: { courseId: string; competencies: string[] }) =>
      saveCourse({ data: input as never }),
    onSuccess: () => {
      toast.success(t("competencies.saved"));
      invalidate();
    },
    onError,
  });

  if (isLoading) return <ListSkeleton />;
  if (!data) return <EmptyState title={t("competencies.empty")} />;

  const label = (code: string) => t(`competencies.codes.${code}`, { defaultValue: code });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("competencies.intro")}</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 pt-4">
            <p className="text-sm font-medium">{t("competencies.courses")}</p>
            {data.courses.length === 0 ? (
              <EmptyState title={t("competencies.noCourses")} />
            ) : (
              <ul className="max-h-[28rem] space-y-2 overflow-y-auto pe-1">
                {data.courses.map((course) => (
                  <li key={course.courseId} className="rounded-md bg-muted/40 p-2">
                    <p className="text-sm font-medium">
                      {course.code ? `${course.code} · ` : ""}
                      {(i18n.language === "ar" ? course.titleAr : course.titleEn) ??
                        course.titleEn ??
                        course.titleAr}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {COMPETENCY_CODES.map((code) => (
                        <label key={code} className="flex items-center gap-1.5 text-xs">
                          <Checkbox
                            checked={course.competencies.includes(code)}
                            disabled={courseMutation.isPending}
                            onCheckedChange={() =>
                              courseMutation.mutate({
                                courseId: course.courseId,
                                competencies: toggle(course.competencies, code),
                              })
                            }
                          />
                          {label(code)}
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 pt-4">
            <p className="text-sm font-medium">{t("competencies.instructors")}</p>
            {data.instructors.length === 0 ? (
              <EmptyState title={t("competencies.noInstructors")} />
            ) : (
              <ul className="max-h-[28rem] space-y-2 overflow-y-auto pe-1">
                {data.instructors.map((person) => (
                  <li key={person.userId} className="rounded-md bg-muted/40 p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{person.name}</p>
                      <Badge variant="secondary" className="text-[10px]">
                        {t("competencies.count", { count: person.competencies.length })}
                      </Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {COMPETENCY_CODES.map((code) => (
                        <label key={code} className="flex items-center gap-1.5 text-xs">
                          <Checkbox
                            checked={person.competencies.includes(code)}
                            disabled={instructorMutation.isPending}
                            onCheckedChange={() =>
                              instructorMutation.mutate({
                                userId: person.userId,
                                competencies: toggle(person.competencies, code),
                              })
                            }
                          />
                          {label(code)}
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
