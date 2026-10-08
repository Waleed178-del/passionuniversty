/** Home — معلومات الطالب (م11 ب5) plus a link into the admission decision. */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { MCard, MRow, MScreen, MState } from "./-lib/shell";
import { useMobileCourses, useMobileNotifications, useMobileProfile } from "./-lib/queries";

export const Route = createFileRoute("/m/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileHome,
});

function MobileHome() {
  const { t } = useTranslation();
  const profile = useMobileProfile();
  const courses = useMobileCourses();
  const notifications = useMobileNotifications();
  const unread = (notifications.data ?? []).filter((n) => !n.readAt).length;
  const p = profile.data;

  return (
    <MScreen title={t("m.home.title")} subtitle={p?.termName ?? null}>
      <MState loading={profile.isLoading} error={profile.error}>
        <MCard>
          <p className="text-lg font-bold text-foreground">{p?.fullName || t("m.home.student")}</p>
          <p className="text-xs text-muted-foreground">{p?.email}</p>
          <div className="mt-3">
            <MRow label={t("sis.studentNumber")} value={p?.studentNumber ?? "—"} />
            <MRow label={t("sis.faculty")} value={p?.facultyName ?? "—"} />
            <MRow label={t("sis.program")} value={p?.programName ?? "—"} />
            <MRow label={t("m.home.stage")} value={p?.academicStage ?? "—"} />
            <MRow
              label={t("m.home.enrolledAt")}
              value={p?.enrolledAt ? new Date(p.enrolledAt).toLocaleDateString() : "—"}
            />
          </div>
        </MCard>

        <Link to="/m/admission" className="block">
          <MCard className="flex items-center justify-between">
            <span>
              <span className="block text-sm font-semibold text-foreground">
                {t("m.admission.title")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {p?.admissionStatus
                  ? t(`admissionStatus.${p.admissionStatus}`)
                  : t("m.state.empty")}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180"
              aria-hidden
            />
          </MCard>
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <MCard>
            <p className="text-2xl font-bold text-foreground">{(courses.data ?? []).length}</p>
            <p className="text-xs text-muted-foreground">{t("m.home.coursesCount")}</p>
          </MCard>
          <MCard>
            <p className="text-2xl font-bold text-foreground">{unread}</p>
            <p className="text-xs text-muted-foreground">{t("m.home.unread")}</p>
          </MCard>
        </div>
      </MState>
    </MScreen>
  );
}
