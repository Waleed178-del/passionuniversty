import { ListSkeleton } from "@/components/common/DataState";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RichText } from "@/components/common/RichText";
import {
  ChevronDown,
  FileText,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Square,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  ragApi,
  ragErrorMessage,
  RagApiError,
  type RagSource,
} from "@/services/ragApi";
import { Logo } from "@/components/common/Logo";

type Turn = {
  role: "user" | "assistant";
  content: string;
  sources?: RagSource[];
  failed?: boolean;
};

export function AssistantChat({
  conversationId: conversationIdProp,
  popup = false,
}: {
  conversationId?: string;
  /** Compact floating-panel mode: no route navigation, local conversation state. */
  popup?: boolean;
}) {
  const [localConversationId, setLocalConversationId] = useState<string | undefined>(undefined);
  const conversationId = popup ? localConversationId : conversationIdProp;
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith("ar") ? "ar" : "en";
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastUserRef = useRef<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const conversations = useQuery({
    queryKey: ["rag", "conversations"],
    queryFn: () => ragApi.listConversations(),
  });

  const history = useQuery({
    queryKey: ["rag", "conversation", conversationId],
    enabled: !!conversationId,
    queryFn: () => ragApi.getConversation(conversationId!),
  });

  // Hydrate the transcript from the service when opening a conversation URL.
  useEffect(() => {
    if (!conversationId) {
      setTurns([]);
      return;
    }
    if (history.data) {
      setTurns(
        history.data.map((m) => ({
          role: m.role,
          content: m.content,
          sources: m.sources,
        })),
      );
    }
  }, [conversationId, history.data]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [turns, streaming]);

  useEffect(() => {
    if (!streaming) textareaRef.current?.focus();
  }, [streaming, conversationId]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(text: string) {
    lastUserRef.current = text;
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const appendToken = (token: string) =>
      setTurns((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === "assistant") {
          next[next.length - 1] = { ...last, content: last.content + token };
        }
        return next;
      });

    try {
      const res = await ragApi.streamChat({
        conversationId,
        message: text,
        locale,
        signal: controller.signal,
        onToken: appendToken,
      });
      setTurns((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === "assistant") {
          next[next.length - 1] = { ...last, sources: res.sources };
        }
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["rag", "conversations"] });
      if (!conversationId && res.conversationId) {
        if (popup) {
          setLocalConversationId(res.conversationId);
        } else {
          void navigate({
            to: "/assistant/$conversationId",
            params: { conversationId: res.conversationId },
            replace: true,
          });
        }
      }
    } catch (e) {
      const aborted = e instanceof RagApiError && e.code === "aborted";
      setTurns((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === "assistant") {
          next[next.length - 1] = { ...last, failed: !aborted };
        }
        return next;
      });
      if (!aborted) toast.error(ragErrorMessage(e));
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    setTurns((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "" },
    ]);
    void run(text);
  }

  function regenerate() {
    if (streaming || !lastUserRef.current) return;
    setTurns((prev) => {
      const next = [...prev];
      // Replace the failed assistant turn with a fresh empty one.
      if (next[next.length - 1]?.role === "assistant") next.pop();
      return [...next, { role: "assistant" as const, content: "" }];
    });
    void run(lastUserRef.current);
  }

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { dateStyle: "short" }),
    [locale],
  );

  function newChat() {
    abortRef.current?.abort();
    setTurns([]);
    if (popup) {
      setLocalConversationId(undefined);
    } else {
      void navigate({ to: "/assistant" });
    }
  }

  function openConversation(id: string) {
    abortRef.current?.abort();
    if (popup) {
      setLocalConversationId(id);
    } else {
      void navigate({ to: "/assistant/$conversationId", params: { conversationId: id } });
    }
  }

  /**
   * Localized wording for the failure codes the assistant backend returns, so
   * rate limits and credit exhaustion read correctly in Arabic too. Unknown
   * codes keep the server message.
   */
  function errorText(e: unknown): string {
    const code = e instanceof RagApiError ? e.code : "";
    const known = ["rate_limited", "credits_exhausted", "upstream_failed", "network_error"];
    return known.includes(code) ? t(`assistant.errors.${code}`) : ragErrorMessage(e);
  }


  const messagesPane = (
    <Card
      className={cn(
        "flex flex-col",
        popup ? "h-full min-h-0 border-0 shadow-none" : "order-1 h-[calc(100vh-16rem)] lg:order-2",
      )}
    >
        <CardContent className="flex h-full flex-col p-0">
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
            {history.isLoading ? (
              <ListSkeleton rows={3} />
            ) : history.isError ? (
              <p className="text-sm text-destructive">{ragErrorMessage(history.error)}</p>
            ) : turns.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Logo size="lg" className="mb-4" />
                <p className="text-lg font-medium text-foreground">{t("assistant.empty")}</p>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  {t("assistant.emptyHint")}
                </p>
              </div>
            ) : (
              turns.map((turn, i) => (
                <TurnBubble
                  key={i}
                  turn={turn}
                  streaming={streaming && i === turns.length - 1}
                  onRegenerate={regenerate}
                />
              ))
            )}
          </div>

          <div className="flex items-end gap-2 border-t border-border p-3">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("assistant.placeholder")}
              className="min-h-[44px] resize-none"
              rows={1}
              disabled={streaming}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {streaming ? (
              <Button
                variant="outline"
                onClick={() => abortRef.current?.abort()}
                aria-label={t("assistant.stop")}
              >
                <Square className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={send} disabled={!input.trim()} aria-label={t("assistant.send")}>
                <Send className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardContent>
    </Card>
  );

  if (popup) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0"
            onClick={newChat}
            aria-label={t("assistant.newChat")}
          >
            <MessageSquarePlus className="me-1.5 h-4 w-4" />
            {t("assistant.newChat")}
          </Button>
          <Select
            value={conversationId ?? ""}
            onValueChange={(id) => openConversation(id)}
            disabled={!conversations.data?.length}
          >
            <SelectTrigger className="h-8 min-w-0 flex-1 text-xs" aria-label={t("assistant.history")}>
              <SelectValue placeholder={t("assistant.history")} />
            </SelectTrigger>
            <SelectContent>
              {(conversations.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id} className="text-xs">
                  <span className="line-clamp-1 max-w-[220px]">
                    {c.title || t("assistant.untitled")}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-h-0 flex-1">{messagesPane}</div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <Card className="order-2 h-fit lg:order-1">
        <CardContent className="p-3">
          <Button className="w-full" variant="outline" size="sm" onClick={newChat}>
            <MessageSquarePlus className="me-2 h-4 w-4" />
            {t("assistant.newChat")}
          </Button>
          <div className="mt-3 space-y-1">
            {conversations.isLoading ? (
              <p className="px-2 py-1 text-xs text-muted-foreground">{t("common.loading")}</p>
            ) : conversations.isError ? (
              <p className="px-2 py-1 text-xs text-destructive">
                {ragErrorMessage(conversations.error)}
              </p>
            ) : conversations.data?.length === 0 ? (
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t("assistant.noConversations")}
              </p>
            ) : (
              conversations.data?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className={cn(
                    "w-full rounded-md px-2 py-2 text-start text-xs transition-colors hover:bg-muted",
                    c.id === conversationId && "bg-muted font-medium",
                  )}
                >
                  <span className="line-clamp-1">{c.title || t("assistant.untitled")}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {dateFmt.format(new Date(c.updated_at))}
                  </span>
                </button>
              ))
            )}
          </div>
        </CardContent>
      </Card>
      {messagesPane}
    </div>
  );
}

function TurnBubble({
  turn,
  streaming,
  onRegenerate,
}: {
  turn: Turn;
  streaming: boolean;
  onRegenerate: () => void;
}) {
  const { t } = useTranslation();

  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
          <p className="whitespace-pre-wrap">{turn.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] space-y-2 text-sm text-foreground">
        {turn.content ? (
          <RichText
            value={turn.content}
            className="prose prose-sm max-w-none dark:prose-invert prose-pre:bg-muted prose-pre:text-foreground"
          />
        ) : streaming ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("assistant.thinking")}
          </div>
        ) : null}

        {turn.failed ? (
          <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            <span className="flex-1">{t("assistant.streamDropped")}</span>
            <Button size="sm" variant="outline" onClick={onRegenerate}>
              <RefreshCw className="me-2 h-3.5 w-3.5" />
              {t("assistant.regenerate")}
            </Button>
          </div>
        ) : null}

        {turn.sources && turn.sources.length > 0 ? <Sources sources={turn.sources} /> : null}
      </div>
    </div>
  );
}

function Sources({ sources }: { sources: RagSource[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground">
          <FileText className="me-2 h-3.5 w-3.5" />
          {t("assistant.sources")} ({sources.length})
          <ChevronDown
            className={cn("ms-1 h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ScrollArea className="max-h-56">
          <ul className="mt-1 space-y-2">
            {sources.map((s, i) => (
              <li
                key={s.id ?? i}
                className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    [{i + 1}] {s.title || s.filename || t("assistant.untitled")}
                  </span>
                  {typeof s.score === "number" ? (
                    <Badge variant="secondary" className="text-[10px]">
                      {s.score.toFixed(2)}
                    </Badge>
                  ) : null}
                </div>
                {s.snippet ? (
                  <p className="mt-1 text-muted-foreground line-clamp-3">{s.snippet}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </ScrollArea>
      </CollapsibleContent>
    </Collapsible>
  );
}
