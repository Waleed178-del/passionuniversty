import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Send } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/support.schemas";
import {
  getSupportTicket,
  listSupportTickets,
  openSupportTicket,
  replySupportTicket,
  triageSupportTicket,
} from "@/lib/support.functions";
import { usePagination, paginationMeta } from "@/hooks/usePagination";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Pagination } from "@/components/common/Pagination";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const TITLE = "Support — University Hub";
const DESCRIPTION = "Open a support ticket and follow staff replies in one thread.";

export const Route = createFileRoute("/_authenticated/support")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: SupportPage,
});

function statusVariant(status: string) {
  if (status === "resolved" || status === "closed") return "secondary" as const;
  if (status === "answered") return "default" as const;
  return "outline" as const;
}

function SupportPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const queryClient = useQueryClient();
  const isAgent = hasAnyRole(["staff", "student_affairs", "super_admin"]);

  const [scope, setScope] = useState<"mine" | "queue">("mine");
  const [status, setStatus] = useState<TicketStatus | "all">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const { page, limit, setPage, setLimit } = usePagination(20);

  const listQuery = useQuery({
    queryKey: ["support-tickets", scope, status, page, limit],
    queryFn: () => listSupportTickets({ data: { scope, status, page, pageSize: limit } }),
    placeholderData: keepPreviousData,
  });

  const threadQuery = useQuery({
    queryKey: ["support-ticket", selected],
    queryFn: () => getSupportTicket({ data: { ticketId: selected as string } }),
    enabled: Boolean(selected),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
    queryClient.invalidateQueries({ queryKey: ["support-ticket"] });
  };

  const createMutation = useMutation({
    mutationFn: openSupportTicket,
    onSuccess: () => {
      toast.success(t("support.created"));
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const replyMutation = useMutation({
    mutationFn: replySupportTicket,
    onSuccess: () => {
      toast.success(t("support.replied"));
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const triageMutation = useMutation({
    mutationFn: triageSupportTicket,
    onSuccess: () => {
      toast.success(t("common.saved"));
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = listQuery.data?.rows ?? [];
  const meta = paginationMeta(page, limit, listQuery.data?.total ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("support.title")}
        description={t("support.subtitle")}
        actions={<NewTicketDialog onCreate={(data) => createMutation.mutate({ data })} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        {isAgent && (
          <Tabs
            value={scope}
            onValueChange={(v) => {
              setScope(v as "mine" | "queue");
              setPage(1);
              setSelected(null);
            }}
          >
            <TabsList>
              <TabsTrigger value="mine">{t("support.myTickets")}</TabsTrigger>
              <TabsTrigger value="queue">{t("support.queue")}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as TicketStatus | "all");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("support.allStatuses")}</SelectItem>
            {TICKET_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(`support.status.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("support.tickets")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {listQuery.isLoading ? (
              <ListSkeleton rows={4} />
            ) : rows.length === 0 ? (
              <EmptyState title={t("support.emptyTitle")} description={t("support.emptyBody")} />
            ) : (
              rows.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelected(ticket.id)}
                  className={`w-full rounded-lg border p-3 text-start transition-colors ${
                    selected === ticket.id ? "border-primary bg-muted/60" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-medium">{ticket.subject}</span>
                    <Badge variant={statusVariant(ticket.status)}>
                      {t(`support.status.${ticket.status}`)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(`support.category.${ticket.category}`)} ·{" "}
                    {t(`support.priority.${ticket.priority}`)} ·{" "}
                    {new Date(ticket.last_activity_at).toLocaleString()}
                  </p>
                  {ticket.requester && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ticket.requester.full_name_en ??
                        ticket.requester.full_name_ar ??
                        ticket.requester.email}
                    </p>
                  )}
                </button>
              ))
            )}
            <Pagination meta={meta} onPageChange={setPage} onLimitChange={setLimit} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("support.thread")}</CardTitle>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="text-sm text-muted-foreground">{t("support.selectTicket")}</p>
            ) : threadQuery.isLoading ? (
              <ListSkeleton rows={3} />
            ) : threadQuery.data ? (
              <Thread
                data={threadQuery.data}
                isAgent={Boolean(threadQuery.data.isAgent)}
                onReply={(body, internalNote) =>
                  replyMutation.mutate({ data: { ticketId: selected, body, internalNote } })
                }
                onTriage={(patch) =>
                  triageMutation.mutate({ data: { ticketId: selected, ...patch } })
                }
                busy={replyMutation.isPending || triageMutation.isPending}
              />
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type ThreadData = Awaited<ReturnType<typeof getSupportTicket>>;

function Thread({
  data,
  isAgent,
  onReply,
  onTriage,
  busy,
}: {
  data: ThreadData;
  isAgent: boolean;
  onReply: (body: string, internalNote: boolean) => void;
  onTriage: (patch: { status?: TicketStatus; priority?: TicketPriority }) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={statusVariant(data.ticket.status)}>
          {t(`support.status.${data.ticket.status}`)}
        </Badge>
        <Badge variant="outline">{t(`support.priority.${data.ticket.priority}`)}</Badge>
        <Badge variant="outline">{t(`support.category.${data.ticket.category}`)}</Badge>
      </div>

      {isAgent && (
        <div className="flex flex-wrap gap-2">
          <Select
            value={data.ticket.status}
            onValueChange={(v) => onTriage({ status: v as TicketStatus })}
          >
            <SelectTrigger className="w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TICKET_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`support.status.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={data.ticket.priority}
            onValueChange={(v) => onTriage({ priority: v as TicketPriority })}
          >
            <SelectTrigger className="w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TICKET_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {t(`support.priority.${p}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-3">
        {data.messages.map((message) => (
          <div
            key={message.id}
            className={`rounded-lg border p-3 ${
              message.internal_note ? "border-dashed bg-muted/50" : "bg-card"
            }`}
          >
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                {message.author?.full_name_en ??
                  message.author?.full_name_ar ??
                  message.author?.email ??
                  "—"}
              </span>
              <span>{new Date(message.created_at).toLocaleString()}</span>
            </div>
            {message.internal_note && (
              <Badge variant="secondary" className="mt-2">
                {t("support.internalNote")}
              </Badge>
            )}
            <p className="mt-2 whitespace-pre-wrap text-sm">{message.body}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <Label htmlFor="reply">{t("support.reply")}</Label>
        <Textarea
          id="reply"
          value={body}
          maxLength={4000}
          rows={4}
          onChange={(event) => setBody(event.target.value)}
        />
        {isAgent && (
          <div className="flex items-center gap-2">
            <Switch id="internal" checked={internal} onCheckedChange={setInternal} />
            <Label htmlFor="internal" className="text-sm font-normal">
              {t("support.internalNoteHint")}
            </Label>
          </div>
        )}
        <Button
          disabled={busy || body.trim().length === 0}
          onClick={() => {
            onReply(body.trim(), internal);
            setBody("");
          }}
        >
          <Send className="me-2 h-4 w-4" />
          {t("support.send")}
        </Button>
      </div>
    </div>
  );
}

function NewTicketDialog({
  onCreate,
}: {
  onCreate: (data: {
    subject: string;
    body: string;
    category: TicketCategory;
    priority: TicketPriority;
    idempotencyKey: string;
  }) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<TicketCategory>("other");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  // A fresh key per dialog session so a double submit cannot open two tickets.
  const key = useMemo(() => crypto.randomUUID(), []);

  const valid = subject.trim().length >= 4 && body.trim().length >= 4;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <LifeBuoy className="me-2 h-4 w-4" />
          {t("support.new")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("support.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="subject">{t("support.subject")}</Label>
            <Input
              id="subject"
              value={subject}
              maxLength={200}
              onChange={(event) => setSubject(event.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("support.categoryLabel")}</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as TicketCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {t(`support.category.${c}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("support.priorityLabel")}</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as TicketPriority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`support.priority.${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="body">{t("support.message")}</Label>
            <Textarea
              id="body"
              rows={5}
              maxLength={4000}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!valid}
            onClick={() => {
              onCreate({
                subject: subject.trim(),
                body: body.trim(),
                category,
                priority,
                idempotencyKey: key,
              });
              setSubject("");
              setBody("");
              setOpen(false);
            }}
          >
            {t("support.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
