import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, MoreVertical } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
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

import { useAuth } from "@/contexts/AuthContext";

export function AppHeader() {
  const { t } = useTranslation();
  const { user, roles, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  async function handleSignOut() {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-10 flex h-14 min-w-0 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur">
      <SidebarTrigger className="shrink-0" />
      <GlobalSearch />
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {user ? (
          <span className="hidden min-w-0 items-center text-xs text-muted-foreground lg:inline-flex">
            <span className="max-w-[200px] truncate">{user.email}</span>
            {roles.length > 0 ? (
              <span className="ms-2 shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                {t(`roles.${roles[0]}`)}
              </span>
            ) : null}
          </span>
        ) : null}
        <NotificationBell />

        {/* Desktop: controls inline. Mobile: folded into one menu so the bar
            never overflows on narrow screens. */}
        <div className="hidden items-center gap-2 sm:flex">
          <LanguageToggle />
          <ThemeToggle />
          {user ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              aria-label={t("common.signOut")}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild className="sm:hidden">
            <Button variant="ghost" size="icon" aria-label={t("common.menu")}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {user ? (
              <>
                <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
                  {user.email}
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
