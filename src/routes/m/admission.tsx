/** Admission status — حالة القبول/المفاضلة (م11 ب5). */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { MCard, MRow, MScreen, MState } from "./-lib/shell";
import { useMobileAdmission, useMobileProfile } from "./-lib/queries";

export const Route = createFileRoute("/m/admission")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileAdmission,
});

function statusTone(status: string | null): "default" | "secondary" | "destructive" {
  if (status === "final_accept" || status === "conditional_accept") return "default";
  if (status === "rejected") return "destructive";
  return "secondary";
}

function MobileAdmission() {
  const { t } = useTranslation();
  const admission = useMobileAdmission();
  const profile = useMobileProfile();
  const a = admission.data;
  const status = a?.status ?? profile.data?.admissionStatus ?? null;

  return (
    <MScreen title={t("m.admission.title")} subtitle={t("m.admission.subtitle")} back="/m">
      <MState
        loading={admission.isLoading || profile.isLoading}
        error={admission.error}
        empty={!a && !status}
        emptyText={t("m.admission.none")}
      >
        <MCard>
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">{t("sis.applicationStatus")}</span>
            <Badge variant={statusTone(status)}>
              {status ? t(`admissionStatus.${status}`) : "—"}
            </Badge>
          </div>
          <MRow label={t("m.admission.applicationNo")} value={a?.applicationNo ?? "—"} />
          <MRow label={t("sis.program")} value={a?.programName ?? profile.data?.programName ?? "—"} />
          <MRow
            label={t("m.admission.decisionDate")}
            value={a?.decisionDate ? new Date(a.decisionDate).toLocaleDateString() : "—"}
          />
          {a?.conditions ? (
            <MRow label={t("m.admission.conditions")} value={a.conditions} />
          ) : null}
          {a?.decisionReason ? (
            <MRow label={t("sis.notes")} value={a.decisionReason} />
          ) : null}
        </MCard>

        <MCard title={t("m.admission.meaning")}>
          <p className="text-sm text-muted-foreground">
            {status === "final_accept"
              ? t("m.admission.acceptedBody")
              : status === "conditional_accept"
                ? t("m.admission.conditionalBody")
                : status === "rejected"
                  ? t("m.admission.rejectedBody")
                  : t("m.admission.pendingBody")}
          </p>
        </MCard>
      </MState>
    </MScreen>
  );
}
