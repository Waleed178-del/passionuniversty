import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/common/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/dashboard")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Dashboard,
});

function Dashboard() {
  const { t } = useTranslation();
  const { user, roles } = useAuth();

  return (
    <>
      <PageHeader
        title={t("nav.dashboard")}
        description={user?.email ?? ""}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-6">
          <div className="text-xs text-muted-foreground">{t("nav.profile")}</div>
          <div className="mt-2 text-lg font-semibold">{user?.email}</div>
          <div className="mt-2 flex flex-wrap gap-1">
            {roles.map((r) => (
              <span
                key={r}
                className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
              >
                {t(`roles.${r}`)}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <div className="text-xs text-muted-foreground">{t("nav.notifications")}</div>
          <div className="mt-2 text-2xl font-bold">0</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <div className="text-xs text-muted-foreground">{t("nav.requests")}</div>
          <div className="mt-2 text-2xl font-bold">0</div>
        </div>
      </div>
      </>
  );
}
