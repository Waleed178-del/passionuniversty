import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, Lock, Users, Activity } from "lucide-react";

import { getAttemptIntegrity, getProctoringOverview } from "@/lib/proctoring.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

const TITLE = "Proctoring Overview — University Hub";
const DESCRIPTION =
  "Cross-exam integrity monitor: every proctoring event, locked attempt and flagged student in one filterable view.";

export const Route = createFileRoute("/_authenticated/proctoring")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProctoringPage,
});

const PAGE_SIZE = 25;

function ProctoringPage() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const [examId, setExamId] = useState<string>("all");
  const [severity, setSeverity] = useState<string>("all");
  const [studentQuery, setStudentQuery] = useState("");
  const [page, setPage] = useState(1);
  const [openAttempt, setOpenAttempt] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      examId: examId === "all" ? null : examId,
      severity: severity === "all" ? null : (severity as "warning" | "violation"),
      page,
      pageSize: PAGE_SIZE,
    }),
    [examId, severity, page],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["proctoring", filters],
    queryFn: () => getProctoringOverview({ data: filters }),
  });

  const rows = useMemo(() => {
    const all = data?.rows ?? [];
    const q = studentQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        (r.studentNumber ?? "").toLowerCase().includes(q) ||
        (r.studentName ?? "").toLowerCase().includes(q),
    );
  }, [data?.rows, studentQuery]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  if (error) {
    return (
      <div className="p-6">
        <PageHeader title={t("proctoring.title")} description={t("proctoring.subtitle")} />
        <EmptyState title={t("common.noPermission")} description={t("proctoring.staffOnly")} />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <PageHeader title={t("proctoring.title")} description={t("proctoring.subtitle")} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          icon={<Activity className="h-4 w-4" />}
          label={t("proctoring.totalEvents")}
          value={data?.summary.totalEvents ?? 0}
        />
        <SummaryCard
          icon={<ShieldAlert className="h-4 w-4" />}
          label={t("proctoring.countedViolations")}
          value={data?.summary.countedViolations ?? 0}
        />
        <SummaryCard
          icon={<Lock className="h-4 w-4" />}
          label={t("proctoring.lockedAttempts")}
          value={data?.summary.lockedAttempts ?? 0}
        />
        <SummaryCard
          icon={<Users className="h-4 w-4" />}
          label={t("proctoring.flaggedStudents")}
          value={data?.summary.flaggedStudents ?? 0}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("proctoring.filters")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>{t("proctoring.exam")}</Label>
            <Select
              value={examId}
              onValueChange={(v) => {
                setExamId(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("proctoring.allExams")}</SelectItem>
                {(data?.exams ?? []).map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.courseCode ? `${e.courseCode} — ` : ""}
                    {isAr ? e.titleAr : (e.titleEn ?? e.titleAr)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("proctoring.severity")}</Label>
            <Select
              value={severity}
              onValueChange={(v) => {
                setSeverity(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("proctoring.allSeverities")}</SelectItem>
                <SelectItem value="violation">{t("proctoring.violation")}</SelectItem>
                <SelectItem value="warning">{t("proctoring.warning")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("proctoring.student")}</Label>
            <Input
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder={t("proctoring.studentPlaceholder")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("proctoring.events")}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <ListSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("proctoring.noEvents")}
              description={t("proctoring.noEventsHint")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("proctoring.when")}</TableHead>
                    <TableHead>{t("proctoring.student")}</TableHead>
                    <TableHead>{t("proctoring.exam")}</TableHead>
                    <TableHead>{t("proctoring.kind")}</TableHead>
                    <TableHead>{t("proctoring.severity")}</TableHead>
                    <TableHead>{t("proctoring.attemptState")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(r.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{r.studentName ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.studentNumber ?? "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.courseCode ? `${r.courseCode} — ` : ""}
                        {isAr ? r.examTitleAr : (r.examTitleEn ?? r.examTitleAr)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {t(`proctoring.kinds.${r.kind}`, { defaultValue: r.kind })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={r.severity === "violation" ? "destructive" : "secondary"}>
                          {t(`proctoring.${r.severity}`, { defaultValue: r.severity })}
                        </Badge>
                      </TableCell>
                      <TableCell className="space-x-1 whitespace-nowrap">
                        <Badge variant="outline">
                          {r.violationCount}/{r.threshold}
                        </Badge>
                        {r.attemptLocked && (
                          <Badge variant="destructive">{t("proctoring.locked")}</Badge>
                        )}
                        {r.attemptVoided && (
                          <Badge variant="secondary">{t("proctoring.voided")}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setOpenAttempt(r.attemptId)}
                        >
                          {t("proctoring.viewAttempt")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {t("proctoring.pageOf", { page, total: totalPages })}
            </span>
            <div className="space-x-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("common.previous")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("common.next")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="text-sm text-muted-foreground">
        <Link to="/exams" className="underline">
          {t("proctoring.goToExams")}
        </Link>
      </div>

      <AttemptDialog attemptId={openAttempt} onClose={() => setOpenAttempt(null)} />
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-md bg-muted p-2 text-muted-foreground">{icon}</div>
        <div>
          <div className="text-2xl font-semibold">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function AttemptDialog({ attemptId, onClose }: { attemptId: string | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const { data, isLoading } = useQuery({
    queryKey: ["proctoring-attempt", attemptId],
    queryFn: () => getAttemptIntegrity({ data: { attemptId: attemptId! } }),
    enabled: !!attemptId,
  });

  return (
    <Dialog open={!!attemptId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("proctoring.attemptDetail")}</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <ListSkeleton />
        ) : (
          <div className="space-y-4">
            <div className="space-y-1 text-sm">
              <div className="font-medium">
                {data.exam?.courses?.code ? `${data.exam.courses.code} — ` : ""}
                {isAr ? data.exam?.title_ar : (data.exam?.title_en ?? data.exam?.title_ar)}
              </div>
              <div className="text-muted-foreground">
                {t("proctoring.started")}: {new Date(data.attempt.started_at).toLocaleString()}
              </div>
              <div className="text-muted-foreground">
                {t("proctoring.submitted")}:{" "}
                {data.attempt.submitted_at
                  ? new Date(data.attempt.submitted_at).toLocaleString()
                  : "—"}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Badge variant="outline">
                  {data.attempt.violation_count}/{data.exam?.violation_threshold ?? 3}
                </Badge>
                {data.attempt.locked && (
                  <Badge variant="destructive">
                    {t("proctoring.locked")}
                    {data.attempt.locked_reason ? `: ${data.attempt.locked_reason}` : ""}
                  </Badge>
                )}
                {data.attempt.voided && <Badge variant="secondary">{t("proctoring.voided")}</Badge>}
                {data.attempt.mfa_verified && (
                  <Badge variant="secondary">{t("proctoring.mfaVerified")}</Badge>
                )}
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("proctoring.when")}</TableHead>
                    <TableHead>{t("proctoring.kind")}</TableHead>
                    <TableHead>{t("proctoring.severity")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.events.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-sm text-muted-foreground">
                        {t("proctoring.noEvents")}
                      </TableCell>
                    </TableRow>
                  )}
                  {data.events.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {new Date(e.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-sm">
                        {t(`proctoring.kinds.${e.kind}`, { defaultValue: e.kind })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={e.severity === "violation" ? "destructive" : "secondary"}>
                          {t(`proctoring.${e.severity}`, { defaultValue: e.severity })}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
