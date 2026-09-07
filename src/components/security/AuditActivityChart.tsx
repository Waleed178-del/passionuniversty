/**
 * Stacked daily activity chart for the security review page.
 *
 * Perf: isolated from the route so the charting library is fetched only when
 * this page is actually opened — the audit table itself renders without it.
 */
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export function AuditActivityChart({ series }: { series: unknown[] }) {
  const { t } = useTranslation();
  const chartConfig: ChartConfig = {
    media: { label: t("securityAudit.categories.media"), color: "hsl(var(--chart-1))" },
    realtime: { label: t("securityAudit.categories.realtime"), color: "hsl(var(--chart-2))" },
    alert: { label: t("securityAudit.categories.alert"), color: "hsl(var(--destructive))" },
  };

  return (
    <ChartContainer config={chartConfig} className="h-[240px] w-full">
      <BarChart data={series as never[]}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="media" stackId="a" fill="var(--color-media)" radius={[0, 0, 2, 2]} />
        <Bar dataKey="realtime" stackId="a" fill="var(--color-realtime)" />
        <Bar dataKey="alert" stackId="a" fill="var(--color-alert)" radius={[2, 2, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
