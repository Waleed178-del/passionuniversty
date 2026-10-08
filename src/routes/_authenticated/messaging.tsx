import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { assertSubscriptionAllowed, createChangesChannel, removeChannel } from "@/lib/realtime";
import { isPayloadAuthorized } from "@/lib/realtime-guards";
import { reportRealtimeDenied } from "@/lib/security-events";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { findChatParticipant } from "@/lib/messaging.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Send, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/messaging")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MessagingPage,
});

type Conversation = {
  id: string;
  title: string | null;
  is_group: boolean;
  created_by: string;
  updated_at: string;
};

type Participant = { conversation_id: string; user_id: string };

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

type Profile = {
  id: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  email: string | null;
};

function MessagingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [activeId, setActiveId] = useState<string | null>(null);

  // The chat sidebar is a bounded working set: we cap every membership read so a
  // heavy account can never pull an unbounded list into the browser.
  const CONVERSATION_CAP = 200;

  const { data: participations = [] } = useQuery({
    queryKey: ["my-conversations", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversation_participants")
        .select("conversation_id")
        .eq("user_id", user!.id)
        .order("joined_at", { ascending: false })
        .limit(CONVERSATION_CAP);
      if (error) throw error;
      return data as { conversation_id: string }[];
    },
  });

  const convIds = participations.map((p) => p.conversation_id);

  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations", convIds.sort().join(",")],
    enabled: convIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .in("id", convIds)
        .order("updated_at", { ascending: false })
        .limit(CONVERSATION_CAP);
      if (error) throw error;
      return data as Conversation[];
    },
  });

  const { data: allParticipants = [] } = useQuery({
    queryKey: ["all-participants", convIds.sort().join(",")],
    enabled: convIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversation_participants")
        .select("conversation_id, user_id")
        .in("conversation_id", convIds)
        .limit(CONVERSATION_CAP * 10);
      if (error) throw error;
      return data as Participant[];
    },
  });

  const otherIds = useMemo(
    () =>
      Array.from(
        new Set(allParticipants.filter((p) => p.user_id !== user?.id).map((p) => p.user_id)),
      ),
    [allParticipants, user],
  );

  const { data: profiles = [] } = useQuery({
    queryKey: ["chat-profiles", otherIds.sort().join(",")],
    enabled: otherIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name_ar, full_name_en, email")
        .in("id", otherIds)
        .limit(1000);
      if (error) throw error;
      return data as Profile[];
    },
  });

  const nameOf = (uid: string) => {
    const p = profiles.find((x) => x.id === uid);
    return p?.full_name_ar || p?.full_name_en || p?.email || uid.slice(0, 8);
  };

  const convLabel = (c: Conversation) => {
    if (c.title) return c.title;
    const others = allParticipants
      .filter((p) => p.conversation_id === c.id && p.user_id !== user?.id)
      .map((p) => nameOf(p.user_id));
    return others.join(", ") || t("messaging.direct");
  };

  useEffect(() => {
    if (!activeId && conversations.length > 0) setActiveId(conversations[0].id);
  }, [conversations, activeId]);

  return (
    <>
      <PageHeader
        title={t("messaging.conversations")}
        actions={<NewConversationDialog onCreated={setActiveId} />}
      />
      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <Card>
          <CardContent className="p-0">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {t("messaging.noConversations")}
              </div>
            ) : (
              <ul className="divide-y divide-border" aria-label={t("messaging.listLabel")}>
                {conversations.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setActiveId(c.id)}
                      className={cn(
                        "w-full px-3 py-3 text-start text-sm hover:bg-accent",
                        activeId === c.id && "bg-accent",
                      )}
                    >
                      <div className="font-medium text-foreground">{convLabel(c)}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(c.updated_at).toLocaleString()}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-h-[60vh]">
          <CardContent className="flex h-full flex-col p-0">
            {activeId ? (
              <ChatPanel conversationId={activeId} nameOf={nameOf} />
            ) : (
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                {t("messaging.selectConversation")}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ChatPanel({
  conversationId,
  nameOf,
}: {
  conversationId: string;
  nameOf: (uid: string) => string;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return data as Message[];
    },
  });

  useEffect(() => {
    const channelId = `messages:${conversationId}`;
    if (!assertSubscriptionAllowed(channelId, "messages")) return;
    const channel = createChangesChannel(channelId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          // Second line of defence behind RLS: a row from another conversation
          // is dropped and audited rather than refreshing this thread.
          const authorized = isPayloadAuthorized(
            { userId: user?.id ?? null, conversationIds: [conversationId] },
            { table: "messages", new: payload.new as Record<string, unknown> },
          );
          if (!authorized) {
            void reportRealtimeDenied("realtime_payload_dropped", {
              channel: channelId,
              table: "messages",
              reason: "conversation_scope_mismatch",
            });
            return;
          }
          void qc.invalidateQueries({ queryKey: ["messages", conversationId] });
        },
      )
      .subscribe();
    return () => {
      removeChannel(channel);
    };
  }, [conversationId, qc, user?.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const send = useMutation({
    mutationFn: async () => {
      const text = body.trim();
      if (!text) return;
      const { error } = await db("messages").insert({
        conversation_id: conversationId,
        sender_id: user!.id,
        body: text,
      });
      if (error) throw error;
      await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId);
    },
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["messages", conversationId] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-label={t("messaging.logLabel")}
        className="flex-1 space-y-2 overflow-y-auto p-4"
      >
        {messages.length === 0 ? (
          <EmptyState title={t("messaging.noMessages")} description="" />
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[75%] rounded-lg px-3 py-2 text-sm",
                    mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                  )}
                >
                  {!mine && <div className="mb-0.5 text-xs opacity-80">{nameOf(m.sender_id)}</div>}
                  <div className="whitespace-pre-wrap">{m.body}</div>
                </div>
                <span className="mt-0.5 text-[10px] text-muted-foreground">
                  {new Date(m.created_at).toLocaleTimeString()}
                </span>
              </div>
            );
          })
        )}
      </div>
      <div className="flex gap-2 border-t border-border p-3">
        <Input
          value={body}
          placeholder={t("messaging.typeMessage")}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send.mutate();
            }
          }}
        />
        <Button onClick={() => send.mutate()} disabled={!body.trim() || send.isPending}>
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </>
  );
}

function NewConversationDialog({ onCreated }: { onCreated: (id: string) => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const findParticipant = useServerFn(findChatParticipant);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [found, setFound] = useState<{ id: string; label: string } | null>(null);

  // Debounced lookup goes through the server function: profiles RLS hides
  // other users from browser queries, so a client-side email search can
  // never succeed. The server lookup is rate-limited and returns only a
  // display name.
  useEffect(() => {
    setFound(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return;
    const timer = setTimeout(() => {
      findParticipant({ data: { email: trimmed } })
        .then((res: any) => {
          const p = res?.participant;
          setFound(
            p
              ? {
                  id: p.id as string,
                  label: (p.full_name_ar || p.full_name_en || p.email) as string,
                }
              : null,
          );
        })
        .catch(() => setFound(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [email, findParticipant]);

  const create = useMutation({
    mutationFn: async () => {
      if (!found) throw new Error(t("messaging.notFound"));
      const { data: conv, error: ce } = await supabase
        .from("conversations")
        .insert({ created_by: user!.id, is_group: false })
        .select("id")
        .single();
      if (ce) throw ce;

      const { error: pe2 } = await db("conversation_participants").insert([
        { conversation_id: conv.id, user_id: user!.id },
        { conversation_id: conv.id, user_id: found.id },
      ]);
      if (pe2) throw pe2;
      return conv.id as string;
    },
    onSuccess: (id) => {
      toast.success(t("messaging.started"));
      qc.invalidateQueries({ queryKey: ["my-conversations"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      onCreated(id);
      setOpen(false);
      setEmail("");
      setFound(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="me-2 h-4 w-4" />
          {t("messaging.new")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("messaging.startWith")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{t("messaging.userEmail")}</Label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.edu"
            dir="ltr"
          />
          {email.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? (
            found ? (
              <p className="flex items-center gap-1.5 text-sm text-foreground">
                <UserCheck className="h-4 w-4 text-primary" aria-hidden />
                {found.label}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("messaging.notFound")}</p>
            )
          ) : null}
        </div>
        <DialogFooter>
          <Button onClick={() => create.mutate()} disabled={!found || create.isPending}>
            {t("messaging.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
