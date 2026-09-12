/**
 * Chrome for the student mobile surface: header, bottom tab bar and the small
 * layout primitives every `/m` screen uses. Phone-only, RTL by default, and
 * built on the same design tokens as the web portal.
 */
import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpen, Bell, GraduationCap, Home, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export const MOBILE_TABS = [
  { to: "/m", icon: Home, key: "m.tabs.home", exact: true },
  { to: "/m/courses", icon: BookOpen, key: "m.tabs.courses", exact: false },
  { to: "/m/grades", icon: GraduationCap, key: "m.tabs.grades", exact: false },
  { to: "/m/notifications", icon: Bell, key: "m.tabs.notifications", exact: false },
  { to: "/m/more", icon: MoreHorizontal, key: "m.tabs.more", exact: false },
] as const;

export function MobileTabBar({ unread = 0 }: { unread?: number }) {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label={t("m.tabs.label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between">
        {MOBILE_TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.to : pathname.startsWith(tab.to);
          const Icon = tab.icon;
          return (
            <li key={tab.to} className="flex-1">
              <Link
                to={tab.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                  {tab.to === "/m/notifications" && unread > 0 ? (
                    <span className="absolute -end-2 -top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] leading-4 text-destructive-foreground">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </span>
                <span className="truncate">{t(tab.key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Screen wrapper: title, optional back link, and consistent spacing. */
export function MScreen({
  title,
  subtitle,
  back,
  children,
}: {
  title: string;
  subtitle?: string | null;
  back?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <header className="space-y-1">
        {back ? (
          <Link to={back} className="text-xs font-medium text-primary">
            {t("common.back")}
          </Link>
        ) : null}
        <h1 className="text-xl font-bold text-foreground">{title}</h1>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </header>
      {children}
    </section>
  );
}

export function MCard({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="card"
      className={cn("rounded-xl border border-border bg-card p-4 text-card-foreground", className)}
    >
      {title ? (
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h2>
      ) : null}
      {children}
    </div>
  );
}

export function MRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2 last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-end text-sm font-medium text-foreground">{value ?? "—"}</span>
    </div>
  );
}

/** One shared loading / empty / error state for every mobile screen. */
export function MState({
  loading,
  error,
  empty,
  emptyText,
  children,
}: {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (loading)
    return (
      <div className="space-y-2" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    );
  if (error)
    return (
      <MCard>
        <p className="text-sm text-destructive">{t("m.state.error")}</p>
      </MCard>
    );
  if (empty)
    return (
      <MCard>
        <p className="text-sm text-muted-foreground">{emptyText ?? t("m.state.empty")}</p>
      </MCard>
    );
  return <>{children}</>;
}
