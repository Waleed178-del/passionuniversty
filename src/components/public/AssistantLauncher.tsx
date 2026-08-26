import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircleMore, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AssistantChat } from "@/components/rag/AssistantChat";
import { ASSISTANT_ROLES } from "@/lib/roles";
import { cn } from "@/lib/utils";

/**
 * Floating AI assistant entry point on public pages. Only rendered for
 * signed-in users — the assistant requires an account, so visitors never see
 * it. Opens an in-place pop-up chat window (no navigation), so the user keeps
 * their current page; conversations are persisted per user and restored.
 */
export function AssistantLauncher() {
  const { user, loading, hasAnyRole } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape for keyboard users.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Mirrors the server-side allow-list: accounts still awaiting approval have
  // no assistant role, so they never see an entry point that would only error.
  if (loading || !user || !hasAnyRole(ASSISTANT_ROLES)) return null;

  return (
    <>
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={t("assistant.title")}
          className="fixed bottom-20 end-5 z-40 flex h-[70vh] max-h-[640px] min-h-[320px] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl shadow-navy/40 sm:bottom-24 sm:end-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border bg-navy px-4 py-3 text-primary-foreground">
            <span className="text-sm font-semibold">{t("assistant.title")}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("assistant.close")}
              className="rounded-md p-1 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <AssistantChat popup />
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("assistant.launch")}
        aria-expanded={open}
        title={t("assistant.launch")}
        className={cn(
          "group fixed bottom-5 end-5 z-40 flex items-center gap-0 overflow-hidden rounded-full bg-gold p-3.5 text-navy shadow-lg shadow-navy/40 ring-1 ring-navy/20 transition-all duration-300 hover:bg-gold-bright hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy sm:bottom-6 sm:end-6",
          open && "bg-gold-bright",
        )}
      >
        {open ? (
          <X className="h-6 w-6 shrink-0" aria-hidden />
        ) : (
          <MessageCircleMore className="h-6 w-6 shrink-0" aria-hidden />
        )}
        <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold opacity-0 transition-all duration-300 group-hover:ms-2 group-hover:max-w-[12rem] group-hover:opacity-100">
          {t("assistant.launch")}
        </span>
      </button>
    </>
  );
}
