/**
 * More — profile view, language, theme and sign out. Nothing else in Phase A.
 *
 * Sign out clears every cache this surface may have created, so academic data
 * cannot outlive the session on a shared phone.
 */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { useAuth } from "@/contexts/AuthContext";
import { MCard, MRow, MScreen, MState } from "./-lib/shell";
import { useMobileProfile } from "./-lib/queries";

export const Route = createFileRoute("/m/more")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileMore,
});

async function purgeCaches() {
  if (typeof caches === "undefined") return;
  const keys = await caches.keys();
  await Promise.allSettled(keys.filter((k) => k.startsWith("piu-")).map((k) => caches.delete(k)));
}

function MobileMore() {
  const { t } = useTranslation();
  const profile = useMobileProfile();
  const { signOut } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const p = profile.data;

  async function handleSignOut() {
    await purgeCaches();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <MScreen title={t("m.more.title")}>
      <MState loading={profile.isLoading} error={profile.error}>
        <MCard title={t("m.more.profile")}>
          <MRow label={t("sis.nameAr")} value={p?.fullName ?? "—"} />
          <MRow label={t("m.more.email")} value={p?.email ?? "—"} />
          <MRow label={t("sis.studentNumber")} value={p?.studentNumber ?? "—"} />
          <MRow label={t("sis.program")} value={p?.programName ?? "—"} />
        </MCard>

        <MCard title={t("m.more.preferences")}>
          <div className="flex items-center justify-between py-1">
            <span className="text-sm text-muted-foreground">{t("common.language")}</span>
            <LanguageToggle />
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-sm text-muted-foreground">{t("m.more.theme")}</span>
            <ThemeToggle />
          </div>
        </MCard>

        <MCard>
          <Link to="/m/admission" className="text-sm font-medium text-primary">
            {t("m.admission.title")}
          </Link>
        </MCard>

        <Button variant="destructive" className="w-full" onClick={handleSignOut}>
          <LogOut className="me-2 h-4 w-4" aria-hidden />
          {t("m.more.signOut")}
        </Button>
      </MState>
    </MScreen>
  );
}
