import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";

interface Props {
  title?: string;
  description?: string;
  phase?: number;
}

export function EmptyState({ title, description, phase }: Props) {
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
      {phase ? (
        <span className="mt-4 inline-flex items-center rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
          {t("common.phase", { n: phase })}
        </span>
      ) : null}
    </div>
  );
}
