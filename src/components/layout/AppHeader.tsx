import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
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
    <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur">
      <SidebarTrigger />
      <GlobalSearch />
      <div className="flex flex-1 items-center justify-end gap-2">
        {user ? (
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {user.email}
            {roles.length > 0 ? (
              <span className="ms-2 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                {t(`roles.${roles[0]}`)}
              </span>
            ) : null}
          </span>
        ) : null}
        <NotificationBell />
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
    </header>
  );
}
