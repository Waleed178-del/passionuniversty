/**
 * Course detail — المحاضرات والمواد (م11 ب5).
 *
 * Read-only in Phase A: material can be opened, nothing can be uploaded. What
 * the student may see is decided by row level security on `course_content`.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FileText, PlayCircle } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { MCard, MRow, MScreen, MState } from "./-lib/shell";
import { useMobileCourseDetail } from "./-lib/queries";
import { FileLink } from "@/components/common/FileUpload";

export const Route = createFileRoute("/m/courses/$courseId")({
  head: () => ({ meta: [
    { title: "My Course Materials — Passion International University" },
    { name: "description", content: "Student course lectures and assignments." },
    { property: "og:title", content: "My Course Materials — Passion International University" },
    { property: "og:description", content: "Student course lectures and assignments." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileCourseDetail,
});

function MobileCourseDetail() {
  const { t } = useTranslation();
  const { courseId } = Route.useParams();
  const detail = useMobileCourseDetail(courseId);
  const c = detail.data;

  return (
    <MScreen title={c?.title ?? t("m.courses.title")} subtitle={c?.code ?? null} back="/m/courses">
      <MState
        loading={detail.isLoading}
        error={detail.error}
        empty={!c}
        emptyText={t("m.courses.notFound")}
      >
        <MCard>
          <MRow label={t("sis.credits")} value={c?.credits ?? "—"} />
          <MRow
            label={t("m.courses.instructor")}
            value={c?.instructors.length ? c.instructors.join(", ") : "—"}
          />
        </MCard>

        {c?.description ? (
          <MCard title={t("m.courses.about")}>
            <p className="text-sm text-muted-foreground">{c.description}</p>
          </MCard>
        ) : null}

        <MCard title={t("m.courses.lectures")}>
          {c && c.content.length > 0 ? (
            <ul className="space-y-2">
              {c.content.map((item) => {
                const href = item.videoUrl || item.fileUrl;
                const Icon = item.videoUrl ? PlayCircle : FileText;
                return (
                  <li key={item.id} className="border-b border-border/60 pb-2 last:border-b-0">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-foreground">{item.title}</span>
                        {item.unit ? (
                          <span className="block text-xs text-muted-foreground">{item.unit}</span>
                        ) : null}
                      </span>
                      {href ? (
                        <FileLink value={href}>
                          {t("m.courses.open")}
                        </FileLink>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("m.courses.noLectures")}</p>
          )}
        </MCard>

        <MCard title={t("m.courses.assignments")}>
          {c && c.assignments.length > 0 ? (
            <ul className="space-y-2">
              {c.assignments.map((a) => (
                <li key={a.id} className="border-b border-border/60 pb-2 last:border-b-0">
                  <span className="block text-sm text-foreground">{a.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}
                    {a.maxScore ? ` · ${a.maxScore}` : ""}
                  </span>
                </li>
              ))}
              <li className="pt-1 text-xs text-muted-foreground">{t("m.courses.submitOnWeb")}</li>
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("m.courses.noAssignments")}</p>
          )}
        </MCard>
      </MState>
    </MScreen>
  );
}
