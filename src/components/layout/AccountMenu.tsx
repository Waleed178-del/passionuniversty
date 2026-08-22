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
    return <Skeleton className="h-8 w-24 rounded-full bg-white/15" aria-hidden />;
  }

  if (!user) {
    return (
      <Button
        asChild
        size="sm"
        className="rounded-full bg-white px-4 text-[#0b1226] hover:bg-white/90"
      >
        <Link to="/auth">
          {t("common.signIn")}
          {!compact && <ArrowUpRight className="ms-1 h-3.5 w-3.5" />}
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-8 items-center gap-2 rounded-full border border-white/20 bg-white/10 pe-3 ps-1 text-sm text-white hover:bg-white/20"
          aria-label={t("nav.profile")}
        >
          <Avatar className="h-6 w-6">
            {display.avatar && <AvatarImage src={display.avatar} alt="" />}
            <AvatarFallback className="bg-white text-[10px] font-semibold uppercase text-[#0b1226]">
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
