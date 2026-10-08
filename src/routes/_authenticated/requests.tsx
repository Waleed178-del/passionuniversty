import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFormatDate } from "@/lib/format-date";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { requestSubmissionSchema, type RequestSubmissionValues } from "@/schemas/requests";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { AppBreadcrumbs } from "@/components/common/AppBreadcrumbs";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { FileUpload, FileLink } from "@/components/common/FileUpload";
import { DOCS_BUCKET } from "@/lib/storage";
import { LeaveScheduleTasks } from "@/components/requests/LeaveScheduleTasks";
import { StageTimeline } from "@/components/requests/StageTimeline";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  submitRequest,
  decideRequest,
  assignRequest,
  getRequestWorkflow,
  escalateOverdueRequests,
} from "@/lib/requests-workflow.functions";
import { canActOnStage, type StageDef } from "@/lib/requests-workflow.server";
import { DUE_SOON_MS, slaState } from "@/lib/sla";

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
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useLocaleName } from "@/lib/sis";
import { Plus, ShieldAlert } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/requests")({
  // `?new=<type>` opens the composer directly (dashboard quick action) and
  // preselects the request type when it names one.
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.request === "string" ? { request: search.request } : {}),
    ...(typeof search.new === "string" ? { new: search.new } : {}),
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: RequestsPage,
});

type RequestType = "document" | "grade_objection" | "grievance" | "scholarship" | "leave" | "other";
type RequestStatus = "open" | "in_review" | "approved" | "rejected" | "closed";

type RequestRow = {
  id: string;
  requester_id: string;
  student_id: string | null;
  assigned_to: string | null;
  due_at: string | null;
  escalated_at: string | null;
  type: RequestType;
  status: RequestStatus;
  current_stage: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type CourseRow = { id: string; code: string; title_ar: string; title_en: string };
type Assignee = {
  id: string;
  roles: string[];
  profile: {
    full_name_ar: string | null;
    full_name_en: string | null;
    email: string | null;
  } | null;
};

const REQUEST_TYPES: RequestType[] = [
  "document",
  "grade_objection",
  "grievance",
  "scholarship",
  "leave",
  "other",
];
/** Leave is staff self-service: hidden from anyone without a staff-ish role. */
const STAFF_REQUEST_TYPES: RequestType[] = ["leave"];
const LEAVE_ELIGIBLE_ROLES = [
  "teacher",
  "trainer",
  "staff",
  "registrar",
  "department_head",
  "dean",
  "super_admin",
];
const STATUSES: RequestStatus[] = ["open", "in_review", "approved", "rejected", "closed"];

function statusVariant(s: RequestStatus): "default" | "secondary" | "destructive" | "outline" {
  if (s === "approved") return "default";
  if (s === "rejected") return "destructive";
  if (s === "closed") return "secondary";
  if (s === "in_review") return "secondary";
  return "outline";
}

/** Everything the page needs about the configured chains and possible assignees. */
function useWorkflow() {
  const fetchWorkflow = useServerFn(getRequestWorkflow);
  return useQuery<{ roles: string[]; stageDefinitions: StageDef[]; assignees: Assignee[] }>({
    queryKey: ["request-workflow"],
    queryFn: () => fetchWorkflow({}) as Promise<any>,
    staleTime: 5 * 60 * 1000,
  });
}

function RequestsPage() {
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole([
    "staff",
    "super_admin",
    "registrar",
    "dean",
    "department_head",
    "teacher",
    "trainer",
  ]);
  return isStaff ? <StaffQueue /> : <StudentRequests />;
}

/* ------------------------------- student ------------------------------- */

function StudentRequests() {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { request: openId, new: newParam } = Route.useSearch();
  // `?new=<type>` deep link: composer opens immediately, no second click.
  const initialType =
    newParam && (REQUEST_TYPES as string[]).includes(newParam)
      ? (newParam as RequestType)
      : undefined;
  const [open, setOpen] = useState(!!newParam);
  const { page, limit, setPage, setLimit, from, to } = usePagination();
  // Same label source the staff queue uses; no second mapping table.
  const workflow = useWorkflow();
  const stageDefs = workflow.data?.stageDefinitions ?? [];
  const pickStage = useLocaleName();
  const stageLabel = (type: string, stageKey: string) => {
    const def = stageDefs.find((d) => d.request_type === type && d.stage_key === stageKey);
    return def ? pickStage({ name_ar: def.label_ar, name_en: def.label_en }) : stageKey;
  };

  const {
    data: pageData,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["my-requests", user?.id, page, limit],
    enabled: !!user,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("requests")
        .select("*", { count: "exact" })
        .eq("requester_id", user!.id)
        .order("created_at", { ascending: false })
        .range(from, to);
      if (error) throw error;
      return { rows: data as unknown as RequestRow[], total: count ?? 0 };
    },
  });
  const data = pageData?.rows ?? [];
  const meta = paginationMeta(page, limit, pageData?.total ?? 0);

  useRealtimeRefresh("my-requests", [
    { table: "requests", invalidate: [["my-requests"]] },
    { table: "request_history", invalidate: [["request-history"]] },
  ]);

  const selected = data.find((r) => r.id === openId) ?? null;
  const closeDetails = () =>
    navigate({ to: "/requests", search: { request: undefined, new: undefined }, replace: true });
  // Closing the composer also clears the deep-link param so a refresh or a
  // Back navigation doesn't reopen it.
  const setComposerOpen = (next: boolean) => {
    setOpen(next);
    if (!next && newParam) {
      navigate({ to: "/requests", search: { request: openId, new: undefined }, replace: true });
    }
  };

  return (
    <>
      <AppBreadcrumbs
        items={[{ label: t("nav.dashboard"), to: "/dashboard" }, { label: t("nav.requests") }]}
      />
      <PageHeader
        title={t("requests.myRequests")}
        actions={
          <Dialog open={open} onOpenChange={setComposerOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="me-2 h-4 w-4" />
                {t("requests.new")}
              </Button>
            </DialogTrigger>
            <NewRequestDialog initialType={initialType} onClose={() => setComposerOpen(false)} />
          </Dialog>
        }
      />
      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : data.length === 0 ? (
        <EmptyState title={t("requests.noRequests")} description="" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("requests.title")}</TableHead>
                  <TableHead>{t("requests.type")}</TableHead>
                  <TableHead>{t("requests.stage")}</TableHead>
                  <TableHead>{t("requests.status")}</TableHead>
                  <TableHead>{t("requests.createdAt")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.title}</TableCell>
                    <TableCell>{t(`requestType.${r.type}`)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {stageLabel(r.type, r.current_stage)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(r.status)}>
                        {t(`requestStatus.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(r.created_at)}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate({ to: "/requests", search: { request: r.id } })}
                      >
                        {t("requests.openDetails")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              meta={meta}
              onPageChange={setPage}
              onLimitChange={setLimit}
              isFetching={isFetching}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && closeDetails()}>
        {selected ? <RequestDetailsDialog request={selected} /> : null}
      </Dialog>
    </>
  );
}

function NewRequestDialog({
  initialType,
  onClose,
}: {
  initialType?: RequestType;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const pick = useLocaleName();
  const create = useServerFn(submitRequest);
  const workflow = useWorkflow();
  const roles = workflow.data?.roles ?? [];
  const canRequestLeave = LEAVE_ELIGIBLE_ROLES.some((r) => roles.includes(r));
  const availableTypes = REQUEST_TYPES.filter(
    (rt) => !STAFF_REQUEST_TYPES.includes(rt) || canRequestLeave,
  );

  const form = useForm<RequestSubmissionValues>({
    resolver: zodResolver(requestSubmissionSchema),
    defaultValues: {
      type: initialType ?? "document",
      title: "",
      description: "",
      courseId: "",
      attachmentUrl: "",
      leaveStart: "",
      leaveEnd: "",
    },
    mode: "onSubmit",
  });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = form;
  const type = watch("type");

  const { data: courses = [] } = useQuery({
    queryKey: ["courses-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title_ar, title_en")
        .order("code")
        .limit(500);
      if (error) throw error;
      return data as CourseRow[];
    },
  });

  const submit = useMutation({
    mutationFn: async (values: RequestSubmissionValues) => {
      const metadata: Record<string, unknown> = {};
      if (values.courseId) metadata.course_id = values.courseId;
      if (values.attachmentUrl) metadata.attachment_url = values.attachmentUrl;
      if (values.type === "leave") {
        metadata.leave_start = values.leaveStart;
        metadata.leave_end = values.leaveEnd;
        // On approval this opens one timetable task per affected class.
        metadata.schedule_impact = "none";
      }
      return create({
        data: {
          type: values.type,
          title: values.title,
          description: values.description || undefined,
          metadata,
        },
      });
    },
    onSuccess: () => {
      toast.success(t("requests.submitted"));
      qc.invalidateQueries({ queryKey: ["my-requests"] });
      onClose();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const err = (key: keyof RequestSubmissionValues) =>
    errors[key]?.message ? (
      <p className="mt-1 text-xs text-destructive">{t(String(errors[key]?.message))}</p>
    ) : null;

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("requests.new")}</DialogTitle>
      </DialogHeader>
      <form
        id="new-request-form"
        onSubmit={handleSubmit((values) => submit.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <div>
          <Label htmlFor="request-type">{t("requests.type")}</Label>
          <Select
            value={type}
            onValueChange={(v) => setValue("type", v as RequestType, { shouldValidate: true })}
          >
            <SelectTrigger id="request-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableTypes.map((rt) => (
                <SelectItem key={rt} value={rt}>
                  {t(`requestType.${rt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {err("type")}
        </div>
        <div>
          <Label htmlFor="request-title">{t("requests.title")}</Label>
          <Input id="request-title" maxLength={200} {...register("title")} />
          {err("title")}
        </div>
        <div>
          <Label htmlFor="request-description">{t("requests.description")}</Label>
          <Textarea id="request-description" rows={4} {...register("description")} />
          {err("description")}
        </div>
        {type === "leave" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="leave-start">{t("requests.leaveStart")}</Label>
              <Input id="leave-start" type="date" {...register("leaveStart")} />
              {err("leaveStart")}
            </div>
            <div>
              <Label htmlFor="leave-end">{t("requests.leaveEnd")}</Label>
              <Input id="leave-end" type="date" {...register("leaveEnd")} />
              {err("leaveEnd")}
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              {t("requests.leaveNotice")}
            </p>
          </div>
        )}
        {(type === "grade_objection" || type === "document") && (
          <div>
            <Label>{t("requests.relatedCourse")}</Label>
            <Select
              value={watch("courseId") || ""}
              onValueChange={(v) => setValue("courseId", v, { shouldValidate: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {pick(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("courseId")}
          </div>
        )}
        <div>
          <Label>{t("requests.attachmentUrl")}</Label>
          <FileUpload
            bucket={DOCS_BUCKET}
            folder={`${user?.id}/requests`}
            value={watch("attachmentUrl") || ""}
            onChange={(v) => setValue("attachmentUrl", v, { shouldValidate: true })}
            allowUrl={false}
          />
          {err("attachmentUrl")}
        </div>
      </form>
      <DialogFooter>
        <Button type="submit" form="new-request-form" disabled={submit.isPending}>
          {t("requests.submit")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/* -------------------------------- staff -------------------------------- */

function StaffQueue() {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { request: openId } = Route.useSearch();
  const pick = useLocaleName();
  const workflow = useWorkflow();
  const qc = useQueryClient();
  const runEscalation = useServerFn(escalateOverdueRequests);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">("all");
  const [typeFilter, setTypeFilter] = useState<RequestType | "all">("all");
  const [slaFilter, setSlaFilter] = useState<"all" | "due_soon" | "overdue">("all");

  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  const {
    data: pageData,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["requests-queue", statusFilter, typeFilter, slaFilter, page, limit],
    queryFn: async () => {
      let q = supabase
        .from("requests")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (typeFilter !== "all") q = q.eq("type", typeFilter);
      if (slaFilter !== "all") {
        const nowIso = new Date().toISOString();
        q =
          slaFilter === "overdue"
            ? q.not("due_at", "is", null).lt("due_at", nowIso)
            : q
                .not("due_at", "is", null)
                .gte("due_at", nowIso)
                .lte("due_at", new Date(Date.now() + DUE_SOON_MS).toISOString());
        // SLA states only exist for undecided requests; apply the open-status
        // filter only when the user hasn't already pinned one status.
        if (statusFilter === "all") q = q.in("status", ["open", "in_review"]);
      }
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data as unknown as RequestRow[], total: count ?? 0 };
    },
  });

  const escalate = useMutation({
    mutationFn: () => runEscalation({}) as Promise<{ escalated: number }>,
    onSuccess: (res) => {
      toast.success(t("requests.escalationDone", { count: res.escalated }));
      qc.invalidateQueries({ queryKey: ["requests-queue"] });
    },
    onError: () => toast.error(t("errors.routeBody")),
  });
  const data = pageData?.rows ?? [];
  const meta = paginationMeta(page, limit, pageData?.total ?? 0);

  useRealtimeRefresh("requests-queue", [
    { table: "requests", invalidate: [["requests-queue"]] },
    { table: "request_history", invalidate: [["request-history"]] },
  ]);

  const requesterIds = useMemo(() => Array.from(new Set(data.map((r) => r.requester_id))), [data]);

  const { data: profiles = [] } = useQuery({
    queryKey: ["requesters", requesterIds],
    enabled: requesterIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name_ar, full_name_en, email")
        .in("id", requesterIds);
      if (error) throw error;
      return data;
    },
  });

  const nameOf = (uid: string | null | undefined) => {
    if (!uid) return "—";
    const p = profiles.find((x: any) => x.id === uid);
    const a = workflow.data?.assignees.find((x) => x.id === uid);
    return (
      p?.full_name_ar ||
      p?.full_name_en ||
      p?.email ||
      (a?.profile ? pick(a.profile) : null) ||
      uid.slice(0, 8)
    );
  };

  const roles = workflow.data?.roles ?? [];
  const defs = workflow.data?.stageDefinitions ?? [];
  const nowMs = Date.now();

  const rows = data.filter((r) => {
    if (scope === "all") return true;
    if (r.assigned_to === user?.id) return true;
    const stage = defs.find((d) => d.request_type === r.type && d.stage_key === r.current_stage);
    return canActOnStage(roles, stage) && (r.status === "open" || r.status === "in_review");
  });

  const selected = data.find((r) => r.id === openId) ?? null;
  const closeDetails = () =>
    navigate({ to: "/requests", search: { request: undefined }, replace: true });

  return (
    <>
      <AppBreadcrumbs
        items={[{ label: t("nav.dashboard"), to: "/dashboard" }, { label: t("requests.queue") }]}
      />
      <PageHeader title={t("requests.queue")} />

      <Tabs value={scope} onValueChange={(v) => setScope(v as typeof scope)}>
        <TabsList>
          <TabsTrigger value="mine">{t("requests.actionable")}</TabsTrigger>
          <TabsTrigger value="all">{t("requests.allRequests")}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Label>{t("requests.status")}</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as typeof statusFilter);
              reset();
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">—</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`requestStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-48">
          <Label>{t("requests.type")}</Label>
          <Select
            value={typeFilter}
            onValueChange={(v) => {
              setTypeFilter(v as typeof typeFilter);
              reset();
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">—</SelectItem>
              {REQUEST_TYPES.map((rt) => (
                <SelectItem key={rt} value={rt}>
                  {t(`requestType.${rt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-48">
          <Label>{t("requests.sla")}</Label>
          <Select
            value={slaFilter}
            onValueChange={(v) => {
              setSlaFilter(v as typeof slaFilter);
              reset();
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">—</SelectItem>
              <SelectItem value="due_soon">{t("requests.slaDueSoon")}</SelectItem>
              <SelectItem value="overdue">{t("requests.slaOverdue")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          onClick={() => escalate.mutate()}
          disabled={escalate.isPending}
          className="gap-2"
        >
          <ShieldAlert className="h-4 w-4" />
          {escalate.isPending ? t("common.loading") : t("requests.escalateOverdue")}
        </Button>
      </div>

      {isLoading ? (
        <ListSkeleton rows={5} columns={6} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("requests.noRequests")} description="" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("requests.title")}</TableHead>
                  <TableHead>{t("requests.type")}</TableHead>
                  <TableHead>{t("requests.requester")}</TableHead>
                  <TableHead>{t("requests.stage")}</TableHead>
                  <TableHead>{t("requests.assignedTo")}</TableHead>
                  <TableHead>{t("requests.dueAt")}</TableHead>
                  <TableHead>{t("requests.status")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const def = defs.find(
                    (d) => d.request_type === r.type && d.stage_key === r.current_stage,
                  );
                  const overdue = r.due_at && new Date(r.due_at).getTime() < nowMs;
                  const sla = slaState(r.due_at, r.status, nowMs);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.title}</TableCell>
                      <TableCell>{t(`requestType.${r.type}`)}</TableCell>
                      <TableCell>{nameOf(r.requester_id)}</TableCell>
                      <TableCell className="text-sm">
                        {def
                          ? pick({ name_ar: def.label_ar, name_en: def.label_en })
                          : r.current_stage}
                      </TableCell>
                      <TableCell className="text-sm">{nameOf(r.assigned_to)}</TableCell>
                      <TableCell className={overdue ? "text-sm text-destructive" : "text-sm"}>
                        <div className="flex flex-col gap-1">
                          <span>
                            {formatDate(r.due_at)}
                            {overdue ? ` · ${t("requests.overdue")}` : ""}
                          </span>
                          {sla === "overdue" ? (
                            <Badge variant="destructive" className="w-fit gap-1">
                              <ShieldAlert className="h-3 w-3" />
                              {r.escalated_at
                                ? t("requests.slaEscalated")
                                : t("requests.slaOverdue")}
                            </Badge>
                          ) : sla === "due_soon" ? (
                            <Badge variant="secondary" className="w-fit">
                              {t("requests.slaDueSoon")}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(r.status)}>
                          {t(`requestStatus.${r.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate({ to: "/requests", search: { request: r.id } })}
                        >
                          {t("requests.openDetails")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination
              meta={meta}
              onPageChange={setPage}
              onLimitChange={setLimit}
              isFetching={isFetching}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && closeDetails()}>
        {selected ? <RequestDetailsDialog request={selected} /> : null}
      </Dialog>
    </>
  );
}

/* ------------------------------- details ------------------------------- */

function RequestDetailsDialog({ request }: { request: RequestRow }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const qc = useQueryClient();
  const pick = useLocaleName();
  const workflow = useWorkflow();
  const decide = useServerFn(decideRequest);
  const reassign = useServerFn(assignRequest);
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState<string>(request.assigned_to ?? "");

  const { data: history = [] } = useQuery({
    queryKey: ["request-history", request.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("request_history")
        .select("*")
        .eq("request_id", request.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as any[];
    },
  });

  const courseId = (request.metadata as { course_id?: string } | null)?.course_id;
  const attachment = (request.metadata as { attachment_url?: string } | null)?.attachment_url;
  const leave = request.metadata as { leave_start?: string; leave_end?: string } | null;

  const { data: course } = useQuery({
    queryKey: ["request-course", courseId],
    enabled: !!courseId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title_ar, title_en")
        .eq("id", courseId!)
        .maybeSingle();
      if (error) throw error;
      return data as CourseRow | null;
    },
  });

  const roles = workflow.data?.roles ?? [];
  const chain = (workflow.data?.stageDefinitions ?? []).filter(
    (d) => d.request_type === request.type,
  );
  const currentDef = chain.find((d) => d.stage_key === request.current_stage);
  const isFinal =
    request.status === "approved" || request.status === "rejected" || request.status === "closed";
  const canDecide = !isFinal && canActOnStage(roles, currentDef);
  const canAssign = ["registrar", "super_admin", "staff"].some((r) => roles.includes(r));
  const assignees = workflow.data?.assignees ?? [];

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["requests-queue"] });
    qc.invalidateQueries({ queryKey: ["my-requests"] });
    qc.invalidateQueries({ queryKey: ["request-history", request.id] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const act = useMutation({
    mutationFn: (decision: "approve" | "reject" | "return" | "comment") =>
      decide({ data: { requestId: request.id, decision, note: note || undefined } }),
    onSuccess: () => {
      toast.success(t("requests.statusUpdated"));
      setNote("");
      invalidate();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const assign = useMutation({
    mutationFn: () => reassign({ data: { requestId: request.id, assigneeId: assignee || null } }),
    onSuccess: () => {
      toast.success(t("requests.assigned"));
      invalidate();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const nameOf = (uid: string | null | undefined) => {
    if (!uid) return "—";
    const a = assignees.find((x) => x.id === uid);
    return a?.profile ? pick(a.profile) || a.profile.email || uid.slice(0, 8) : uid.slice(0, 8);
  };

  return (
    <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
      <DialogHeader>
        <AppBreadcrumbs
          className="mb-1"
          items={[{ label: t("nav.requests") }, { label: request.title }]}
        />
        <DialogTitle>{request.title}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">{t(`requestType.${request.type}`)}</Badge>
          <Badge variant={statusVariant(request.status)}>
            {t(`requestStatus.${request.status}`)}
          </Badge>
          {currentDef && (
            <Badge variant="secondary">
              {pick({ name_ar: currentDef.label_ar, name_en: currentDef.label_en })}
            </Badge>
          )}
          {request.due_at && (
            <span className="text-muted-foreground">
              {t("requests.dueAt")}: {formatDate(request.due_at)}
            </span>
          )}
        </div>

        {request.description && (
          <p className="whitespace-pre-wrap text-sm text-foreground">{request.description}</p>
        )}
        {course && (
          <div className="text-sm">
            <span className="font-medium">{t("sis.course")}: </span>
            {course.code} — {pick(course)}
          </div>
        )}
        {request.type === "leave" && leave?.leave_start && leave?.leave_end && (
          <div className="text-sm">
            <span className="font-medium">{t("requests.leavePeriod")}: </span>
            {formatDate(leave.leave_start)} — {formatDate(leave.leave_end)}
            <p className="mt-1 text-xs text-muted-foreground">{t("requests.leaveNotice")}</p>
          </div>
        )}
        {request.type === "leave" && (
          <LeaveScheduleTasks
            requestId={request.id}
            canResolve={[
              "registrar",
              "super_admin",
              "admin",
              "staff",
              "department_head",
              "dean",
            ].some((r) => roles.includes(r))}
            candidates={assignees
              .filter((a) => a.roles.some((r) => r === "teacher" || r === "trainer"))
              .map((a) => ({
                id: a.id,
                label: (a.profile ? pick(a.profile) : "") || a.profile?.email || a.id.slice(0, 8),
              }))}
          />
        )}
        {attachment && <FileLink value={attachment}>{t("requests.attachmentUrl")}</FileLink>}

        <StageTimeline
          chain={chain}
          currentStage={request.current_stage}
          status={request.status}
          history={history}
          nameOf={nameOf}
        />

        {(canDecide || canAssign) && (
          <div className="space-y-3 rounded-md border border-border p-3">
            {canAssign && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-56 flex-1">
                  <Label>{t("requests.assignedTo")}</Label>
                  <Select value={assignee} onValueChange={setAssignee}>
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {assignees.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {(a.profile ? pick(a.profile) : "") ||
                            a.profile?.email ||
                            a.id.slice(0, 8)}{" "}
                          · {a.roles.map((r) => t(`roles.${r}`)).join(", ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => assign.mutate()}
                  disabled={assign.isPending}
                >
                  {t("requests.assign")}
                </Button>
              </div>
            )}

            <div>
              <Label>{t("requests.note")}</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={2000}
              />
            </div>

            {canDecide ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => act.mutate("approve")} disabled={act.isPending}>
                  {currentDef?.is_terminal
                    ? t("requests.finalApprove")
                    : t("requests.approveAdvance")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => act.mutate("reject")}
                  disabled={act.isPending}
                >
                  {t("requests.reject")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => act.mutate("return")}
                  disabled={act.isPending}
                >
                  {t("requests.returnBack")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => act.mutate("comment")}
                  disabled={act.isPending}
                >
                  {t("requests.addNote")}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t("requests.notYourStage")}</p>
            )}
          </div>
        )}
      </div>
    </DialogContent>
  );
}
