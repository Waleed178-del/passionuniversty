import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-10 text-center">
      <div className="mb-4 rounded-full bg-primary/10 p-4 text-primary">
        <Sparkles className="h-6 w-6" />
      </div>
      <h2 className="text-xl font-semibold text-foreground">{title ?? t("empty.title")}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {description ?? t("empty.body")}
      </p>
      {action ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{action}</div>
      ) : null}
    </div>
  );
}

/**
 * Shown when the signed-in user has no linked student record. Never a dead
 * end: always offers a way to reach the registrar and a path back.
 */
export function NoStudentRecordState() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t("documents.noStudentRecord")}
      description={t("dash.noStudentRecordHint")}
      action={
        <>
          <Button asChild>
            <Link to="/requests" search={{ request: undefined }}>
              {t("dash.contactRegistrar")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/dashboard">{t("dash.backToDashboard")}</Link>
          </Button>
        </>
      }
    />
  );
}
