import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CloudOff, Download, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import {
  isStale,
  listOfflineCourses,
  loadOfflineCourse,
  readableLessons,
  removeOfflineCourse,
  saveOfflineCourse,
  type OfflineCourse,
} from "@/lib/offline-lessons";

/**
 * Saving a course keeps its written lessons in this browser so they can be read
 * without a connection. Files and videos are never copied.
 */
export function OfflineReading({
  courseId,
  courseLabel,
}: {
  courseId: string;
  courseLabel: string;
}) {
  const { t, i18n } = useTranslation();
  const online = useOnlineStatus();
  const isArabic = i18n.language.startsWith("ar");
  const [saved, setSaved] = useState<OfflineCourse[]>([]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setSaved(listOfflineCourses());
  }, []);

  const current = courseId ? saved.find((c) => c.courseId === courseId) : undefined;

  const save = async () => {
    if (!courseId) return;
    setPending(true);
    try {
      const { data, error } = await supabase
        .from("course_content")
        .select("id, order, title_ar, title_en, body")
        .eq("course_id", courseId)
        .order("order");
      if (error) throw error;
      const lessons = readableLessons(data ?? []);
      if (lessons.length === 0) {
        toast.error(t("offline.nothingToSave"));
        return;
      }
      saveOfflineCourse({
        courseId,
        courseLabel,
        savedAt: new Date().toISOString(),
        lessons,
      });
      setSaved(listOfflineCourses());
      toast.success(t("offline.saved", { count: lessons.length }));
    } catch {
      toast.error(t("offline.saveFailed"));
    } finally {
      setPending(false);
    }
  };

  const forget = (id: string) => {
    removeOfflineCourse(id);
    setSaved(listOfflineCourses());
  };

  const offlineCourse = !online && courseId ? loadOfflineCourse(courseId) : null;

  return (
    <div className="mt-4 space-y-3">
      {!online && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-4 text-sm">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="space-y-1">
            <p className="font-medium">{t("offline.offlineTitle")}</p>
            <p className="text-muted-foreground">{t("offline.offlineBody")}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-4">
        <CloudOff className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium">{t("offline.title")}</span>
        <span className="text-sm text-muted-foreground">{t("offline.intro")}</span>
        <div className="ms-auto flex items-center gap-2">
          {current && (
            <Badge variant={isStale(current.savedAt) ? "outline" : "secondary"}>
              {t("offline.savedAt", {
                date: new Date(current.savedAt).toLocaleDateString(i18n.language),
              })}
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={save}
            disabled={!courseId || !online || pending}
          >
            <Download className="h-4 w-4 me-1" />
            {current ? t("offline.refresh") : t("offline.save")}
          </Button>
        </div>
      </div>

      {saved.length > 0 && (
        <div className="rounded-lg border border-border bg-card">
          <h3 className="border-b border-border p-3 text-sm font-semibold">
            {t("offline.savedCourses")}
          </h3>
          <ul className="divide-y divide-border">
            {saved.map((c) => (
              <li key={c.courseId} className="flex items-center gap-2 p-3 text-sm">
                <span>{c.courseLabel}</span>
                <span className="text-muted-foreground">
                  {t("offline.lessonCount", { count: c.lessons.length })}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="ms-auto"
                  aria-label={t("offline.forget")}
                  onClick={() => forget(c.courseId)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {offlineCourse && (
        <div className="space-y-3">
          {offlineCourse.lessons.map((l) => (
            <article key={l.id} className="rounded-lg border border-border bg-card p-4">
              <h3 className="font-medium">{isArabic ? l.title_ar : l.title_en || l.title_ar}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{l.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
