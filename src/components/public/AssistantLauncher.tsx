import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { MessageCircleMore } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Floating AI assistant entry point on public pages. Only rendered for
 * signed-in users — the assistant itself lives behind the authenticated
 * route tree at /assistant, so visitors without an account never see it.
 */
export function AssistantLauncher() {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (loading || !user) return null;

  return (
    <Link
      to="/assistant"
      aria-label={t("assistant.launch")}
      title={t("assistant.launch")}
      className="group fixed bottom-5 end-5 z-40 flex items-center gap-0 overflow-hidden rounded-full bg-gold p-3.5 text-navy shadow-lg shadow-navy/40 ring-1 ring-navy/20 transition-all duration-300 hover:bg-gold-bright hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy sm:bottom-6 sm:end-6"
    >
      <MessageCircleMore className="h-6 w-6 shrink-0" aria-hidden />
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold opacity-0 transition-all duration-300 group-hover:ms-2 group-hover:max-w-[12rem] group-hover:opacity-100">
        {t("assistant.launch")}
      </span>
    </Link>
  );
}
