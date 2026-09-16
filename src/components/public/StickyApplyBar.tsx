import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isAdmissionsOpen } from "@/lib/public-links";
import { useHasApplied } from "@/lib/useHasApplied";
import { cn } from "@/lib/utils";

/**
 * Persistent "apply" anchor for the public site.
 *
 * Appears once the visitor scrolls past the first screen so the hero CTA and
 * this bar never compete. The beacon state is derived from the dated
 * admissions-cycle config (gate G4) — never hardcoded — and falls back to an
 * honest "opens soon" state when no open cycle is recorded.
 */
export function StickyApplyBar() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  // Resolved after hydration so the server and client agree on first paint.
  const [open, setOpen] = useState(false);
  const hasApplied = useHasApplied();

  useEffect(() => {
    setOpen(isAdmissionsOpen());
    const onScroll = () => setVisible(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (visible) root.dataset.stickyBar = "1";
    else delete root.dataset.stickyBar;
    return () => {
      delete root.dataset.stickyBar;
    };
  }, [visible]);

  if (hasApplied) return null;

  return (
    <div
      aria-hidden={!visible}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur transition-[transform,opacity] duration-300 print:hidden",
        "sm:inset-x-auto sm:start-6 sm:bottom-6 sm:rounded-full sm:border sm:shadow-[var(--shadow-brand-lg)]",
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-full opacity-0 sm:translate-y-4",
        "motion-reduce:transition-none",
      )}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:gap-4 sm:ps-5 sm:pe-2">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span
            aria-hidden="true"
            className={cn(
              "relative inline-flex h-2.5 w-2.5 shrink-0 rounded-full",
              open ? "bg-live" : "bg-line",
            )}
          >
            {open && (
              <span className="absolute inset-0 animate-ping rounded-full bg-live/60 motion-reduce:hidden" />
            )}
          </span>
          <span className="truncate font-medium text-ink">
            {open ? t("sticky.open") : t("sticky.closed")}
          </span>
        </div>
        <Button asChild variant="brandRed" size="sm" className="shrink-0 rounded-full px-4">
          <Link to="/apply" tabIndex={visible ? 0 : -1}>
            {t("sticky.apply")}
            <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
