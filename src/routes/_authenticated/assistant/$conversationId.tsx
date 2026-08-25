import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/common/PageHeader";
import { AssistantChat } from "@/components/rag/AssistantChat";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { EmptyState } from "@/components/common/EmptyState";
import { useAuth } from "@/contexts/AuthContext";
import { ASSISTANT_ROLES } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/assistant/$conversationId")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AssistantConversationPage,
  head: () => ({
    meta: [
      { title: "Conversation — PIU Assistant" },
      {
        name: "description",
        content:
          "Continue a saved conversation with the Passion International University assistant, with cited knowledge-base sources.",
      },
      { property: "og:title", content: "Conversation — PIU Assistant" },
      {
        property: "og:description",
        content: "Continue a saved PIU Assistant conversation with cited sources.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AssistantConversationPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const { conversationId } = Route.useParams();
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
      <AssistantChat key={conversationId} conversationId={conversationId} />
    </>
  );
}
