import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/common/PageHeader";
import { AssistantChat } from "@/components/rag/AssistantChat";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { EmptyState } from "@/components/common/EmptyState";
import { useAuth } from "@/contexts/AuthContext";
import { ASSISTANT_ROLES } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/assistant/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AssistantIndexPage,
  head: () => ({
    meta: [
      { title: "PIU Assistant — Ask about admissions, courses and rules" },
      {
        name: "description",
        content:
          "Chat with the Passion International University assistant for grounded answers about admissions, programs, courses and academic regulations.",
      },
      { property: "og:title", content: "PIU Assistant" },
      {
        property: "og:description",
        content: "Grounded answers about PIU admissions, programs and academic regulations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AssistantIndexPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  if (!hasAnyRole(ASSISTANT_ROLES)) {
    return (
      <>
        <PageHeader title={t("assistant.title")} description={t("assistant.subtitle")} />
        <EmptyState title={t("common.noPermission")} description={t("assistant.noAccess")} />
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("assistant.title")} description={t("assistant.subtitle")} />
      <AssistantChat />
    </>
  );
}
