import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Pagination } from "@/components/common/Pagination";
import { paginationMeta, usePagination } from "@/hooks/usePagination";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  SECURITY_CATEGORIES,
  acknowledgeSecurityAlert,
  listSecurityAudit,
  securityAuditSummary,
} from "@/lib/security-audit.functions";

export const Route = createFileRoute("/_authenticated/security-audit")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Security Audit Events | Passion International University" },
      {
        name: "description",
        content:
          "Denied media permission checks, refused realtime subscriptions and threshold alerts, with the actor, reason and timestamp behind each one.",
      },
      { property: "og:title", content: "Security Audit Events | Passion International University" },
      {
        property: "og:description",
        content:
          "Filter security denial events by user, reason and surface, with a metrics summary of daily volume.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SecurityAuditPage,
});

function categoryVariant(category: string | null) {
  if (category === "alert") return "destructive" as const;
  if (category === "media") return "secondary" as const;
  return "outline" as const;
}

function MetaSummary({ metadata }: { metadata: Record<string, unknown> }) {
  const entries = Object.entries(metadata ?? {}).filter(
    ([k, v]) => k !== "outcome" && k !== "reason" && v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {entries.map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
    </span>
  );
}

/** Ordered request-metadata fields shown first in the details drawer. */
const META_FIELDS: Array<{ key: string; labelKey: string }> = [
  { key: "ip", labelKey: "securityAudit.meta.ip" },
  { key: "userAgent", labelKey: "securityAudit.meta.userAgent" },
  { key: "requestId", labelKey: "securityAudit.meta.requestId" },
  { key: "referer", labelKey: "securityAudit.meta.referer" },
  { key: "channel", labelKey: "securityAudit.meta.channel" },
  { key: "table", labelKey: "securityAudit.meta.table" },
  { key: "bucket", labelKey: "securityAudit.meta.bucket" },
  { key: "path", labelKey: "securityAudit.meta.path" },
  { key: "operation", labelKey: "securityAudit.meta.operation" },
  { key: "rowIds", labelKey: "securityAudit.meta.rowIds" },
];

function metaValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.length === 0 ? "—" : value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function EventDetails({
  row,
  onClose,
  onAcknowledge,
  acknowledging,
}: {
  row: any | null;
  onClose: () => void;
  onAcknowledge: (alertId: string, note: string) => void;
  acknowledging: boolean;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState("");
  const metadata: Record<string, unknown> = row?.metadata ?? {};
  const known = new Set([...META_FIELDS.map((f) => f.key), "reason", "outcome"]);
  const extra = Object.entries(metadata).filter(([k]) => !known.has(k));

  return (
    <Sheet
      open={Boolean(row)}
      onOpenChange={(open) => {
        if (!open) {
          setNote("");
          onClose();
        }
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle className="break-words">{row.action}</SheetTitle>
              <SheetDescription>
                {new Date(row.created_at).toLocaleString()} · {row.actor_name ?? t("securityAudit.systemActor")}
              </SheetDescription>
            </SheetHeader>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">{t("securityAudit.reason")}</dt>
                <dd className="min-w-0 break-words font-medium">{row.reason ?? "—"}</dd>
                <dt className="text-muted-foreground">{t("securityAudit.entity")}</dt>
                <dd className="min-w-0 break-words">{row.entity ?? "—"}</dd>
                {META_FIELDS.filter((f) => f.key in metadata).map((f) => (
                  <div key={f.key} className="col-span-2 grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
                    <dt className="text-muted-foreground">{t(f.labelKey)}</dt>
                    <dd className="min-w-0 break-words font-mono text-xs">
                      {metaValue(metadata[f.key])}
                    </dd>
                  </div>
                ))}
                {extra.map(([k, v]) => (
                  <div key={k} className="col-span-2 grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
                    <dt className="text-muted-foreground break-words">{k}</dt>
                    <dd className="min-w-0 break-words font-mono text-xs">{metaValue(v)}</dd>
                  </div>
                ))}
              </div>
            </dl>

            {row.acknowledgeable ? (
              <>
                <Separator className="my-4" />
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">{t("securityAudit.review")}</h3>
                  {row.acknowledged_at ? (
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p>
                        {t("securityAudit.reviewedBy", {
                          name: row.acknowledged_by_name ?? row.acknowledged_by ?? "—",
                          when: new Date(row.acknowledged_at).toLocaleString(),
                        })}
                      </p>
                      {row.acknowledged_note ? (
                        <p className="break-words italic">{row.acknowledged_note}</p>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <Textarea
                        value={note}
                        maxLength={500}
                        placeholder={t("securityAudit.notePlaceholder")}
                        onChange={(e) => setNote(e.target.value)}
                      />
                      <Button
                        disabled={acknowledging}
                        onClick={() => onAcknowledge(row.id, note)}
                      >
                        {t("securityAudit.acknowledge")}
                      </Button>
                    </>
                  )}
                </div>
              </>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function SecurityAuditPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<any | null>(null);
  const { page, limit, setPage, setLimit, reset } = usePagination();
  const [user, setUser] = useState("");
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<"all" | (typeof SECURITY_CATEGORIES)[number]>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [applied, setApplied] = useState({ user: "", reason: "", from: "", to: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["security-audit", page, limit, category, applied],
    placeholderData: keepPreviousData,
    queryFn: () =>
      listSecurityAudit({
        data: {
          user: applied.user,
          reason: applied.reason,
          category,
          from: applied.from || null,
          to: applied.to || null,
          offset: (page - 1) * limit,
          limit,
        },
      }) as Promise<any>,
  });

  const { data: summary } = useQuery({
    queryKey: ["security-audit-summary"],
    queryFn: () => securityAuditSummary({ data: { days: 14 } }) as Promise<any>,
  });

  const ack = useMutation({
    mutationFn: (input: { alertId: string; note: string }) =>
      acknowledgeSecurityAlert({ data: input }) as Promise<any>,
    onSuccess: async (result) => {
      toast.success(
        result?.alreadyAcknowledged
          ? t("securityAudit.alreadyReviewed")
          : t("securityAudit.reviewSaved"),
      );
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: ["security-audit"] });
    },
    onError: () => toast.error(t("securityAudit.reviewFailed")),
  });

  const rows: any[] = data?.rows ?? [];
  const total: number = data?.total ?? 0;

  const chartConfig: ChartConfig = {
    media: { label: t("securityAudit.categories.media"), color: "hsl(var(--chart-1))" },
    realtime: { label: t("securityAudit.categories.realtime"), color: "hsl(var(--chart-2))" },
    alert: { label: t("securityAudit.categories.alert"), color: "hsl(var(--destructive))" },
  };

  function applyFilters() {
    setApplied({ user, reason, from, to });
    reset();
  }

  function clearFilters() {
    setUser("");
    setReason("");
    setCategory("all");
    setFrom("");
    setTo("");
    setApplied({ user: "", reason: "", from: "", to: "" });
    reset();
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("securityAudit.title")} description={t("securityAudit.body")} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("securityAudit.chartTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <ChartContainer config={chartConfig} className="h-[240px] w-full">
              <BarChart data={summary?.series ?? []}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="media" stackId="a" fill="var(--color-media)" radius={[0, 0, 2, 2]} />
                <Bar dataKey="realtime" stackId="a" fill="var(--color-realtime)" />
                <Bar dataKey="alert" stackId="a" fill="var(--color-alert)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("securityAudit.topReasons")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="secondary">
                {t("securityAudit.categories.media")}: {summary?.totals?.media ?? 0}
              </Badge>
              <Badge variant="outline">
                {t("securityAudit.categories.realtime")}: {summary?.totals?.realtime ?? 0}
              </Badge>
              <Badge variant="destructive">
                {t("securityAudit.categories.alert")}: {summary?.totals?.alerts ?? 0}
              </Badge>
            </div>
            {(summary?.topReasons ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("securityAudit.noReasons")}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {(summary?.topReasons ?? []).map((r: any) => (
                  <li key={r.reason} className="flex min-w-0 items-center justify-between gap-2">
                    <button
                      type="button"
                      className="truncate text-start underline-offset-2 hover:underline"
                      onClick={() => {
                        setReason(r.reason);
                        setApplied((a) => ({ ...a, reason: r.reason }));
                        reset();
                      }}
                    >
                      {r.reason}
                    </button>
                    <span className="tabular-nums text-muted-foreground">{r.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="w-full min-w-0 sm:w-56">
            <Label htmlFor="sa-user">{t("securityAudit.user")}</Label>
            <Input
              id="sa-user"
              value={user}
              maxLength={120}
              placeholder={t("securityAudit.userPlaceholder")}
              onChange={(e) => setUser(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0 sm:w-56">
            <Label htmlFor="sa-reason">{t("securityAudit.reason")}</Label>
            <Input
              id="sa-reason"
              value={reason}
              maxLength={64}
              placeholder={t("securityAudit.reasonPlaceholder")}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0 sm:w-48">
            <Label>{t("securityAudit.category")}</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v as typeof category);
                reset();
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                {SECURITY_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`securityAudit.categories.${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full min-w-0 sm:w-40">
            <Label htmlFor="sa-from">{t("securityAudit.from")}</Label>
            <Input id="sa-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="w-full min-w-0 sm:w-40">
            <Label htmlFor="sa-to">{t("securityAudit.to")}</Label>
            <Input id="sa-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button onClick={applyFilters}>{t("securityAudit.apply")}</Button>
            <Button variant="ghost" onClick={clearFilters}>
              {t("securityAudit.clear")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4">
              <ListSkeleton rows={6} columns={5} />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title={t("securityAudit.empty")}
                description={t("securityAudit.emptyBody")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("securityAudit.when")}</TableHead>
                    <TableHead>{t("securityAudit.user")}</TableHead>
                    <TableHead>{t("securityAudit.category")}</TableHead>
                    <TableHead>{t("securityAudit.reason")}</TableHead>
                    <TableHead>{t("securityAudit.details")}</TableHead>
                    <TableHead className="text-end">{t("securityAudit.review")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow
                      key={r.id}
                      className="cursor-pointer"
                      onClick={() => setSelected(r)}
                    >
                      <TableCell className="whitespace-nowrap text-sm">
                        {new Date(r.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-sm">{r.actor_name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={categoryVariant(r.category)}>
                          {r.category
                            ? t(`securityAudit.categories.${r.category}`, {
                                defaultValue: r.category,
                              })
                            : r.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{r.reason ?? "—"}</TableCell>
                      <TableCell className="max-w-[28rem] min-w-0">
                        <MetaSummary metadata={r.metadata} />
                      </TableCell>
                      <TableCell className="text-end whitespace-nowrap">
                        {r.acknowledgeable ? (
                          r.acknowledged_at ? (
                            <Badge variant="outline">{t("securityAudit.reviewed")}</Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelected(r);
                              }}
                            >
                              {t("securityAudit.acknowledge")}
                            </Button>
                          )
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <EventDetails
        row={selected}
        onClose={() => setSelected(null)}
        acknowledging={ack.isPending}
        onAcknowledge={(alertId, note) => ack.mutate({ alertId, note })}
      />

      <Pagination
        meta={paginationMeta(page, limit, total)}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />
    </div>
  );
}
