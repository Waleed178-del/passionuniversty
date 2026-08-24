import { CardSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  GraduationCap,
  BookOpen,
  ClipboardList,
  FileCheck,
  Inbox,
  TrendingUp,
  Users,
  Layers,
} from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import type { ReactNode } from "react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/analytics")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AnalyticsPage,
});

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--destructive))",
  "#f59e0b",
  "#10b981",
  "#8b5cf6",
  "#0ea5e9",
  "#ec4899",
];

async function countRows(table: string, filter?: (q: ReturnType<typeof supabase.from>) => unknown) {
  let q = supabase.from(table as never).select("*", { count: "exact", head: true });
  if (filter) q = filter(q as never) as never;
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

function AnalyticsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const pick = useLocaleName();
  const canView = hasAnyRole(["staff", "super_admin"]);

  const { data, isLoading } = useQuery({
    queryKey: ["analytics-dashboard"],
    enabled: canView,
    staleTime: 5 * 60 * 1000, // 5 min — dashboards don't need per-navigation refetch
    queryFn: async () => {
      const [
        students,
        admissionsPending,
        courses,
        enrollments,
        assignments,
        submissions,
        examsPublished,
        attempts,
        openRequests,
        admissions,
        requests,
        results,
        userRoles,
        faculties,
        enrollmentsAll,
        submissionsRecent,
      ] = await Promise.all([
        countRows("students"),
        supabase
          .from("admissions")
          .select("*", { count: "exact", head: true })
          .in("status", ["submitted", "under_review"])
          .then((r) => r.count ?? 0),
        countRows("courses"),
        countRows("enrollments"),
        countRows("assignments"),
        countRows("assignment_submissions"),
        supabase
          .from("exams")
          .select("*", { count: "exact", head: true })
          .eq("is_published", true)
          .then((r) => r.count ?? 0),
        countRows("exam_attempts"),
        supabase
          .from("requests")
          .select("*", { count: "exact", head: true })
          .in("status", ["open", "in_review"])
          .then((r) => r.count ?? 0),
        supabase.from("admissions").select("status").limit(5000),
        supabase.from("requests").select("type").limit(5000),
        supabase.from("exam_results").select("score, max_score").limit(5000),
        supabase.from("user_roles").select("role").limit(5000),
        supabase.from("faculties").select("id,name_ar,name_en").limit(100),
        supabase.from("enrollments").select("course_id, courses(programs(faculty_id))").limit(5000),
        supabase
          .from("assignment_submissions")
          .select("submitted_at")
          .gte("submitted_at", new Date(Date.now() - 30 * 86400000).toISOString())
          .limit(5000),
      ]);

      // Admissions by status
      const admStatus: Record<string, number> = {};
      (admissions.data ?? []).forEach((r: { status: string }) => {
        admStatus[r.status] = (admStatus[r.status] ?? 0) + 1;
      });

      // Requests by type
      const reqType: Record<string, number> = {};
      (requests.data ?? []).forEach((r: { type: string }) => {
        reqType[r.type] = (reqType[r.type] ?? 0) + 1;
      });

      // Users by role
      const rolesMap: Record<string, number> = {};
      (userRoles.data ?? []).forEach((r: { role: string }) => {
        rolesMap[r.role] = (rolesMap[r.role] ?? 0) + 1;
      });

      // Enrollments by faculty
      const facMap = new Map((faculties.data ?? []).map((f) => [f.id, f]));
      const facCount: Record<string, number> = {};
      type EnrollRow = { courses: { programs: { faculty_id: string | null } | null } | null };
      ((enrollmentsAll.data as EnrollRow[] | null) ?? []).forEach((r) => {
        const fid = r.courses?.programs?.faculty_id;
        if (!fid) return;
        facCount[fid] = (facCount[fid] ?? 0) + 1;
      });
      const facultiesChart = Object.entries(facCount).map(([id, count]) => {
        const f = facMap.get(id);
        return { name: f ? pick(f) : id.slice(0, 6), count };
      });

      // Submissions over last 30 days
      const days: Record<string, number> = {};
      for (let i = 29; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        days[d] = 0;
      }
      (submissionsRecent.data ?? []).forEach((r: { submitted_at: string | null }) => {
        if (!r.submitted_at) return;
        const d = r.submitted_at.slice(0, 10);
        if (d in days) days[d] += 1;
      });
      const submissionsSeries = Object.entries(days).map(([date, count]) => ({
        date: date.slice(5),
        count,
      }));

      // Score distribution: buckets of 10%
      const buckets: Record<string, number> = {
        "0-20": 0,
        "21-40": 0,
        "41-60": 0,
        "61-80": 0,
        "81-100": 0,
      };
      let totalPct = 0,
        n = 0;
      (results.data ?? []).forEach((r: { score: number | null; max_score: number | null }) => {
        if (r.score == null || !r.max_score) return;
        const pct = (r.score / r.max_score) * 100;
        totalPct += pct;
        n += 1;
        if (pct <= 20) buckets["0-20"]++;
        else if (pct <= 40) buckets["21-40"]++;
        else if (pct <= 60) buckets["41-60"]++;
        else if (pct <= 80) buckets["61-80"]++;
        else buckets["81-100"]++;
      });
      const scoreChart = Object.entries(buckets).map(([range, count]) => ({ range, count }));
      const avgScore = n ? Math.round(totalPct / n) : 0;

      return {
        kpi: {
          students,
          admissionsPending,
          courses,
          enrollments,
          assignments,
          submissions,
          examsPublished,
          attempts,
          openRequests,
          avgScore,
        },
        admissionsChart: Object.entries(admStatus).map(([status, count]) => ({
          name: t(`admissionStatus.${status}`, status),
          value: count,
        })),
        requestsChart: Object.entries(reqType).map(([type, count]) => ({
          name: t(`requestType.${type}`, type),
          value: count,
        })),
        rolesChart: Object.entries(rolesMap).map(([role, count]) => ({
          name: t(`roles.${role}`, role),
          value: count,
        })),
        facultiesChart,
        submissionsSeries,
        scoreChart,
      };
    },
  });

  if (!canView)
    return (
      <>
        <PageHeader title={t("analytics.title")} />
        <EmptyState title={t("analytics.restricted")} />
      </>
    );
  if (isLoading || !data)
    return (
      <>
        <PageHeader title={t("analytics.title")} description={t("analytics.subtitle")} />
        <div className="p-6"><CardSkeleton count={3} /></div>
      </>
    );

  const k = data.kpi;
  return (
    <>
      <PageHeader title={t("analytics.title")} description={t("analytics.subtitle")} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi
          icon={<Users className="h-4 w-4" />}
          label={t("analytics.kpi.students")}
          value={k.students}
        />
        <Kpi
          icon={<Inbox className="h-4 w-4" />}
          label={t("analytics.kpi.activeAdmissions")}
          value={k.admissionsPending}
        />
        <Kpi
          icon={<BookOpen className="h-4 w-4" />}
          label={t("analytics.kpi.courses")}
          value={k.courses}
        />
        <Kpi
          icon={<GraduationCap className="h-4 w-4" />}
          label={t("analytics.kpi.enrollments")}
          value={k.enrollments}
        />
        <Kpi
          icon={<ClipboardList className="h-4 w-4" />}
          label={t("analytics.kpi.assignments")}
          value={k.assignments}
        />
        <Kpi
          icon={<FileCheck className="h-4 w-4" />}
          label={t("analytics.kpi.submissions")}
          value={k.submissions}
        />
        <Kpi
          icon={<Layers className="h-4 w-4" />}
          label={t("analytics.kpi.exams")}
          value={k.examsPublished}
        />
        <Kpi
          icon={<TrendingUp className="h-4 w-4" />}
          label={t("analytics.kpi.attempts")}
          value={k.attempts}
        />
        <Kpi
          icon={<Inbox className="h-4 w-4" />}
          label={t("analytics.kpi.openRequests")}
          value={k.openRequests}
        />
        <Kpi
          icon={<TrendingUp className="h-4 w-4" />}
          label={t("analytics.kpi.avgScore")}
          value={`${k.avgScore}%`}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title={t("analytics.charts.submissionsOverTime")}>
          {data.submissionsSeries.every((d) => d.count === 0) ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data.submissionsSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={t("analytics.charts.enrollmentsByFaculty")}>
          {data.facultiesChart.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.facultiesChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={t("analytics.charts.admissionsByStatus")}>
          {data.admissionsChart.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={data.admissionsChart}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={90}
                  label
                >
                  {data.admissionsChart.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Legend />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={t("analytics.charts.requestsByType")}>
          {data.requestsChart.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={data.requestsChart}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={90}
                  label
                >
                  {data.requestsChart.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Legend />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={t("analytics.charts.examScoreDistribution")}>
          {data.scoreChart.every((d) => d.count === 0) ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.scoreChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="range" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--destructive))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={t("analytics.charts.usersByRole")}>
          {data.rolesChart.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.rolesChart} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="name" fontSize={11} width={90} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                  }}
                />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </>
  );
}

function Kpi({ icon, label, value }: { icon: ReactNode; label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold text-foreground">{value}</div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}

function NoData() {
  const { t } = useTranslation();
  return (
    <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
      {t("analytics.noData")}
    </div>
  );
}
