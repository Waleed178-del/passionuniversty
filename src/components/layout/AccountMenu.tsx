import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, LayoutDashboard, LogOut, Settings } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { useDirection } from "@/hooks/useDirection";
import { useMyDisplay } from "@/lib/use-my-display";

/**
 * Single auth-aware control for the public navbar.
 * Renders a neutral skeleton while auth resolves so a signed-in user never
 * sees a "Sign in" button flash on hard refresh.
 */
export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const { rtl } = useDirection();
  const display = useMyDisplay(user?.id, user?.email);

  if (loading) {
    return <Skeleton className="h-9 w-24 rounded-lg bg-brand/10" aria-hidden />;
  }

  if (!user) {
    return (
      <Button asChild variant="brandOutline" size="sm" className="px-4">
        <Link to="/auth">
          {t("siteHeader.portal")}
          {!compact && <ArrowUpRight className="ms-1 h-3.5 w-3.5 rtl:-scale-x-100" />}
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-lg border border-line bg-white pe-3 ps-1 text-sm text-brand hover:border-brand hover:bg-brand/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          aria-label={t("nav.profile")}
        >
          <Avatar className="h-6 w-6">
            {display.avatar && <AvatarImage src={display.avatar} alt="" />}
            <AvatarFallback className="bg-brand text-[10px] font-semibold uppercase text-white">
              {display.initials}
            </AvatarFallback>
          </Avatar>
          {!compact && <span className="max-w-[10rem] truncate">{display.label}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={rtl ? "start" : "end"} className="w-56">
        <DropdownMenuLabel className="truncate text-start">{display.label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/dashboard" className="flex items-center gap-2">
            <LayoutDashboard className="h-4 w-4" />
            {t("nav.dashboard")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings" className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            {t("nav.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5">
          <LanguageToggle />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await signOut();
            void navigate({ to: "/" });
          }}
          className="flex items-center gap-2"
        >
          <LogOut className="h-4 w-4" />
          {t("common.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
