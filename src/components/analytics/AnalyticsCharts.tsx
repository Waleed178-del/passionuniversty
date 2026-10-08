/**
 * Chart grid for the analytics page.
 *
 * Perf: recharts is ~200 KB of JavaScript that only this page and the security
 * review need. Keeping it in its own module lets the route lazy-load it, so the
 * KPI figures paint immediately and the drawings arrive a moment later.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--destructive))",
  "#f59e0b",
  "#10b981",
  "#8b5cf6",
  "#0ea5e9",
  "#ec4899",
];

const TOOLTIP_STYLE = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
};

export type AnalyticsChartData = {
  submissionsSeries: Array<{ date: string; count: number }>;
  facultiesChart: Array<{ name: string; count: number }>;
  admissionsChart: Array<{ name: string; value: number }>;
  requestsChart: Array<{ name: string; value: number }>;
  scoreChart: Array<{ range: string; count: number }>;
  rolesChart: Array<{ name: string; value: number }>;
};

export function AnalyticsCharts({ data }: { data: AnalyticsChartData }) {
  const { t } = useTranslation();
  return (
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
              <Tooltip contentStyle={TOOLTIP_STYLE} />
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
              <Tooltip contentStyle={TOOLTIP_STYLE} />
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
              <Tooltip contentStyle={TOOLTIP_STYLE} />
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
              <Pie data={data.requestsChart} dataKey="value" nameKey="name" outerRadius={90} label>
                {data.requestsChart.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Legend />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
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
              <Tooltip contentStyle={TOOLTIP_STYLE} />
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
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="value" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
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
