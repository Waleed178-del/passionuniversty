import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useDirection } from "@/hooks/useDirection";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { PageHeader } from "@/components/common/PageHeader";
import { AppBreadcrumbs } from "@/components/common/AppBreadcrumbs";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { EmptyState } from "@/components/common/EmptyState";
import { CardSkeleton, ListSkeleton } from "@/components/common/DataState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getStudentRecord } from "@/lib/student-record.functions";
import { useLocaleName } from "@/lib/sis";
import { StudentPasswordReset } from "@/components/admin/StudentPasswordReset";

export const Route = createFileRoute("/_authenticated/students/$studentId")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: StudentDetail,
});

const money = (v: unknown, currency = "SYP") =>
  v == null ? "—" : `${Number(v).toLocaleString()} ${currency}`;
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString() : "—");

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-bold text-foreground">{value}</div>
    </div>
  );
}

function StudentDetail() {
  const { studentId } = Route.useParams();
  const { t } = useTranslation();
  const { BackIcon } = useDirection();
  const pick = useLocaleName();
  const fetchRecord = useServerFn(getStudentRecord);

  const { data, isLoading, error } = useQuery<any>({
    queryKey: ["student-record", studentId],
    queryFn: () => fetchRecord({ data: { studentId } }) as Promise<any>,
    retry: false,
  });

  useRealtimeRefresh(`student-${studentId}`, [
    { table: "enrollments", invalidate: [["student-record", studentId]] },
    { table: "attendance_records", invalidate: [["student-record", studentId]] },
    { table: "requests", invalidate: [["student-record", studentId]] },
  ]);

  if (error) {
    return (
      <>
        <PageHeader title={t("nav.students")} />
        <EmptyState
          title={
            String((error as Error).message) === "forbidden"
              ? t("analytics.restricted")
              : t("sis.noResults")
          }
        />
      </>
    );
  }

  if (isLoading || !data) {
    return (
      <>
        <PageHeader title={t("nav.students")} />
        <CardSkeleton count={4} />
        <ListSkeleton rows={6} />
      </>
    );
  }

  const name = data.profile ? pick(data.profile) : data.student.student_number;

  return (
    <>
      <AppBreadcrumbs
        items={[
          { label: t("nav.dashboard"), to: "/dashboard" },
          { label: t("nav.students"), to: "/students" },
          { label: name || data.student.student_number },
        ]}
      />
      <PageHeader
        title={name || data.student.student_number}
        description={data.profile?.email ?? undefined}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/students">
              <BackIcon className="me-1 h-4 w-4" />
              {t("common.back")}
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t("sis.studentNumber")}
          value={<span className="font-mono">{data.student.student_number}</span>}
        />
        <Stat
          label={t("sis.program")}
          value={
            <span className="text-base">
              {data.student.programs ? pick(data.student.programs) : "—"}
            </span>
          }
        />
        <Stat
          label={t("dash.gpa")}
          value={
            data.academic.cumulative.gpa == null ? "—" : data.academic.cumulative.gpa.toFixed(2)
          }
        />
        <Stat label={t("dash.earnedCredits")} value={data.academic.cumulative.earnedCredits} />
      </div>

      <Tabs defaultValue="academic" className="w-full">
        <TabsList className="flex-wrap">
          <TabsTrigger value="academic">{t("studentDetail.academic")}</TabsTrigger>
          <TabsTrigger value="attendance">{t("dash.attendance")}</TabsTrigger>
          <TabsTrigger value="finance">{t("studentDetail.finance")}</TabsTrigger>
          <TabsTrigger value="requests">{t("nav.requests")}</TabsTrigger>
          <TabsTrigger value="profile">{t("nav.profile")}</TabsTrigger>
        </TabsList>

        {/* ---------------------------- academic ---------------------------- */}
        <TabsContent value="academic" className="space-y-4">
          {data.academic.terms.length === 0 ? (
            <EmptyState title={t("studentDetail.noEnrollments")} />
          ) : (
            data.academic.terms.map((termRow: any) => (
              <Card key={termRow.term.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 py-3">
                  <CardTitle className="text-base">{pick(termRow.term)}</CardTitle>
                  <div className="flex gap-2 text-xs">
                    <Badge variant="outline">
                      {t("dash.gpa")}: {termRow.termGpa == null ? "—" : termRow.termGpa.toFixed(2)}
                    </Badge>
                    <Badge variant="outline">
                      {t("sis.credits")}: {termRow.credits}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pb-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("sis.code")}</TableHead>
                        <TableHead>{t("sis.course")}</TableHead>
                        <TableHead>{t("sis.credits")}</TableHead>
                        <TableHead>{t("grading.total")}</TableHead>
                        <TableHead>{t("studentDetail.grade")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {termRow.enrollments.map((e: any) => (
                        <TableRow key={e.id}>
                          <TableCell className="font-mono text-sm">
                            {e.courses?.code ?? "—"}
                          </TableCell>
                          <TableCell>{e.courses ? pick(e.courses) : "—"}</TableCell>
                          <TableCell>{e.courses?.credits ?? "—"}</TableCell>
                          <TableCell>
                            {e.computed_total == null ? "—" : Number(e.computed_total).toFixed(1)}
                          </TableCell>
                          <TableCell>
                            {e.final_released ? (
                              <Badge>
                                {e.grade_code ?? e.grade_letter ?? Number(e.grade ?? 0).toFixed(1)}
                              </Badge>
                            ) : (
                              <Badge variant="outline">{t("dash.inProgress")}</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* --------------------------- attendance --------------------------- */}
        <TabsContent value="attendance" className="space-y-4">
          {data.attendance.breaches > 0 && (
            <p className="text-sm font-medium text-destructive">
              {t("dash.attendanceWarning", { count: data.attendance.breaches })}
            </p>
          )}
          {data.attendance.rows.length === 0 ? (
            <EmptyState title={t("studentDetail.noAttendance")} />
          ) : (
            <div className="rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("sis.course")}</TableHead>
                    <TableHead>{t("studentDetail.sessions")}</TableHead>
                    <TableHead>{t("studentDetail.attended")}</TableHead>
                    <TableHead>{t("studentDetail.absences")}</TableHead>
                    <TableHead>{t("studentDetail.absenceRate")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.attendance.rows.map((a: any) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        {a.courses?.code} — {a.courses ? pick(a.courses) : ""}
                      </TableCell>
                      <TableCell>{a.total_sessions}</TableCell>
                      <TableCell>{a.attended}</TableCell>
                      <TableCell>
                        {a.absences}
                        {a.late_count > 0 && (
                          <span className="ms-1 text-xs text-muted-foreground">
                            (+{a.late_count} {t("studentDetail.late")})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="w-40">
                        <div className={a.meets_threshold ? "" : "text-destructive"}>
                          {Math.round(Number(a.absence_rate) * 100)}%
                        </div>
                        <Progress
                          value={100 - Number(a.absence_rate) * 100}
                          className="mt-1 h-1.5"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* ----------------------------- finance ----------------------------- */}
        <TabsContent value="finance" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat
              label={t("dash.outstanding")}
              value={money(
                data.finance.balance?.outstanding_balance ?? 0,
                data.finance.balance?.currency,
              )}
            />
            <Stat
              label={t("studentDetail.paid")}
              value={money(data.finance.balance?.paid_amount ?? 0, data.finance.balance?.currency)}
            />
            <Stat
              label={t("studentDetail.credit")}
              value={money(
                data.finance.balance?.credit_amount ?? 0,
                data.finance.balance?.currency,
              )}
            />
          </div>

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base">{t("studentDetail.invoices")}</CardTitle>
            </CardHeader>
            <CardContent className="pb-4">
              {data.finance.invoices.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("dash.nothingHere")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("studentDetail.invoiceNumber")}</TableHead>
                      <TableHead>{t("sis.status")}</TableHead>
                      <TableHead>{t("studentDetail.total")}</TableHead>
                      <TableHead>{t("studentDetail.paid")}</TableHead>
                      <TableHead>{t("studentDetail.dueAt")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.finance.invoices.map((inv: any) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                        <TableCell>
                          <Badge variant={inv.status === "paid" ? "default" : "outline"}>
                            {inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{money(inv.total_amount, inv.currency)}</TableCell>
                        <TableCell>{money(inv.paid_amount, inv.currency)}</TableCell>
                        <TableCell>{date(inv.due_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base">{t("studentDetail.payments")}</CardTitle>
            </CardHeader>
            <CardContent className="pb-4">
              {data.finance.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("dash.nothingHere")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {data.finance.payments.map((p: any) => (
                    <li key={p.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        {money(p.amount, p.currency)} · {p.payment_method}
                      </span>
                      <span className="text-muted-foreground">
                        {date(p.payment_date)} · {p.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ----------------------------- requests ----------------------------- */}
        <TabsContent value="requests" className="space-y-4">
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base">{t("sis.applicationStatus")}</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 text-sm">
              {data.admission ? (
                <div className="space-y-1">
                  <div className="flex gap-2">
                    <Badge variant="outline">{t(`admissionStatus.${data.admission.status}`)}</Badge>
                    <span className="text-muted-foreground">
                      {date(data.admission.decision_date)}
                    </span>
                  </div>
                  {data.admission.notes && (
                    <p className="whitespace-pre-wrap">{data.admission.notes}</p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">{t("dash.nothingHere")}</p>
              )}
            </CardContent>
          </Card>

          {data.requests.length === 0 ? (
            <EmptyState title={t("requests.noRequests")} />
          ) : (
            <div className="rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("requests.title")}</TableHead>
                    <TableHead>{t("requests.type")}</TableHead>
                    <TableHead>{t("requests.stage")}</TableHead>
                    <TableHead>{t("requests.status")}</TableHead>
                    <TableHead>{t("requests.createdAt")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.requests.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Link
                          to="/requests"
                          search={{ request: r.id }}
                          className="text-primary hover:underline"
                        >
                          {r.title}
                        </Link>
                      </TableCell>
                      <TableCell>{t(`requestType.${r.type}`)}</TableCell>
                      <TableCell>{r.current_stage}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{t(`requestStatus.${r.status}`)}</Badge>
                      </TableCell>
                      <TableCell>{date(r.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* ------------------------------ profile ------------------------------ */}
        <TabsContent value="profile" className="space-y-4">
          <Card>
            <CardContent className="grid grid-cols-1 gap-4 py-4 text-sm sm:grid-cols-2">
              <Field label={t("sis.nameAr")} value={data.profile?.full_name_ar} />
              <Field label={t("sis.nameEn")} value={data.profile?.full_name_en} />
              <Field label={t("auth.email")} value={data.profile?.email} />
              <Field label={t("studentDetail.phone")} value={data.profile?.phone} />
              <Field label={t("sis.nationality")} value={data.student.nationality} />
              <Field label={t("studentDetail.stage")} value={data.student.academic_stage} />
              <Field label={t("studentDetail.enrolledAt")} value={date(data.student.enrolled_at)} />
              <Field
                label={t("sis.faculty")}
                value={
                  data.student.programs?.faculties ? pick(data.student.programs.faculties) : null
                }
              />
            </CardContent>
          </Card>

          <StudentPasswordReset
            studentId={studentId}
            name={name || data.student.student_number}
            email={data.profile?.email ?? null}
          />

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base">{t("nav.documents")}</CardTitle>
            </CardHeader>
            <CardContent className="pb-4">
              {data.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("dash.nothingHere")}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {data.documents.map((doc: any) => (
                    <li key={doc.id} className="flex justify-between gap-2">
                      <span className="truncate">{doc.title}</span>
                      <span className="text-xs text-muted-foreground">{date(doc.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-medium text-foreground">{value || "—"}</div>
    </div>
  );
}
