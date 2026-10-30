import { TableSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useLocaleName } from "@/lib/sis";
import { useServerFn } from "@tanstack/react-start";
import { decideAdmission } from "@/lib/admissions-workflow.functions";
import { ApplicantInterviews } from "@/components/admissions/ApplicantInterviews";
import { AdmissionWizard } from "@/components/admissions/AdmissionWizard";
import { InterviewAdmin } from "@/components/admissions/InterviewAdmin";
import { AdmissionsCrm } from "@/components/admissions/AdmissionsCrm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/admissions")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdmissionsPage,
});

type AdmissionStatus =
  "submitted" | "under_review" | "conditional_accept" | "final_accept" | "rejected";
type Program = { id: string; name_ar: string; name_en: string };
type Student = {
  id: string;
  user_id: string;
  student_number: string;
  program_id: string | null;
  admission_status: AdmissionStatus;
  nationality: string | null;
};
type Admission = {
  id: string;
  student_id: string;
  status: AdmissionStatus;
  notes: string | null;
  created_at: string;
  decision_date: string | null;
  decision: "admit" | "reject" | "conditional" | null;
  conditions: string | null;
  decision_reason: string | null;
  offer_response: "accepted" | "declined" | null;
};

function statusVariant(s: AdmissionStatus): "default" | "secondary" | "destructive" | "outline" {
  if (s === "final_accept") return "default";
  if (s === "rejected") return "destructive";
  if (s === "conditional_accept") return "secondary";
  return "outline";
}

function AdmissionsPage() {
  const { t } = useTranslation();
  const { user, hasAnyRole } = useAuth();
  // The admissions desk sees the CRM triage board; other staff keep the
  // interview scheduling surface only.
  const isOfficer = hasAnyRole(["super_admin", "admin", "registrar", "student_affairs", "staff"]);

  // Every reviewer gets both surfaces: the CRM triage board covers account-free
  // leads, while the review list below keeps the document/decision workflow for
  // applications that already have a student record.
  if (isOfficer) {
    return (
      <Tabs defaultValue="crm" className="space-y-4">
        <TabsList>
          <TabsTrigger value="crm">{t("admissions.tabs.form", "طلبات الاستمارة")}</TabsTrigger>
          <TabsTrigger value="accounts">
            {t("admissions.tabs.accounts", "طلبات من حسابات")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="crm">
          <AdmissionsCrm />
        </TabsContent>
        <TabsContent value="accounts">
          <StaffReview />
        </TabsContent>
      </Tabs>
    );
  }
  return <StudentApply userId={user!.id} />;
}

function StudentApply({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();

  const { data: student, isLoading } = useQuery({
    queryKey: ["my-student", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      return data as Student | null;
    },
  });

  const { data: programs = [] } = useQuery({
    queryKey: ["programs-lite"],
    queryFn: async () =>
      (await supabase.from("programs").select("id,name_ar,name_en").order("name_en"))
        .data as Program[],
  });

  const { data: admission } = useQuery({
    queryKey: ["my-admission", student?.id],
    enabled: !!student?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("admissions")
        .select("*")
        .eq("student_id", student!.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as Admission | null;
    },
  });

  if (isLoading) return <PageHeader title={t("nav.admissions")} />;

  if (student) {
    return (
      <>
        <PageHeader title={t("sis.yourApplication")} description={t("sis.applicationStatus")} />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("sis.studentNumber")}: <span className="font-mono">{student.student_number}</span>
              <Badge variant={statusVariant(student.admission_status)}>
                {t(`admissionStatus.${student.admission_status}`)}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              {t("sis.program")}:{" "}
              {student.program_id
                ? programs.find((p) => p.id === student.program_id)
                  ? pick(programs.find((p) => p.id === student.program_id)!)
                  : "—"
                : "—"}
            </div>
            {student.nationality && (
              <div>
                {t("sis.nationality")}: {student.nationality}
              </div>
            )}
            {admission?.notes && (
              <div>
                {t("sis.notes")}: {admission.notes}
              </div>
            )}
          </CardContent>
        </Card>
        <ApplicantInterviews
          admissionId={admission?.id ?? null}
          decision={admission?.decision ?? null}
          conditions={admission?.conditions ?? null}
          offerResponse={admission?.offer_response ?? null}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t("sis.applyTitle")} description={t("sis.applyIntro")} />
      <AdmissionWizard userId={userId} />
    </>
  );
}

function StaffReview() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<AdmissionStatus | "all">("submitted");
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  const {
    data: pageData,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["admissions", filter, page, limit],
    queryFn: async () => {
      let q = supabase
        .from("admissions")
        .select(
          "*, students!inner(id,student_number,nationality,program_id,user_id,admission_status)",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);
      if (filter !== "all") q = q.eq("status", filter);
      const { data, error, count } = await q;
      if (error) throw error;
      const rows = (data ?? []) as unknown as (Admission & { students: Student })[];
      // profiles sits behind auth.users, so PostgREST cannot join it from
      // admissions — fetch the names for this page's user ids in one query.
      const userIds = [...new Set(rows.map((r) => r.students.user_id))];
      const nameByUserId = new Map<string, string>();
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name_en, full_name_ar")
          .in("id", userIds);
        for (const p of profs ?? []) {
          nameByUserId.set(p.id, pick({ name_en: p.full_name_en, name_ar: p.full_name_ar }));
        }
      }
      return { rows, total: count ?? 0, nameByUserId };
    },
  });
  const data = pageData?.rows ?? [];
  const meta = paginationMeta(page, limit, pageData?.total ?? 0);

  const decideFn = useServerFn(decideAdmission);
  const [decideFor, setDecideFor] = useState<(Admission & { students: Student }) | null>(null);
  const [decision, setDecision] = useState<"admit" | "reject" | "conditional">("admit");
  const [conditions, setConditions] = useState("");
  const [reason, setReason] = useState("");

  const markReviewing = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("admissions")
        .update({ status: "under_review" as const })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admissions"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const decide = useMutation({
    mutationFn: () =>
      decideFn({
        data: {
          admissionId: decideFor!.id,
          decision,
          conditions: decision === "conditional" ? conditions || null : null,
          reason: reason || null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admissions"] });
      setDecideFor(null);
      setConditions("");
      setReason("");
      toast.success(t("admissions.decisionRecorded"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title={t("nav.admissions")}
        actions={
          <Select
            value={filter}
            onValueChange={(v) => {
              setFilter(v as AdmissionStatus | "all");
              reset();
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("sis.status")}</SelectItem>
              {(
                [
                  "submitted",
                  "under_review",
                  "conditional_accept",
                  "final_accept",
                  "rejected",
                ] as const
              ).map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`admissionStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.studentName", { defaultValue: "Student" })}</TableHead>
              <TableHead>{t("sis.studentNumber")}</TableHead>
              <TableHead>{t("sis.status")}</TableHead>
              <TableHead>{t("sis.nationality")}</TableHead>
              <TableHead>{t("sis.created")}</TableHead>
              <TableHead>{t("sis.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton columns={6} />
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-sm font-medium">
                    {pageData?.nameByUserId.get(a.students.user_id) || "—"}
                  </TableCell>
                  <TableCell className="font-mono text-sm">{a.students.student_number}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(a.status)}>
                      {t(`admissionStatus.${a.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{a.students.nationality ?? "—"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => markReviewing.mutate(a.id)}
                      >
                        {t("sis.review")}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setDecideFor(a);
                          setDecision("admit");
                          setConditions(a.conditions ?? "");
                          setReason(a.decision_reason ?? "");
                        }}
                      >
                        {t("admissions.decide")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination
          meta={meta}
          onPageChange={setPage}
          onLimitChange={setLimit}
          isFetching={isFetching}
        />
      </div>

      <InterviewAdmin />

      <Dialog open={!!decideFor} onOpenChange={(v) => !v && setDecideFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("admissions.decide")} — {decideFor?.students.student_number}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("admissions.decisionLabel")}</Label>
              <Select value={decision} onValueChange={(v) => setDecision(v as typeof decision)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admit">{t("admissions.decisionAdmit")}</SelectItem>
                  <SelectItem value="conditional">{t("admissions.decisionConditional")}</SelectItem>
                  <SelectItem value="reject">{t("admissions.decisionReject")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {decision === "conditional" ? (
              <div>
                <Label>{t("admissions.conditions")}</Label>
                <Textarea
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  rows={3}
                />
              </div>
            ) : null}
            <div>
              <Label>{t("admissions.reason")}</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={decide.isPending || (decision === "conditional" && !conditions.trim())}
              onClick={() => decide.mutate()}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
