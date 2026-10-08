import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { Pagination } from "@/components/common/Pagination";
import { paginationMeta, usePagination } from "@/hooks/usePagination";
import {
  AUDIT_ACTIONS,
  AUDIT_OUTCOMES,
  listAdmissionsAudit,
} from "@/lib/admissions-audit.functions";

export const Route = createFileRoute("/_authenticated/admissions-audit")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Admissions Audit Trail | Passion International University" },
      {
        name: "description",
        content:
          "Every admissions decision, conditional-offer response and interview-slot claim, with the actor, outcome and timestamp behind it.",
      },
      {
        property: "og:title",
        content: "Admissions Audit Trail | Passion International University",
      },
      {
        property: "og:description",
        content:
          "Filter admissions workflow audit entries by student, decision type, actor and time range.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdmissionsAuditPage,
});

function outcomeVariant(outcome: string | null) {
  if (outcome === "success") return "default" as const;
  if (outcome === "denied") return "destructive" as const;
  return "secondary" as const;
}

/** Compact render of the stored metadata; empty values are dropped. */
function MetaSummary({ metadata }: { metadata: Record<string, unknown> }) {
  const entries = Object.entries(metadata ?? {}).filter(
    ([k, v]) => k !== "outcome" && k !== "at" && v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {entries.map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
    </span>
  );
}

function AdmissionsAuditPage() {
  const { t } = useTranslation();
  const { page, limit, setPage, setLimit, reset } = usePagination();
  const [student, setStudent] = useState("");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState<"all" | (typeof AUDIT_ACTIONS)[number]>("all");
  const [outcome, setOutcome] = useState<"all" | (typeof AUDIT_OUTCOMES)[number]>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Applied on submit so typing does not fire a query per keystroke.
  const [applied, setApplied] = useState({ student: "", actor: "", from: "", to: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["admissions-audit", page, limit, action, outcome, applied],
    placeholderData: keepPreviousData,
    queryFn: () =>
      listAdmissionsAudit({
        data: {
          student: applied.student,
          actor: applied.actor,
          action,
          outcome,
          from: applied.from || null,
          to: applied.to || null,
          offset: (page - 1) * limit,
          limit,
        },
      }) as Promise<any>,
  });

  const rows: any[] = data?.rows ?? [];
  const total: number = data?.total ?? 0;

  function applyFilters() {
    setApplied({ student, actor, from, to });
    reset();
  }

  function clearFilters() {
    setStudent("");
    setActor("");
    setAction("all");
    setOutcome("all");
    setFrom("");
    setTo("");
    setApplied({ student: "", actor: "", from: "", to: "" });
    reset();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("admissionsAudit.title")}
        description={t("admissionsAudit.body")}
        actions={
          <Button variant="outline" asChild>
            <Link to="/admissions">
              <ArrowLeft className="me-2 h-4 w-4" />
              {t("admissionsAudit.backToAdmissions")}
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="w-full min-w-0 sm:w-56">
            <Label htmlFor="aa-student">{t("admissionsAudit.student")}</Label>
            <Input
              id="aa-student"
              value={student}
              maxLength={120}
              placeholder={t("admissionsAudit.studentPlaceholder")}
              onChange={(e) => setStudent(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0 sm:w-56">
            <Label htmlFor="aa-actor">{t("admissionsAudit.actor")}</Label>
            <Input
              id="aa-actor"
              value={actor}
              maxLength={120}
              placeholder={t("admissionsAudit.actorPlaceholder")}
              onChange={(e) => setActor(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0 sm:w-56">
            <Label>{t("admissionsAudit.action")}</Label>
            <Select
              value={action}
              onValueChange={(v) => {
                setAction(v as typeof action);
                reset();
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                {AUDIT_ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {t(`admissionsAudit.actions.${a}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full min-w-0 sm:w-40">
            <Label>{t("admissionsAudit.outcome")}</Label>
            <Select
              value={outcome}
              onValueChange={(v) => {
                setOutcome(v as typeof outcome);
                reset();
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                {AUDIT_OUTCOMES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {t(`admissionsAudit.outcomes.${o}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full min-w-0 sm:w-40">
            <Label htmlFor="aa-from">{t("admissionsAudit.from")}</Label>
            <Input
              id="aa-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0 sm:w-40">
            <Label htmlFor="aa-to">{t("admissionsAudit.to")}</Label>
            <Input id="aa-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button onClick={applyFilters}>{t("admissionsAudit.apply")}</Button>
            <Button variant="ghost" onClick={clearFilters}>
              {t("admissionsAudit.clear")}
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
                title={t("admissionsAudit.empty")}
                description={t("admissionsAudit.emptyBody")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("admissionsAudit.when")}</TableHead>
                    <TableHead>{t("admissionsAudit.actor")}</TableHead>
                    <TableHead>{t("admissionsAudit.action")}</TableHead>
                    <TableHead>{t("admissionsAudit.outcome")}</TableHead>
                    <TableHead>{t("admissionsAudit.entity")}</TableHead>
                    <TableHead>{t("admissionsAudit.details")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {new Date(r.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-sm">{r.actor_name ?? "—"}</TableCell>
                      <TableCell className="text-sm">
                        {t(`admissionsAudit.actions.${r.action}`, { defaultValue: r.action })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={outcomeVariant(r.outcome)}>
                          {r.outcome
                            ? t(`admissionsAudit.outcomes.${r.outcome}`, {
                                defaultValue: r.outcome,
                              })
                            : "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.entity_id ? r.entity_id.slice(0, 8) : "—"}
                      </TableCell>
                      <TableCell className="max-w-sm">
                        <MetaSummary metadata={r.metadata} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Pagination
        meta={paginationMeta(page, limit, total)}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />
    </div>
  );
}
