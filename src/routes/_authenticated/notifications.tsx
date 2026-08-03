import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Send, CheckCheck } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/notifications")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: NotificationsPage,
});

type Notif = {
  id: string;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
  source_system: string;
};

const ROLES: AppRole[] = ["student", "teacher", "staff", "trainer", "company", "super_admin"];

function NotificationsPage() {
  const { t } = useTranslation();
  const { user, hasAnyRole } = useAuth();
  const qc = useQueryClient();
  const canSend = hasAnyRole(["staff", "super_admin"]);
  const isAdmin = hasAnyRole(["super_admin"]);

  const { data = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Notif[];
    },
  });

  const notifKey = ["notifications", user?.id] as const;

  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .in("id", ids);
      if (error) throw error;
    },
    // Optimistic: reading a notification should feel instant; roll the list
    // back to its snapshot if the write fails.
    onMutate: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: notifKey });
      const previous = qc.getQueryData<Notif[]>(notifKey);
      const now = new Date().toISOString();
      qc.setQueryData<Notif[]>(notifKey, (old) =>
        (old ?? []).map((n) => (ids.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)),
      );
      return { previous };
    },
    onError: (e: Error, _ids, ctx) => {
      if (ctx?.previous) qc.setQueryData(notifKey, ctx.previous);
      toast.error(e.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications-recent"] });
    },
  });


  const unread = data.filter((n) => !n.read_at);

  return (
    <>
      <PageHeader
        title={t("notifications.title")}
        actions={
          <div className="flex gap-2">
            {unread.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => markRead.mutate(unread.map((n) => n.id))}
              >
                <CheckCheck className="me-2 h-4 w-4" />
                {t("notifications.markAllRead")}
              </Button>
            )}
            {canSend && <ComposeDialog isAdmin={isAdmin} />}
          </div>
        }
      />

      {data.length === 0 ? (
        <EmptyState title={t("notifications.empty")} description="" />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {data.map((n) => (
              <div key={n.id} className="flex items-start gap-3 p-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-foreground">{n.title}</h3>
                    {!n.read_at && (
                      <Badge variant="default" className="h-5 text-[10px]">
                        {t("notifications.unread")}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
                  <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                    <span>{new Date(n.created_at).toLocaleString()}</span>
                    {n.link && (
                      <a href={n.link} className="text-primary underline">
                        {n.link}
                      </a>
                    )}
                  </div>
                </div>
                {!n.read_at && (
                  <Button size="sm" variant="ghost" onClick={() => markRead.mutate([n.id])}>
                    {t("notifications.markRead")}
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}

function ComposeDialog({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"all" | "role" | "user">("user");
  const [role, setRole] = useState<AppRole>("student");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");

  const send = useMutation({
    mutationFn: async () => {
      let userIds: string[] = [];
      if (mode === "user") {
        const { data, error } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", email)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error(t("messaging.notFound"));
        userIds = [data.id];
      } else if (mode === "role") {
        const { data, error } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", role);
        if (error) throw error;
        userIds = Array.from(new Set(data.map((r) => r.user_id)));
      } else {
        // Broadcast: cap at 5000 recipients per send to avoid runaway inserts
        const { data, error } = await supabase.from("profiles").select("id").limit(5000);
        if (error) throw error;
        userIds = data.map((r) => r.id);
      }
      if (userIds.length === 0) return;
      const rows = userIds.map((uid) => ({
        user_id: uid,
        title,
        message,
        link: link || null,
        source_system: "system" as const,
      }));
      const { error } = await db("notifications").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("notifications.sent"));
      setOpen(false);
      setTitle("");
      setMessage("");
      setLink("");
      setEmail("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Send className="me-2 h-4 w-4" />
          {t("notifications.compose")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("notifications.compose")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("notifications.recipient")}</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">{t("notifications.specificUser")}</SelectItem>
                {isAdmin && <SelectItem value="role">{t("notifications.byRole")}</SelectItem>}
                <SelectItem value="all">{t("notifications.allUsers")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mode === "user" && (
            <div>
              <Label>{t("messaging.userEmail")}</Label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          )}
          {mode === "role" && (
            <div>
              <Label>{t("notifications.role")}</Label>
              <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`roles.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label>{t("notifications.messageTitle")}</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} />
          </div>
          <div>
            <Label>{t("notifications.message")}</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={1000}
            />
          </div>
          <div>
            <Label>{t("notifications.link")}</Label>
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => send.mutate()} disabled={!title || !message || send.isPending}>
            {t("notifications.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
