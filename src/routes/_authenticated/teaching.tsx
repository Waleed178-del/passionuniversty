/**
 * Teacher self-service.
 *
 * Read-only teaching load (assigned sections, contact hours, enrolled counts)
 * plus leave filing through the existing request workflow. Leave is recorded
 * only: an approved leave does not cancel or reassign scheduled sessions, and
 * the page says so, so nobody assumes the timetable reacted.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarOff, GraduationCap, Info, Plus, Users } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getTeachingLoad, listMyLeaveRequests, submitLeaveRequest } from "@/lib/teaching.functions";

export const Route = createFileRoute("/_authenticated/teaching")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Teaching Load & Leave | Passion International University" },
      {
        name: "description",
        content:
          "Teacher self-service: assigned sections, weekly contact hours, enrolled student counts and leave requests.",
      },
      { property: "og:title", content: "Teaching Load & Leave | Passion International University" },
      {
        property: "og:description",
        content: "Assigned sections, contact hours and leave filing for teaching staff.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeachingPage,
});

type LeaveDraft = {
  kind: "annual" | "sick" | "unpaid" | "conference" | "other";
  startDate: string;
  endDate: string;
  reason: string;
};

const EMPTY_LEAVE: LeaveDraft = { kind: "annual", startDate: "", endDate: "", reason: "" };

const LEAVE_KINDS = ["annual", "sick", "unpaid", "conference", "other"] as const;

function hours(minutes: number, suffix: string): string {
  return `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)} ${suffix}`;
}

function TeachingPage() {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language.startsWith("ar");
  const queryClient = useQueryClient();

  const loadFn = useServerFn(getTeachingLoad);
  const leavesFn = useServerFn(listMyLeaveRequests);
  const submitFn = useServerFn(submitLeaveRequest);

  const load = useQuery({ queryKey: ["teaching", "load"], queryFn: () => loadFn() });
  const leaves = useQuery({ queryKey: ["teaching", "leaves"], queryFn: () => leavesFn() });

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<LeaveDraft>(EMPTY_LEAVE);

  const submit = useMutation({
    mutationFn: (values: LeaveDraft) => submitFn({ data: values }),
    onSuccess: () => {
      toast.success(t("teach.leaveFiled"));
      setOpen(false);
      setDraft(EMPTY_LEAVE);
      void queryClient.invalidateQueries({ queryKey: ["teaching", "leaves"] });
    },
    onError: () => toast.error(t("teach.leaveFailed")),
  });

  const totals = load.data?.totals;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("teach.title")}
        description={t("teach.subtitle")}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="me-2 h-4 w-4" />
            {t("teach.newLeave")}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label={t("teach.totalCourses")}
          value={String(totals?.courses ?? 0)}
          icon={GraduationCap}
        />
        <SummaryCard
          label={t("teach.totalStudents")}
          value={String(totals?.students ?? 0)}
          icon={Users}
        />
        <SummaryCard
          label={t("teach.totalCredits")}
          value={String(totals?.credits ?? 0)}
          icon={GraduationCap}
        />
        <SummaryCard
          label={t("teach.weeklyHours")}
          value={hours(totals?.weeklyMinutes ?? 0, t("teach.hoursSuffix"))}
          icon={CalendarOff}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("teach.myLoad")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {load.isLoading ? (
            <ListSkeleton rows={4} />
          ) : (load.data?.rows.length ?? 0) === 0 ? (
            <EmptyState title={t("teach.noLoad")} description={t("teach.noLoadBody")} />
          ) : (
            load.data!.rows.map((row) => (
              <div
                key={`${row.courseId}:${row.termId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {row.code ? `${row.code} — ` : ""}
                    {(isArabic ? row.titleAr : row.titleEn) ?? row.titleAr ?? row.titleEn ?? "—"}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {(isArabic ? row.termNameAr : row.termNameEn) ?? "—"}
                    {row.sectionNumber ? ` · ${t("teach.section")} ${row.sectionNumber}` : ""}
                    {row.credits ? ` · ${row.credits} ${t("teach.creditsSuffix")}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">
                    {row.enrolledCount}
                    {row.capacity ? `/${row.capacity}` : ""} {t("teach.enrolled")}
                  </Badge>
                  <Badge variant="outline">
                    {row.sessionsPerWeek} {t("teach.sessionsPerWeek")}
                  </Badge>
                  <Badge variant="outline">
                    {hours(row.weeklyMinutes, t("teach.hoursSuffix"))}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("teach.myLeave")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            {t("teach.leaveNotice")}
          </p>
          {leaves.isLoading ? (
            <ListSkeleton rows={3} />
          ) : (leaves.data?.length ?? 0) === 0 ? (
            <EmptyState title={t("teach.noLeave")} description={t("teach.noLeaveBody")} />
          ) : (
            leaves.data!.map((row: any) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.title}</p>
                  <p className="text-muted-foreground text-sm">
                    {new Date(row.created_at).toLocaleDateString(i18n.language)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {String(
                      t(`teach.stage.${row.current_stage}`, { defaultValue: row.current_stage }),
                    )}
                  </Badge>
                  <Badge variant={row.status === "approved" ? "default" : "secondary"}>
                    {String(t(`requests.status.${row.status}`, { defaultValue: row.status }))}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("teach.newLeave")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("teach.leaveKind")}</Label>
              <Select
                value={draft.kind}
                onValueChange={(value) => setDraft({ ...draft, kind: value as LeaveDraft["kind"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAVE_KINDS.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {t(`teach.kind.${kind}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("teach.from")}</Label>
                <Input
                  type="date"
                  value={draft.startDate}
                  onChange={(event) => setDraft({ ...draft, startDate: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("teach.to")}</Label>
                <Input
                  type="date"
                  value={draft.endDate}
                  onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("teach.reason")}</Label>
              <Textarea
                rows={4}
                value={draft.reason}
                onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={
                submit.isPending ||
                !draft.startDate ||
                !draft.endDate ||
                draft.reason.trim().length < 3
              }
              onClick={() => submit.mutate(draft)}
            >
              {t("teach.fileLeave")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Users;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className="bg-muted text-muted-foreground rounded-md p-2">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="text-muted-foreground block text-sm">{label}</span>
          <span className="block text-lg font-semibold">{value}</span>
        </span>
      </CardContent>
    </Card>
  );
}
