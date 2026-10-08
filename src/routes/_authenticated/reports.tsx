import { CardSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Printer } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/reports")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ReportsPage,
});

async function count(table: string, filter?: (q: ReturnType<typeof supabase.from>) => unknown) {
  let q = supabase.from(table as never).select("*", { count: "exact", head: true });
  if (filter) q = filter(q as never) as never;
  const { count } = await q;
  return count ?? 0;
}

function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canView = hasAnyRole(["staff", "super_admin"]);

  const { data, isLoading } = useQuery({
    queryKey: ["reports-summary"],
    enabled: canView,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [
        users,
        students,
        teacherRoles,
        faculties,
        programs,
        courses,
        enrollments,
        assignments,
        submissions,
        graded,
        exams,
        attempts,
        requests,
        openReq,
      ] = await Promise.all([
        count("profiles"),
        count("students"),
        supabase
          .from("user_roles")
          .select("*", { count: "exact", head: true })
          .eq("role", "teacher")
          .then((r) => r.count ?? 0),
        count("faculties"),
        count("programs"),
        count("courses"),
        count("enrollments"),
        count("assignments"),
        count("assignment_submissions"),
        supabase
          .from("assignment_submissions")
          .select("*", { count: "exact", head: true })
          .not("score", "is", null)
          .then((r) => r.count ?? 0),
        count("exams"),
        count("exam_attempts"),
        count("requests"),
        supabase
          .from("requests")
          .select("*", { count: "exact", head: true })
          .in("status", ["open", "in_review"])
          .then((r) => r.count ?? 0),
      ]);
      return {
        users,
        students,
        teacherRoles,
        faculties,
        programs,
        courses,
        enrollments,
        assignments,
        submissions,
        graded,
        exams,
        attempts,
        requests,
        openReq,
      };
    },
  });

  if (!canView)
    return (
      <>
        <PageHeader title={t("reports.title")} />
        <EmptyState title={t("analytics.restricted")} />
      </>
    );
  if (isLoading || !data)
    return (
      <>
        <PageHeader title={t("reports.title")} description={t("reports.subtitle")} />
        <div className="p-6">
          <CardSkeleton count={3} />
        </div>
      </>
    );

  const sections = [
    {
      title: t("reports.sections.population"),
      rows: [
        [t("reports.rows.totalUsers"), data.users],
        [t("reports.rows.totalStudents"), data.students],
        [t("reports.rows.totalTeachers"), data.teacherRoles],
      ],
    },
    {
      title: t("reports.sections.academic"),
      rows: [
        [t("reports.rows.totalFaculties"), data.faculties],
        [t("reports.rows.totalPrograms"), data.programs],
        [t("reports.rows.totalCourses"), data.courses],
        [t("reports.rows.totalEnrollments"), data.enrollments],
        [t("reports.rows.totalAssignments"), data.assignments],
        [t("reports.rows.totalSubmissions"), data.submissions],
        [t("reports.rows.gradedSubmissions"), data.graded],
        [t("reports.rows.totalExams"), data.exams],
        [t("reports.rows.totalAttempts"), data.attempts],
      ],
    },
    {
      title: t("reports.sections.services"),
      rows: [
        [t("reports.rows.totalRequests"), data.requests],
        [t("reports.rows.openRequests"), data.openReq],
      ],
    },
  ];

  return (
    <>
      <PageHeader
        title={t("reports.title")}
        description={t("reports.subtitle")}
        actions={
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4 me-1" />
            {t("reports.print")}
          </Button>
        }
      />
      <div className="mb-4 text-xs text-muted-foreground">
        {t("reports.generatedAt")}: {new Date().toLocaleString(i18n.language)}
      </div>
      <div className="space-y-6 print:space-y-4">
        {sections.map((s) => (
          <div key={s.title} className="rounded-lg border border-border bg-card">
            <div className="border-b border-border px-4 py-2 text-sm font-semibold">{s.title}</div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.metric")}</TableHead>
                  <TableHead className="text-end">{t("reports.value")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.rows.map(([label, value]) => (
                  <TableRow key={String(label)}>
                    <TableCell>{label}</TableCell>
                    <TableCell className="text-end font-mono">{value}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}
      </div>
    </>
  );
}
