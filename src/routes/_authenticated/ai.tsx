import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { askAssistant } from "@/lib/ai-assistant.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Send, Sparkles, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/ai")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AiPage,
});

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
};

function AiPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.startsWith("ar") ? "ar" : "en") as "ar" | "en";
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const ask = useServerFn(askAssistant);

  const mutation = useMutation({
    mutationFn: async (history: ChatMessage[]) => {
      return ask({
        data: {
          locale,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        },
      });
    },
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.reply, sources: res.sources },
      ]);
    },
    onError: (e: Error) => {
      const msg = e.message;
      if (msg.includes("rate_limited")) toast.error(t("ai.rateLimited"));
      else if (msg.includes("credits_exhausted")) toast.error(t("ai.creditsExhausted"));
      else toast.error(t("ai.error"));
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, mutation.isPending]);

  function send() {
    const text = input.trim();
    if (!text || mutation.isPending) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    mutation.mutate(next);
  }

  return (
    <>
      <PageHeader
        title={t("ai.title")}
        description={t("ai.subtitle")}
        actions={
          messages.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMessages([]);
                mutation.reset();
              }}
            >
              <RotateCcw className="me-2 h-4 w-4" />
              {t("ai.clear")}
            </Button>
          ) : null
        }
      />
      <Card className="flex h-[calc(100vh-16rem)] flex-col">
        <CardContent className="flex h-full flex-col p-0">
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                <Sparkles className="mb-3 h-10 w-10 text-primary" />
                <p className="text-lg font-medium text-foreground">{t("ai.empty")}</p>
                <p className="mt-2 max-w-md text-sm">{t("ai.disclaimer")}</p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[80%] rounded-lg px-4 py-2 text-sm",
                      m.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground",
                    )}
                  >
                    <div className="whitespace-pre-wrap">{m.content}</div>
                    {m.sources && m.sources.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-border/50 pt-2">
                        <span className="text-xs opacity-70">{t("ai.sources")}:</span>
                        {m.sources.map((s, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px]">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))
            )}
            {mutation.isPending ? (
              <div className="flex justify-start">
                <div className="rounded-lg bg-muted px-4 py-2 text-sm text-muted-foreground">
                  {t("ai.thinking")}
                </div>
              </div>
            ) : null}
          </div>
          <div className="flex gap-2 border-t border-border p-3">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("ai.placeholder")}
              className="min-h-[44px] resize-none"
              rows={1}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <Button onClick={send} disabled={!input.trim() || mutation.isPending}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
