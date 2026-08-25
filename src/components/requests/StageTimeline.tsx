import { useTranslation } from "react-i18next";
import { Check, Circle, Dot } from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import type { StageDef } from "@/lib/requests-workflow.server";

type HistoryRow = {
  id: string;
  stage: string;
  from_stage: string | null;
  to_stage: string | null;
  action: string;
  decision: string | null;
  note: string | null;
  created_at: string;
};

/**
 * Shows where a request sits in its configured chain plus the audit trail of
 * every decision, so a student can see who is holding it and why.
 */
export function StageTimeline({
  chain,
  currentStage,
  status,
  history,
  nameOf,
}: {
  chain: StageDef[];
  currentStage: string;
  status: string;
  history: HistoryRow[];
  nameOf: (id: string | null | undefined) => string;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const currentIndex = chain.findIndex((s) => s.stage_key === currentStage);
  const finished = status === "approved" || status === "closed";

  return (
    <div className="space-y-4">
      <ol className="space-y-2">
        {chain.map((stage, i) => {
          const done = finished || i < currentIndex;
          const active = !finished && i === currentIndex;
          return (
            <li key={stage.id} className="flex items-start gap-2 text-sm">
              <span className="mt-0.5">
                {done ? (
                  <Check className="h-4 w-4 text-primary" />
                ) : active ? (
                  <Dot className="h-4 w-4 text-primary" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
              </span>
              <span
                className={
                  active ? "font-semibold text-foreground" : done ? "" : "text-muted-foreground"
                }
              >
                {pick({ name_ar: stage.label_ar, name_en: stage.label_en })}
                {stage.approver_role != null && stage.sla_days != null && (
                  <span className="ms-2 text-xs text-muted-foreground">
                    {t(`roles.${stage.approver_role}`)} ·{" "}
                    {t("requests.slaDays", { count: stage.sla_days })}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="space-y-2">
        <div className="text-sm font-medium">{t("requests.history")}</div>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">—</p>
        ) : (
          history.map((h) => (
            <div key={h.id} className="rounded-md border border-border p-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {t(`requests.action.${h.action}`, { defaultValue: h.action })}
                  {h.from_stage && h.to_stage && h.from_stage !== h.to_stage
                    ? ` · ${h.from_stage} → ${h.to_stage}`
                    : ` · ${h.stage}`}
                </span>
                <span>
                  {nameOf((h as any).actor_id)} · {new Date(h.created_at).toLocaleString()}
                </span>
              </div>
              {h.note && <p className="mt-1 whitespace-pre-wrap">{h.note}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
