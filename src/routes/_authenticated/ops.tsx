/**
 * Operations board: the answer to "is anything silently broken right now?".
 *
 * Everything shown here is produced by the observability layer — rolled-up
 * metrics, job runs, standing alerts and the structured error stream — so a
 * broken read path or a missing audit row surfaces here instead of waiting for
 * a user to complain.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Activity, AlertTriangle, PlayCircle, RefreshCw } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { AlertRoutingCard } from "@/components/ops/AlertRoutingCard";
import { acknowledgeAlert, opsOverview, runOpsJobsNow } from "@/lib/ops.functions";

export const Route = createFileRoute("/_authenticated/ops")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Platform Operations Board | Passion International University" },
      {
        name: "description",
        content:
          "Live error rate, request latency, scheduled job runs, standing alerts and the structured error stream for the university platform.",
      },
      {
        property: "og:title",
        content: "Platform Operations Board | Passion International University",
      },
      {
        property: "og:description",
        content:
          "Operator view of platform health: metrics, retention and audit jobs, alerts and traceable errors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OpsPage,
});

function Metric({ label, value, tone }: { label: string; value: string; tone?: "bad" | "warn" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className={
            tone === "bad"
              ? "mt-1 text-2xl font-semibold text-destructive"
              : tone === "warn"
                ? "mt-1 text-2xl font-semibold text-chart-4"
                : "mt-1 text-2xl font-semibold"
          }
        >
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

function OpsPage() {
  const { t, i18n } = useTranslation();
  const { hasAnyRole } = useAuth();
  const qc = useQueryClient();
  const isOperator = hasAnyRole(["super_admin", "admin"]);
  const fetchOverview = useServerFn(opsOverview);
  const runJobs = useServerFn(runOpsJobsNow);
  const ackAlert = useServerFn(acknowledgeAlert);

  const { data, isLoading } = useQuery({
    queryKey: ["ops-overview"],
    queryFn: () => fetchOverview(),
    enabled: isOperator,
    refetchInterval: 60_000,
  });

  const run = useMutation({
    mutationFn: (tick: "frequent" | "daily") => runJobs({ data: { tick } }),
    onSuccess: (result) => {
      const failed = result.results.filter((r) => r.status === "failed");
      if (failed.length > 0) toast.error(t("ops.runFailed", { count: failed.length }));
      else toast.success(t("ops.runOk"));
      void qc.invalidateQueries({ queryKey: ["ops-overview"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  const acknowledge = useMutation({
    mutationFn: (alertKey: string) => ackAlert({ data: { alertKey } }),
    onSuccess: () => {
      toast.success(t("ops.alerts.acknowledged"));
      void qc.invalidateQueries({ queryKey: ["ops-overview"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(i18n.language === "ar" ? "ar" : "en-GB") : "—";

  if (!isOperator) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("ops.title")} description={t("ops.subtitle")} />
        <EmptyState title={t("ops.forbidden")} />
      </div>
    );
  }

  const summary = data?.summary;
  const errorRate = summary ? summary.errorRate * 100 : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ops.title")}
        description={t("ops.subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => qc.invalidateQueries({ queryKey: ["ops-overview"] })}
            >
              <RefreshCw className="me-2 h-4 w-4" />
              {t("ops.refresh")}
            </Button>
            <Button
              size="sm"
              disabled={run.isPending}
              onClick={() => run.mutate("frequent")}
            >
              <PlayCircle className="me-2 h-4 w-4" />
              {t("ops.runFrequent")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={run.isPending}
              onClick={() => run.mutate("daily")}
            >
              <PlayCircle className="me-2 h-4 w-4" />
              {t("ops.runDaily")}
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <ListSkeleton rows={6} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label={t("ops.metrics.calls")} value={String(summary?.calls ?? 0)} />
            <Metric
              label={t("ops.metrics.errorRate")}
              value={`${errorRate.toFixed(1)}%`}
              tone={errorRate > 5 ? "bad" : errorRate > 1 ? "warn" : undefined}
            />
            <Metric
              label={t("ops.metrics.latency")}
              value={
                summary?.avgLatencyMs == null ? "—" : `${Math.round(summary.avgLatencyMs)} ms`
              }
            />
            <Metric
              label={t("ops.metrics.authzDenied")}
              value={String(summary?.authzDenied ?? 0)}
              tone={(summary?.authzDenied ?? 0) > 0 ? "warn" : undefined}
            />
            <Metric
              label={t("ops.metrics.enrollments")}
              value={String(summary?.enrollments ?? 0)}
            />
            <Metric
              label={t("ops.metrics.examSubmissions")}
              value={String(summary?.examSubmissions ?? 0)}
            />
            <Metric
              label={t("ops.metrics.nationalIdReveals")}
              value={String(summary?.nationalIdReveals ?? 0)}
            />
          </div>

          <AlertRoutingCard />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4" />
                {t("ops.alerts.title")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.alerts.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{t("ops.alerts.empty")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("ops.alerts.key")}</TableHead>
                      <TableHead>{t("ops.alerts.hits")}</TableHead>
                      <TableHead>{t("ops.alerts.lastFired")}</TableHead>
                      <TableHead>{t("ops.alerts.state")}</TableHead>
                      <TableHead className="text-end">{t("ops.alerts.action")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data?.alerts.map((a) => (
                      <TableRow key={a.alert_key}>
                        <TableCell className="font-mono text-xs">{a.alert_key}</TableCell>
                        <TableCell>{a.hits}</TableCell>
                        <TableCell className="text-xs">{fmt(a.last_fired_at)}</TableCell>
                        <TableCell className="text-xs">
                          {a.escalated_at ? (
                            <Badge variant="destructive">{t("ops.alerts.escalated")}</Badge>
                          ) : a.acknowledged_at ? (
                            <Badge variant="secondary">{t("ops.alerts.acknowledged")}</Badge>
                          ) : (
                            <Badge variant="outline">{t("ops.alerts.unacknowledged")}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-end">
                          {a.acknowledged_at ? null : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={acknowledge.isPending}
                              onClick={() => acknowledge.mutate(a.alert_key)}
                            >
                              {t("ops.alerts.acknowledge")}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4" />
                {t("ops.jobs.title")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.jobs.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{t("ops.jobs.empty")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("ops.jobs.job")}</TableHead>
                      <TableHead>{t("ops.jobs.status")}</TableHead>
                      <TableHead>{t("ops.jobs.rows")}</TableHead>
                      <TableHead>{t("ops.jobs.started")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data?.jobs.map((j) => (
                      <TableRow key={j.id}>
                        <TableCell className="font-mono text-xs">{j.job_name}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              j.status === "failed"
                                ? "destructive"
                                : j.status === "ok"
                                  ? "default"
                                  : "secondary"
                            }
                          >
                            {j.status}
                          </Badge>
                          {j.error ? (
                            <span className="ms-2 text-xs text-muted-foreground">{j.error}</span>
                          ) : null}
                        </TableCell>
                        <TableCell>{j.rows_affected}</TableCell>
                        <TableCell className="text-xs">{fmt(j.started_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("ops.events.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.events.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{t("ops.events.empty")}</p>
              ) : (
                <div className="space-y-2">
                  {data?.events.map((e) => (
                    <div key={e.id} className="rounded-md border p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={e.level === "error" ? "destructive" : "secondary"}>
                          {e.level}
                        </Badge>
                        <span className="font-mono">{e.event}</span>
                        {e.route ? <span className="text-muted-foreground">{e.route}</span> : null}
                        <span className="text-muted-foreground">{fmt(e.created_at)}</span>
                      </div>
                      {e.correlation_id ? (
                        <p className="mt-1 font-mono text-muted-foreground">
                          {t("ops.events.correlationId")}: {e.correlation_id}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
