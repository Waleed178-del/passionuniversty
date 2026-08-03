import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCheck, Users } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocaleName } from "@/lib/sis";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { ABSENCE_THRESHOLD, type AttendanceStatus } from "@/lib/attendance-calc";
import {
  ROLL_CALL_STATUSES,
  attendanceStatusVariant,
  formatRate,
  rateToneClass,
} from "@/lib/attendance";
import {
  createClassSession,
  getOfferingAttendanceReport,
  getOfferingSessions,
  getRollCallSheet,
  getStudentAttendance,
  listMarkableOfferings,
  saveRollCall,
  toggleSessionCancelled,
} from "@/lib/attendance.functions";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Pagination } from "@/components/common/Pagination";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { PdfDownloadButton } from "@/components/common/PdfDownloadButton";
import { rosterPdfDocument } from "@/lib/pdf-docs.functions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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

export const Route = createFileRoute("/_authenticated/attendance")({
  head: () => ({
    meta: [
      { title: "Attendance — University Hub" },
      {
        name: "description",
        content: "Class session roll call, attendance rates and at-risk reporting.",
      },
      { property: "og:title", content: "Attendance — University Hub" },
      {
        property: "og:description",
        content: "Class session roll call, attendance rates and at-risk reporting.",
      },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AttendancePage,
});

function AttendancePage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canMark = hasAnyRole(["teacher", "staff", "super_admin", "registrar"]);

  return (
    <>
      <PageHeader title={t("attend.title")} description={t("attend.subtitle")} />
      {canMark ? <TeacherView /> : <StudentAttendanceView />}
    </>
  );
}

/* ------------------------------ Teacher view ------------------------------ */

function TeacherView() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [offeringId, setOfferingId] = useState("");

  const { data: offerings = [], isLoading } = useQuery({
    queryKey: ["markable-offerings"],
    queryFn: () => listMarkableOfferings() as Promise<any[]>,
  });

  useEffect(() => {
    if (!offeringId && offerings.length > 0) setOfferingId(offerings[0].id);
  }, [offerings, offeringId]);

  if (isLoading) return <ListSkeleton rows={5} columns={4} />;
  if (offerings.length === 0)
    return (
      <div className="mt-4">
        <EmptyState title={t("attend.noOfferings")} description={t("attend.noOfferingsBody")} />
      </div>
    );

  return (
    <div className="mt-4 space-y-4">
      <div className="w-full max-w-md">
        <Label>{t("attend.offering")}</Label>
        <Select value={offeringId} onValueChange={setOfferingId}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {offerings.map((o: any) => (
              <SelectItem key={o.id} value={o.id}>
                {o.courses?.code} — {pick(o.courses ?? {})} · {t("attend.section")}{" "}
                {o.section_number} · {pick(o.academic_terms ?? {})}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {offeringId ? (
        <Tabs defaultValue="sessions">
          <TabsList>
            <TabsTrigger value="sessions">{t("attend.sessions")}</TabsTrigger>
            <TabsTrigger value="report">{t("attend.report")}</TabsTrigger>
          </TabsList>
          <TabsContent value="sessions" className="mt-4">
            <SessionsPanel offeringId={offeringId} />
          </TabsContent>
          <TabsContent value="report" className="mt-4">
            <ReportPanel offeringId={offeringId} />
          </TabsContent>
        </Tabs>
      ) : null}
    </div>
  );
}

function SessionsPanel({ offeringId }: { offeringId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const { page, limit, setPage, setLimit } = usePagination(10);
  const [rollCallId, setRollCallId] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["offering-sessions", offeringId, page, limit],
    placeholderData: keepPreviousData,
    queryFn: () =>
      getOfferingSessions({ data: { offeringId, page, limit } }) as Promise<any>,
  });

  const toggle = useMutation({
    mutationFn: (sessionId: string) => toggleSessionCancelled({ data: { sessionId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["offering-sessions", offeringId] });
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const sessions: any[] = data?.sessions ?? [];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <NewSessionDialog offeringId={offeringId} />
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4">
              <ListSkeleton rows={5} columns={4} />
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("attend.noSessions")} description={t("attend.noSessionsBody")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attend.date")}</TableHead>
                  <TableHead>{t("attend.time")}</TableHead>
                  <TableHead>{t("attend.type")}</TableHead>
                  <TableHead>{t("attend.room")}</TableHead>
                  <TableHead>{t("attend.marked")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id} className={s.is_cancelled ? "opacity-60" : undefined}>
                    <TableCell className="font-medium">
                      {new Date(s.scheduled_date).toLocaleDateString()}
                      {s.is_cancelled ? (
                        <Badge variant="destructive" className="ms-2">
                          {t("attend.cancelled")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {String(s.start_time).slice(0, 5)}–{String(s.end_time).slice(0, 5)}
                    </TableCell>
                    <TableCell>{t(`attend.types.${s.session_type}`)}</TableCell>
                    <TableCell>{s.rooms ? pick(s.rooms) : "—"}</TableCell>
                    <TableCell>
                      {s.markedCount > 0 ? (
                        <Badge variant="secondary">{s.markedCount}</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="space-x-2 text-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRollCallId(s.id)}
                        disabled={s.is_cancelled}
                      >
                        <Users className="me-2 h-4 w-4" />
                        {t("attend.rollCall")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggle.mutate(s.id)}
                        disabled={toggle.isPending}
                      >
                        {s.is_cancelled ? t("attend.restore") : t("attend.cancel")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination
            meta={paginationMeta(page, limit, data?.total ?? 0)}
            onPageChange={setPage}
            onLimitChange={setLimit}
            isFetching={isFetching}
          />
        </CardContent>
      </Card>

      {rollCallId ? (
        <RollCallDialog
          sessionId={rollCallId}
          offeringId={offeringId}
          onClose={() => setRollCallId(null)}
        />
      ) : null}
    </div>
  );
}

function NewSessionDialog({ offeringId }: { offeringId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [sessionType, setSessionType] = useState("lecture");
  const [roomId, setRoomId] = useState("");

  const { data: rooms = [] } = useQuery({
    queryKey: ["attendance-rooms"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rooms")
        .select("id, code, name_ar, name_en")
        .eq("is_active", true)
        .order("code")
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: () =>
      createClassSession({
        data: {
          offeringId,
          scheduledDate,
          startTime,
          endTime,
          sessionType: sessionType as never,
          roomId: roomId || null,
        },
      }),
    onSuccess: () => {
      toast.success(t("attend.sessionCreated"));
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["offering-sessions", offeringId] });
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const invalidRange = endTime <= startTime;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <CalendarPlus className="me-2 h-4 w-4" />
          {t("attend.newSession")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("attend.newSession")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("attend.date")}</Label>
            <Input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("attend.startTime")}</Label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <Label>{t("attend.endTime")}</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          {invalidRange ? (
            <p className="text-sm text-destructive">{t("attend.invalidRange")}</p>
          ) : null}
          <div>
            <Label>{t("attend.type")}</Label>
            <Select value={sessionType} onValueChange={setSessionType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["lecture", "lab", "seminar", "tutorial", "exam"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`attend.types.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("attend.room")}</Label>
            <Select value={roomId} onValueChange={setRoomId}>
              <SelectTrigger>
                <SelectValue placeholder={t("attend.selectRoom")} />
              </SelectTrigger>
              <SelectContent>
                {rooms.map((r: any) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.code} — {pick(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={save.isPending || invalidRange}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RollCallDialog({
  sessionId,
  offeringId,
  onClose,
}: {
  sessionId: string;
  offeringId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["roll-call", sessionId],
    queryFn: () => getRollCallSheet({ data: { sessionId } }) as Promise<any>,
  });

  useEffect(() => {
    if (!data?.rows) return;
    const initial: Record<string, AttendanceStatus> = {};
    for (const r of data.rows as any[]) initial[r.studentId] = r.status as AttendanceStatus;
    setMarks(initial);
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      saveRollCall({
        data: {
          sessionId,
          entries: Object.entries(marks).map(([studentId, status]) => ({
            studentId,
            status,
          })),
        },
      }),
    onSuccess: () => {
      toast.success(t("attend.saved"));
      qc.invalidateQueries({ queryKey: ["offering-sessions", offeringId] });
      qc.invalidateQueries({ queryKey: ["offering-report", offeringId] });
      onClose();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const rows: any[] = data?.rows ?? [];
  const markAll = (status: AttendanceStatus) =>
    setMarks(Object.fromEntries(rows.map((r) => [r.studentId, status])));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("attend.rollCall")}</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end">
          <PdfDownloadButton
            label={t("attend.rosterPdf")}
            fetchPdf={() => rosterPdfDocument({ data: { sessionId } })}
          />
        </div>

        {isLoading ? (
          <ListSkeleton rows={6} columns={3} />
        ) : rows.length === 0 ? (
          <EmptyState title={t("attend.noRoster")} description={t("attend.noRosterBody")} />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {data?.session?.courses?.code} ·{" "}
                {new Date(data.session.scheduled_date).toLocaleDateString()}
              </p>
              <Button size="sm" variant="outline" onClick={() => markAll("present")}>
                <CheckCheck className="me-2 h-4 w-4" />
                {t("attend.markAllPresent")}
              </Button>
            </div>

            <div className="max-h-[50vh] overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("attend.student")}</TableHead>
                    <TableHead>{t("attend.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.studentId}>
                      <TableCell>
                        <div className="font-medium">
                          {r.profile ? pick(r.profile) : r.studentNumber}
                        </div>
                        <div className="text-xs text-muted-foreground">{r.studentNumber}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {ROLL_CALL_STATUSES.map((s) => (
                            <Button
                              key={s}
                              size="sm"
                              variant={marks[r.studentId] === s ? "default" : "outline"}
                              onClick={() =>
                                setMarks((prev) => ({ ...prev, [r.studentId]: s }))
                              }
                            >
                              {t(`attend.statuses.${s}`)}
                            </Button>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || rows.length === 0 || !data?.canMark}
          >
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReportPanel({ offeringId }: { offeringId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();

  const { data, isLoading } = useQuery({
    queryKey: ["offering-report", offeringId],
    queryFn: () => getOfferingAttendanceReport({ data: { offeringId } }) as Promise<any>,
  });

  if (isLoading) return <ListSkeleton rows={6} columns={5} />;
  const rows: any[] = data?.rows ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-sm">
        <Badge variant="secondary">
          {t("attend.sessionsHeld", { count: data?.sessionCount ?? 0 })}
        </Badge>
        {(data?.atRisk ?? 0) > 0 ? (
          <Badge variant="destructive">{t("attend.atRiskCount", { count: data.atRisk })}</Badge>
        ) : null}
      </div>

      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("attend.noRoster")} description="" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("attend.student")}</TableHead>
                  <TableHead>{t("attend.rate")}</TableHead>
                  <TableHead>{t("attend.statuses.present")}</TableHead>
                  <TableHead>{t("attend.statuses.late")}</TableHead>
                  <TableHead>{t("attend.statuses.absent")}</TableHead>
                  <TableHead>{t("attend.statuses.excused")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.studentId}>
                    <TableCell>
                      <div className="font-medium">
                        {r.profile ? pick(r.profile) : r.studentNumber}
                      </div>
                      <div className="text-xs text-muted-foreground">{r.studentNumber}</div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`font-semibold tabular-nums ${rateToneClass(
                          r.stats.attendanceRate,
                          r.stats.atRisk,
                        )}`}
                      >
                        {formatRate(r.stats.attendanceRate)}
                      </span>
                      {r.stats.atRisk ? (
                        <Badge variant="destructive" className="ms-2">
                          {t("attend.atRisk")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>{r.stats.present}</TableCell>
                    <TableCell>{r.stats.late}</TableCell>
                    <TableCell>{r.stats.absent}</TableCell>
                    <TableCell>{r.stats.excused}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------ Student view ------------------------------ */

export function StudentAttendanceView({ studentId }: { studentId?: string } = {}) {
  const { t } = useTranslation();
  const pick = useLocaleName();

  const { data, isLoading, error } = useQuery({
    queryKey: ["student-attendance", studentId ?? "me"],
    queryFn: () =>
      getStudentAttendance({ data: { studentId: studentId ?? null } }) as Promise<any>,
    retry: false,
  });

  if (isLoading) return <ListSkeleton rows={4} columns={3} />;
  if (error) return <EmptyState title={t("documents.noStudentRecord")} description="" />;

  const overall = data?.overall;
  const courses: any[] = data?.courses ?? [];
  const thresholdPct = Math.round((1 - ABSENCE_THRESHOLD) * 100);

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("attend.overall")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-baseline gap-3">
            <span
              className={`text-3xl font-bold tabular-nums ${rateToneClass(
                overall?.attendanceRate ?? 100,
                overall?.atRisk ?? false,
              )}`}
            >
              {formatRate(overall?.attendanceRate ?? 100)}
            </span>
            <span className="text-sm text-muted-foreground">
              {t("attend.ofSessions", { count: overall?.countable ?? 0 })}
            </span>
          </div>
          <Progress value={overall?.attendanceRate ?? 0} />
          {overall?.atRisk ? (
            <Alert variant="destructive">
              <AlertDescription>
                {t("attend.riskWarning", { threshold: thresholdPct })}
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("attend.byCourse")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {courses.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("attend.noRecords")} description={t("attend.noRecordsBody")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sis.course")}</TableHead>
                  <TableHead>{t("attend.rate")}</TableHead>
                  <TableHead>{t("attend.statuses.absent")}</TableHead>
                  <TableHead>{t("attend.sessions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courses.map((c) => (
                  <TableRow key={c.courseId}>
                    <TableCell>
                      {c.course?.code} — {pick(c.course ?? {})}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`font-semibold tabular-nums ${rateToneClass(
                          c.stats.attendanceRate,
                          c.stats.atRisk,
                        )}`}
                      >
                        {formatRate(c.stats.attendanceRate)}
                      </span>
                      {c.stats.atRisk ? (
                        <Badge variant="destructive" className="ms-2">
                          {t("attend.atRisk")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>{c.stats.absent}</TableCell>
                    <TableCell>{c.stats.total}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Status badge used by the student record tab. */
export function AttendanceStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <Badge variant={attendanceStatusVariant(status)}>
      {t(`attend.statuses.${status}`, { defaultValue: status })}
    </Badge>
  );
}
