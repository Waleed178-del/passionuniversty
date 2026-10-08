/** Notifications — إشعارات LMS و Requests فقط (م1 ب5). */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { MCard, MScreen, MState } from "./-lib/shell";
import { markMobileNotificationRead, useMobileNotifications } from "./-lib/queries";

export const Route = createFileRoute("/m/notifications")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileNotifications,
});

function MobileNotifications() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const notifications = useMobileNotifications();
  const items = notifications.data ?? [];

  const markRead = useMutation({
    mutationFn: markMobileNotificationRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["m", "notifications"] }),
  });

  return (
    <MScreen title={t("m.notifications.title")} subtitle={t("m.notifications.subtitle")}>
      <MState
        loading={notifications.isLoading}
        error={notifications.error}
        empty={items.length === 0}
        emptyText={t("m.notifications.none")}
      >
        <ul className="space-y-3">
          {items.map((n) => (
            <li key={n.id}>
              <MCard>
                <button
                  type="button"
                  onClick={() => {
                    if (!n.readAt) markRead.mutate(n.id);
                  }}
                  className="w-full text-start"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{n.title}</span>
                      {n.message ? (
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {n.message}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </span>
                    {n.readAt ? null : (
                      <Badge className="shrink-0">{t("m.notifications.new")}</Badge>
                    )}
                  </span>
                </button>
              </MCard>
            </li>
          ))}
        </ul>
      </MState>
    </MScreen>
  );
}
