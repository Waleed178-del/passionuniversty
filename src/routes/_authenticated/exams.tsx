import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export const Route = createFileRoute("/_authenticated/exams")({
  component: ExamsPage,
});

function ExamsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t("nav.exams")} />
      <EmptyState phase={4} />
    </>
  );
}
