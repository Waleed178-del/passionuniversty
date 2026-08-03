import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { FileUpload, FileLink } from "@/components/common/FileUpload";
import { DOCS_BUCKET } from "@/lib/storage";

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
import { Plus } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/requests")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: RequestsPage,
});

type RequestType =
  | "document"
  | "grade_objection"
  | "grievance"
  | "scholarship"
  | "other";
type RequestStatus = "open" | "in_review" | "approved" | "rejected" | "closed";

type RequestRow = {
  id: string;
  requester_id: string;
  type: RequestType;
  status: RequestStatus;
  current_stage: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type CourseRow = { id: string; code: string; title_ar: string; title_en: string };

const REQUEST_TYPES: RequestType[] = [
  "document",
  "grade_objection",
  "grievance",
  "scholarship",
  "other",
];
const STATUSES: RequestStatus[] = [
  "open",
  "in_review",
  "approved",
  "rejected",
  "closed",
];

function statusVariant(s: RequestStatus): "default" | "secondary" | "destructive" | "outline" {
  if (s === "approved") return "default";
  if (s === "rejected") return "destructive";
  if (s === "closed") return "secondary";
  if (s === "in_review") return "secondary";
  return "outline";
}

function RequestsPage() {
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole(["staff", "super_admin"]);
  return isStaff ? <StaffQueue /> : <StudentRequests />;
}

/* -------------------- Student -------------------- */

function StudentRequests() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<RequestRow | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["my-requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("requests")
        .select("*")
        .eq("requester_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as RequestRow[];
    },
  });

  return (
    <>
      <PageHeader
        title={t("requests.myRequests")}
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="me-2 h-4 w-4" />
                {t("requests.new")}
              </Button>
            </DialogTrigger>
            <NewRequestDialog onClose={() => setOpen(false)} />
          </Dialog>
        }
      />
      {isLoading ? null : data.length === 0 ? (
        <EmptyState title={t("requests.noRequests")} description="" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("requests.title")}</TableHead>
                  <TableHead>{t("requests.type")}</TableHead>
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
                    <TableCell>
                      <Badge variant={statusVariant(r.status)}>
                        {t(`requestStatus.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(r.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelected(r)}
                      >
                        {t("requests.openDetails")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected ? (
          <RequestDetailsDialog request={selected} canManage={false} />
        ) : null}
      </Dialog>
    </>
  );
}

function NewRequestDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const pick = useLocaleName();

  const [type, setType] = useState<RequestType>("document");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [courseId, setCourseId] = useState<string>("");
  const [attachmentUrl, setAttachmentUrl] = useState("");

  const { data: courses = [] } = useQuery({
    queryKey: ["courses-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title_ar, title_en")
        .order("code");
      if (error) throw error;
      return data as CourseRow[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const metadata: Record<string, unknown> = {};
      if (courseId) metadata.course_id = courseId;
      if (attachmentUrl) metadata.attachment_url = attachmentUrl;
      const { error } = await db("requests").insert({
        requester_id: user!.id,
        type,
        status: "open" as RequestStatus,
        current_stage: "submitted",
        title,
        description: description || null,
        metadata: metadata as never,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("requests.submitted"));
      qc.invalidateQueries({ queryKey: ["my-requests"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("requests.new")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div>
          <Label>{t("requests.type")}</Label>
          <Select value={type} onValueChange={(v) => setType(v as RequestType)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REQUEST_TYPES.map((rt) => (
                <SelectItem key={rt} value={rt}>
                  {t(`requestType.${rt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("requests.title")}</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
        <div>
          <Label>{t("requests.description")}</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={4}
          />
        </div>
        {(type === "grade_objection" || type === "document") && (
          <div>
            <Label>{t("requests.relatedCourse")}</Label>
            <Select value={courseId} onValueChange={setCourseId}>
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
          </div>
        )}
        <div>
          <Label>{t("requests.attachmentUrl")}</Label>
          <FileUpload
            bucket={DOCS_BUCKET}
            folder={`${user?.id}/requests`}
            value={attachmentUrl}
            onChange={setAttachmentUrl}
            allowUrl={false}
          />
        </div>

      </div>
      <DialogFooter>
        <Button
          onClick={() => create.mutate()}
          disabled={!title.trim() || create.isPending}
        >
          {t("requests.submit")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/* -------------------- Staff -------------------- */

function StaffQueue() {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">("all");
  const [typeFilter, setTypeFilter] = useState<RequestType | "all">("all");
  const [selected, setSelected] = useState<RequestRow | null>(null);

  const { data = [] } = useQuery({
    queryKey: ["requests-queue", statusFilter, typeFilter],
    queryFn: async () => {
      let q = supabase
        .from("requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (typeFilter !== "all") q = q.eq("type", typeFilter);
      const { data, error } = await q;
      if (error) throw error;
      return data as RequestRow[];
    },
  });

  const requesterIds = useMemo(
    () => Array.from(new Set(data.map((r) => r.requester_id))),
    [data],
  );

  const { data: profiles = [] } = useQuery({
    queryKey: ["requesters", requesterIds],
    enabled: requesterIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name_ar, full_name_en, email")
        .in("id", requesterIds);
      if (error) throw error;
      return data as {
        id: string;
        full_name_ar: string | null;
        full_name_en: string | null;
        email: string | null;
      }[];
    },
  });
  const nameOf = (uid: string) => {
    const p = profiles.find((x) => x.id === uid);
    return p?.full_name_ar || p?.full_name_en || p?.email || uid.slice(0, 8);
  };

  return (
    <>
      <PageHeader title={t("requests.queue")} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Label>{t("requests.status")}</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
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
            onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}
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
      </div>

      {data.length === 0 ? (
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
                  <TableHead>{t("requests.status")}</TableHead>
                  <TableHead>{t("requests.stage")}</TableHead>
                  <TableHead>{t("requests.createdAt")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.title}</TableCell>
                    <TableCell>{t(`requestType.${r.type}`)}</TableCell>
                    <TableCell>{nameOf(r.requester_id)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(r.status)}>
                        {t(`requestStatus.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.current_stage}
                    </TableCell>
                    <TableCell>
                      {new Date(r.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelected(r)}
                      >
                        {t("requests.openDetails")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected ? (
          <RequestDetailsDialog request={selected} canManage />
        ) : null}
      </Dialog>
    </>
  );
}

/* -------------------- Details / History -------------------- */

function RequestDetailsDialog({
  request,
  canManage,
}: {
  request: RequestRow;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const pick = useLocaleName();

  const [status, setStatus] = useState<RequestStatus>(request.status);
  const [stage, setStage] = useState(request.current_stage);
  const [note, setNote] = useState("");

  const { data: history = [] } = useQuery({
    queryKey: ["request-history", request.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("request_history")
        .select("*")
        .eq("request_id", request.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as {
        id: string;
        stage: string;
        action: string;
        note: string | null;
        created_at: string;
      }[];
    },
  });

  const courseId = (request.metadata as { course_id?: string } | null)?.course_id;
  const attachment = (request.metadata as { attachment_url?: string } | null)
    ?.attachment_url;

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

  const update = useMutation({
    mutationFn: async (payload: {
      newStatus: RequestStatus;
      newStage: string;
      action: string;
      note?: string;
    }) => {
      const { error: e1 } = await supabase
        .from("requests")
        .update({ status: payload.newStatus, current_stage: payload.newStage })
        .eq("id", request.id);
      if (e1) throw e1;
      const { error: e2 } = await db("request_history").insert({
        request_id: request.id,
        stage: payload.newStage,
        action: payload.action,
        note: payload.note || null,
        actor_id: user!.id,
      });
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success(t("requests.statusUpdated"));
      qc.invalidateQueries({ queryKey: ["requests-queue"] });
      qc.invalidateQueries({ queryKey: ["my-requests"] });
      qc.invalidateQueries({ queryKey: ["request-history", request.id] });
      setNote("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{request.title}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge variant="outline">{t(`requestType.${request.type}`)}</Badge>
          <Badge variant={statusVariant(request.status)}>
            {t(`requestStatus.${request.status}`)}
          </Badge>
          <span className="text-muted-foreground">
            {new Date(request.created_at).toLocaleString()}
          </span>
        </div>
        {request.description && (
          <p className="whitespace-pre-wrap text-sm text-foreground">
            {request.description}
          </p>
        )}
        {course && (
          <div className="text-sm">
            <span className="font-medium">{t("sis.course")}: </span>
            {course.code} — {pick(course)}
          </div>
        )}
        {attachment && <FileLink value={attachment}>{t("requests.attachmentUrl")}</FileLink>}


        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-base">{t("requests.history")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pb-4">
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-md border border-border p-2 text-sm"
                >
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>
                      {h.action} · {h.stage}
                    </span>
                    <span>{new Date(h.created_at).toLocaleString()}</span>
                  </div>
                  {h.note && <p className="mt-1">{h.note}</p>}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {canManage && (
          <div className="space-y-3 rounded-md border border-border p-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("requests.status")}</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as RequestStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`requestStatus.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("requests.stage")}</Label>
                <Input value={stage} onChange={(e) => setStage(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>{t("requests.note")}</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={1000}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  update.mutate({
                    newStatus: "in_review",
                    newStage: "review",
                    action: "review",
                    note,
                  })
                }
                disabled={update.isPending}
              >
                {t("requests.review")}
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  update.mutate({
                    newStatus: "approved",
                    newStage: "approved",
                    action: "approve",
                    note,
                  })
                }
                disabled={update.isPending}
              >
                {t("requests.approve")}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  update.mutate({
                    newStatus: "rejected",
                    newStage: "rejected",
                    action: "reject",
                    note,
                  })
                }
                disabled={update.isPending}
              >
                {t("requests.reject")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  update.mutate({
                    newStatus: "closed",
                    newStage: "closed",
                    action: "close",
                    note,
                  })
                }
                disabled={update.isPending}
              >
                {t("requests.close")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  update.mutate({
                    newStatus: status,
                    newStage: stage,
                    action: "update",
                    note,
                  })
                }
                disabled={update.isPending}
              >
                {t("requests.log")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </DialogContent>
  );
}
