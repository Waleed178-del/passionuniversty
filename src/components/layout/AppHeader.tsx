import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Home, LogOut, MoreVertical, Settings } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LanguageToggle } from "./LanguageToggle";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { useMyDisplay } from "@/lib/use-my-display";

import { useAuth } from "@/contexts/AuthContext";

export function AppHeader() {
  const { t } = useTranslation();
  const { user, roles, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const display = useMyDisplay(user?.id, user?.email);

  async function handleSignOut() {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-10 flex h-14 min-w-0 items-center gap-2 border-b border-border bg-background px-3">
      <SidebarTrigger className="shrink-0" />
      <GlobalSearch />
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {/* QA v1.2 item 3: always-visible exit back to the public site. */}
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link to="/" aria-label={t("header.backToSite", { defaultValue: "Back to site" })}>
            <Home className="h-4 w-4 sm:me-1.5" aria-hidden />
            <span className="hidden sm:inline">
              {t("header.backToSite", { defaultValue: "Back to site" })}
            </span>
          </Link>
        </Button>
        {user && roles.length > 0 ? (
          <span className="hidden shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary lg:inline-flex">
            {t(`roles.${roles[0]}`)}
          </span>
        ) : null}
        <NotificationBell />

        <div className="hidden items-center gap-2 sm:flex">
          <LanguageToggle />
          <ThemeToggle />
        </div>

        {user ? (
          /* Desktop (≥sm): avatar + initials opens a dropdown (QA v1.2
             items 11–12). Mobile (<sm): the compact menu below instead. */
          <DropdownMenu>
            <DropdownMenuTrigger asChild className="hidden sm:inline-flex">
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                aria-label={t("nav.profile")}
              >
                <Avatar className="h-8 w-8">
                  {display.avatar && <AvatarImage src={display.avatar} alt="" />}
                  <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                    {display.initials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="min-w-0">
                <span className="block truncate text-sm font-medium">{display.label}</span>
                {display.name && user.email ? (
                  <span
                    className="block truncate text-xs font-normal text-muted-foreground"
                    dir="ltr"
                  >
                    {user.email}
                  </span>
                ) : null}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings className="me-2 h-4 w-4" />
                  {t("nav.settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleSignOut()}>
                <LogOut className="me-2 h-4 w-4" />
                {t("common.signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {/* Mobile-only compact menu: theme/language/sign-out. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild className="sm:hidden">
            <Button variant="ghost" size="icon" aria-label={t("common.menu")}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {user ? (
              <>
                <DropdownMenuLabel className="flex min-w-0 items-center gap-2">
                  <Avatar className="h-7 w-7 shrink-0">
                    {display.avatar && <AvatarImage src={display.avatar} alt="" />}
                    <AvatarFallback className="bg-primary/10 text-[10px] font-semibold text-primary">
                      {display.initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{display.label}</span>
                    {display.name && user.email ? (
                      <span
                        className="block truncate text-xs font-normal text-muted-foreground"
                        dir="ltr"
                      >
                        {user.email}
                      </span>
                    ) : null}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <div className="flex items-center gap-2 px-2 py-1.5">
              <LanguageToggle />
              <ThemeToggle />
            </div>
            {user ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <Settings className="me-2 h-4 w-4" />
                    {t("nav.settings")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleSignOut()}>
                  <LogOut className="me-2 h-4 w-4" />
                  {t("common.signOut")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
