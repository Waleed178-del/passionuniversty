import { useTranslation } from "react-i18next";
import { useAuth } from "@/contexts/AuthContext";
import { ASSISTANT_ROLES } from "@/lib/roles";
import { WHATSAPP_CONTACT } from "@/lib/public-links";
import { cn } from "@/lib/utils";

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.95 1.16-.17.2-.35.22-.65.07-.3-.15-1.13-.42-2.15-1.33-.8-.71-1.33-1.59-1.48-1.89-.15-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.38-.02-.53-.08-.15-.68-1.62-.93-2.21-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.01-1.04 2.46 0 1.45 1.06 2.85 1.21 3.05.15.2 2.09 3.2 5.06 4.37 2.97 1.16 2.97.78 3.5.73.54-.05 1.75-.71 2-1.4.24-.69.24-1.28.17-1.4-.07-.13-.27-.2-.57-.35Z" />
      <path d="M12.04 2C6.6 2 2.2 6.4 2.2 11.84c0 1.74.46 3.44 1.32 4.94L2 22l5.36-1.4c1.44.78 3.06 1.2 4.68 1.2 5.44 0 9.84-4.4 9.84-9.84C21.88 6.4 17.48 2 12.04 2Zm0 17.86c-1.5 0-2.98-.4-4.26-1.16l-.3-.18-3.18.83.85-3.1-.2-.32a8.03 8.03 0 0 1-1.23-4.27c0-4.43 3.6-8.03 8.04-8.03 4.43 0 8.03 3.6 8.03 8.03 0 4.44-3.6 8.04-8.03 8.04Z" />
    </svg>
  );
}

/**
 * Global WhatsApp quick action. Fixed to the bottom corner on every public
 * page, above page content and the sticky apply bar. When the signed-in user
 * also sees the AI assistant launcher (same corner), this button stacks above
 * it so the two never overlap.
 */
export function WhatsAppFab() {
  const { t } = useTranslation();
  const { user, loading, hasAnyRole } = useAuth();
  const withAssistant = !loading && !!user && hasAnyRole(ASSISTANT_ROLES);
  const label = t("whatsappFab.label");

  return (
    <a
      href={WHATSAPP_CONTACT.chatUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn(
        "group fixed end-5 z-40 flex items-center justify-center rounded-full bg-[#25D366] p-3.5 text-white shadow-lg shadow-black/20 ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366]/60 focus-visible:ring-offset-2 sm:end-6 motion-safe:animate-[pulse_3s_ease-in-out_infinite] hover:motion-safe:animate-none [html[data-assistant-open]_&]:hidden",
        withAssistant
          ? "bottom-[5.5rem] [html[data-sticky-bar]_&]:bottom-[9.25rem] sm:bottom-[5.75rem] sm:[html[data-sticky-bar]_&]:bottom-[5.75rem]"
          : "bottom-5 [html[data-sticky-bar]_&]:bottom-[4.75rem] sm:bottom-6 sm:[html[data-sticky-bar]_&]:bottom-6",
      )}
    >
      <WhatsAppGlyph className="h-6 w-6 shrink-0" />
      <span className="sr-only">{label}</span>
    </a>
  );
}
