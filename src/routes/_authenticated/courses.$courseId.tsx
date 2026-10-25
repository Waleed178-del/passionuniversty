import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useDirection } from "@/hooks/useDirection";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardList, FileText, GraduationCap, Users, Video } from "lucide-react";
import { getCourseOverview } from "@/lib/courses.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { AppBreadcrumbs } from "@/components/common/AppBreadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RichText } from "@/components/common/RichText";
import { EmptyState } from "@/components/common/EmptyState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { FileLink } from "@/components/common/FileUpload";

export const Route = createFileRoute("/_authenticated/courses/$courseId")({
  head: () => ({
    meta: [
      { title: "Course Record — Passion International University" },
      { name: "description", content: "Course materials, assignments and published results." },
      { property: "og:title", content: "Course Record — Passion International University" },
      {
        property: "og:description",
        content: "Course materials, assignments and published results.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CourseDetailPage,
});

function fmt(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function CourseDetailPage() {
  const { t, i18n } = useTranslation();
  const { BackIcon } = useDirection();
  const isAr = i18n.language.startsWith("ar");
  const { courseId } = Route.useParams();
  const fetchOverview = useServerFn(getCourseOverview);

  const { data, isLoading, error } = useQuery({
    queryKey: ["course-overview", courseId],
    queryFn: () => fetchOverview({ data: { courseId } }),
  });

  useRealtimeRefresh(`course-${courseId}`, [
    { table: "assignments", invalidate: [["course-overview", courseId]] },
    { table: "exams", invalidate: [["course-overview", courseId]] },
    { table: "course_content", invalidate: [["course-overview", courseId]] },
    { table: "enrollments", invalidate: [["course-overview", courseId]] },
  ]);

  const pickText = (row: { title_ar?: string | null; title_en?: string | null }) =>
    (isAr ? row.title_ar || row.title_en : row.title_en || row.title_ar) ?? "—";

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return <EmptyState title={t("course.notFound")} description={t("course.notFoundHint")} />;
  }

  const {
    course,
    term,
    instructors,
    enrollmentCount,
    viewer,
    lessons,
    assignments,
    exams,
    grades,
  } = data;
  const canSeeGrades = viewer.isEnrolled && grades.enrollment;

  const units = Array.from(new Set(lessons.map((l: any) => l.unit ?? "—")));

  return (
    <>
      <AppBreadcrumbs
        items={[
          { label: t("nav.dashboard"), to: "/dashboard" },
          { label: t("nav.courses"), to: "/courses" },
          { label: `${course.code} — ${pickText(course)}` },
        ]}
      />
      <PageHeader
        title={`${course.code} — ${pickText(course)}`}
        description={
          term ? (isAr ? term.name_ar : term.name_en) : (t("course.noActiveTerm") as string)
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/courses">
              <BackIcon className="me-2 h-4 w-4" />
              {t("course.backToCourses")}
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <GraduationCap className="h-4 w-4" /> {t("sis.credits")}
            </div>
            <div className="mt-1 text-2xl font-semibold">{course.credits}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="h-4 w-4" /> {t("course.enrolled")}
            </div>
            <div className="mt-1 text-2xl font-semibold">{enrollmentCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ClipboardList className="h-4 w-4" /> {t("nav.assignments")}
            </div>
            <div className="mt-1 text-2xl font-semibold">{assignments.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FileText className="h-4 w-4" /> {t("nav.exams")}
            </div>
            <div className="mt-1 text-2xl font-semibold">{exams.length}</div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">{t("course.tabOverview")}</TabsTrigger>
          <TabsTrigger value="content">{t("course.tabContent")}</TabsTrigger>
          <TabsTrigger value="assignments">{t("nav.assignments")}</TabsTrigger>
          <TabsTrigger value="exams">{t("nav.exams")}</TabsTrigger>
          <TabsTrigger value="grades">{t("course.tabGrades")}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("course.description")}</CardTitle>
            </CardHeader>
            <CardContent>
              <RichText
                value={isAr ? course.description_ar : course.description_en}
                className="text-sm"
              />
              {!course.description_ar && !course.description_en ? (
                <p className="text-sm text-muted-foreground">—</p>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("course.instructors")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {instructors.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("course.noInstructors")}</p>
              ) : (
                instructors.map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span>
                      {isAr ? p.full_name_ar || p.full_name_en : p.full_name_en || p.full_name_ar}
                    </span>
                    <span className="text-muted-foreground">{p.email}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="content" className="space-y-4">
          {lessons.length === 0 ? (
            <EmptyState title={t("course.noContent")} description={t("course.noContentHint")} />
          ) : (
            units.map((unit) => (
              <Card key={String(unit)}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {String(unit || t("course.generalUnit"))}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {lessons
                    .filter((l: any) => (l.unit ?? "—") === unit)
                    .map((l: any) => (
                      <div key={l.id} className="rounded-md border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{pickText(l)}</span>
                          <Badge variant="secondary">{l.type}</Badge>
                        </div>
                        <RichText value={l.body} className="mt-2" />
                        <div className="mt-2 flex gap-3 text-xs">
                          {l.file_url ? (
                            <FileLink value={l.file_url}>
                              <FileText className="h-3 w-3" /> {t("course.openFile")}
                            </FileLink>
                          ) : null}
                          {l.video_url ? (
                            <FileLink value={l.video_url}>
                              <Video className="h-3 w-3" /> {t("course.openVideo")}
                            </FileLink>
                          ) : null}
                        </div>
                      </div>
                    ))}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="assignments">
          <div className="rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("lms.assignment")}</TableHead>
                  <TableHead>{t("lms.dueDate")}</TableHead>
                  <TableHead>{t("lms.maxScore")}</TableHead>
                  <TableHead>{t("course.status")}</TableHead>
                  <TableHead>{t("lms.score")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("sis.noResults")}
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((a: any) => (
                    <TableRow key={a.id}>
                      <TableCell>{pickText(a)}</TableCell>
                      <TableCell>{fmt(a.due_date)}</TableCell>
                      <TableCell>{a.max_score}</TableCell>
                      <TableCell>
                        {a.submission_status ? (
                          <Badge
                            variant={
                              a.submission_status === "graded"
                                ? "default"
                                : a.submission_status === "submitted"
                                  ? "secondary"
                                  : "outline"
                            }
                          >
                            {t(`course.sub.${a.submission_status}`)}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{a.score ?? "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="exams">
          <div className="rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("exams.title")}</TableHead>
                  <TableHead>{t("exams.startsAt")}</TableHead>
                  <TableHead>{t("exams.duration")}</TableHead>
                  <TableHead>{t("course.status")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {exams.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("sis.noResults")}
                    </TableCell>
                  </TableRow>
                ) : (
                  exams.map((e: any) => (
                    <TableRow key={e.id}>
                      <TableCell>{pickText(e)}</TableCell>
                      <TableCell>{fmt(e.starts_at)}</TableCell>
                      <TableCell>
                        {e.duration_minutes} {t("exams.minutes")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={e.window_open ? "default" : "outline"}>
                          {e.window_open ? t("course.examOpen") : t("course.examClosed")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button asChild size="sm" variant="ghost">
                          <Link to="/exams">{t("course.goToExams")}</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="grades" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("course.weights")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {grades.categories.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("course.noWeights")}</p>
              ) : (
                grades.categories.map((c: any) => (
                  <div key={c.id}>
                    <div className="flex items-center justify-between text-sm">
                      <span>{isAr ? c.name_ar : c.name_en}</span>
                      <span className="text-muted-foreground">{c.weight}%</span>
                    </div>
                    <Progress value={Number(c.weight)} className="mt-1 h-1.5" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {canSeeGrades ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("course.myGrade")}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                <div>
                  <div className="text-xs text-muted-foreground">{t("course.computedTotal")}</div>
                  <div className="text-xl font-semibold">
                    {grades.enrollment.final_released
                      ? (grades.enrollment.computed_total ?? "—")
                      : t("course.pending")}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{t("course.letter")}</div>
                  <div className="text-xl font-semibold">
                    {grades.enrollment.final_released
                      ? (grades.enrollment.grade_code ?? grades.enrollment.grade_letter ?? "—")
                      : "—"}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}
