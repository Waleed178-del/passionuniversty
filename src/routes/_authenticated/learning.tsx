import { LearningScopeEditor } from "@/components/lms/LearningScopeEditor";
import { ListSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { FileUpload, FileLink } from "@/components/common/FileUpload";
import { MEDIA_BUCKET } from "@/lib/storage";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Check, FileText, Film, Paperclip, Plus, Trash2, Undo2 } from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses, useStudentId } from "@/lib/lms";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LessonVideo } from "@/components/common/LessonVideo";
import {
  useCourseContentIds,
  useMyCourseProgress,
  useRosterProgress,
  useSaveLessonProgress,
  type LessonProgressRow,
} from "@/lib/progress";

import type { Database } from "@/integrations/supabase/types";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { OfflineReading } from "@/components/lms/OfflineReading";
import { LearningScope, type LearningScopeValue } from "@/components/lms/LearningScope";

export const Route = createFileRoute("/_authenticated/learning")({
  head: () => ({
    meta: [
      { title: "Learning — Passion International University" },
      { name: "description", content: "Course lessons and materials for enrolled students." },
      { property: "og:title", content: "Learning — Passion International University" },
      {
        property: "og:description",
        content: "Course lessons and materials for enrolled students.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: LearningPage,
});

type ContentType = Database["public"]["Enums"]["content_type"];
type Content = {
  id: string;
  course_id: string;
  type: ContentType;
  title_ar: string;
  title_en: string | null;
  body: string | null;
  file_url: string | null;
  video_url: string | null;
  order: number;
  term_id: string | null;
  target_student_ids: string[] | null;
};

function LearningPage() {
  const { t, i18n } = useTranslation();
  const { user, hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["teacher", "trainer", "staff", "super_admin"]);
  const isStudent = hasAnyRole(["student"]);
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [courseId, setCourseId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  const { data: courses = [], isLoading: coursesLoading } = useAccessibleCourses();

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["course-content", courseId, page, limit],
    enabled: !!courseId,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("course_content")
        .select("*", { count: "exact" })
        .eq("course_id", courseId)
        .order("order")
        .range(from, to);
      if (error) throw error;
      return { rows: data as Content[], total: count ?? 0 };
    },
  });
  const content = data?.rows ?? [];
  const meta = paginationMeta(page, limit, data?.total ?? 0);

  const { data: studentId } = useStudentId();
  const { data: courseContentIds = [] } = useCourseContentIds(courseId || null);
  const myProgress = useMyCourseProgress(
    courseId || null,
    courseContentIds,
    isStudent && !!studentId,
  );
  const saveProgress = useSaveLessonProgress(courseId || null);
  const roster = useRosterProgress(courseId || null, canManage && !!courseId);
  const completedCount = courseContentIds.filter(
    (id) => myProgress.data?.[id]?.state === "completed",
  ).length;

  // The next sort position must consider every row, not just the visible page.
  const { data: maxOrder = 0 } = useQuery({
    queryKey: ["course-content-max-order", courseId],
    enabled: !!courseId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_content")
        .select("order")
        .eq("course_id", courseId)
        .order("order", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.order ?? 0;
    },
  });

  const create = useMutation({
    mutationFn: async (row: Omit<Content, "id">) => {
      const { error } = await db("course_content").insert({ ...row, created_by: user?.id ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-content", courseId] });
      qc.invalidateQueries({ queryKey: ["course-content-max-order", courseId] });
      qc.invalidateQueries({ queryKey: ["course-content-ids", courseId] });
      setOpen(false);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("course_content").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-content", courseId] });
      qc.invalidateQueries({ queryKey: ["course-content-max-order", courseId] });
      qc.invalidateQueries({ queryKey: ["course-content-ids", courseId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (coursesLoading)
    return (
      <div className="p-4">
        <ListSkeleton />
      </div>
    );
  if (courses.length === 0)
    return (
      <>
        <PageHeader title={t("nav.learning")} />
        <EmptyState title={t("lms.noCourses")} />
      </>
    );

  return (
    <>
      <PageHeader
        title={t("nav.learning")}
        description={t("lms.myCourses")}
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={courseId}
              onValueChange={(v) => {
                setCourseId(v);
                reset();
              }}
            >
              <SelectTrigger className="w-64">
                <SelectValue placeholder={t("lms.selectCourse")} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {pick(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage && courseId && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4 me-1" />
                    {t("lms.addContent")}
                  </Button>
                </DialogTrigger>
                <ContentDialog
                  courseId={courseId}
                  nextOrder={maxOrder + 1}
                  onSubmit={(r) => create.mutate(r)}
                  pending={create.isPending}
                />
              </Dialog>
            )}
          </div>
        }
      />

      {courseId && (
        <OfflineReading
          courseId={courseId}
          courseLabel={(() => {
            const c = courses.find((x) => x.id === courseId);
            return c ? `${c.code} — ${pick(c)}` : courseId;
          })()}
        />
      )}

      {courseId && isStudent && courseContentIds.length > 0 && (
        <div className="mt-4 space-y-2 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{t("lms.progress")}</span>
            <span className="text-muted-foreground">
              {t("lms.completeOf", { done: completedCount, total: courseContentIds.length })}
            </span>
          </div>
          <Progress
            value={courseContentIds.length ? (completedCount / courseContentIds.length) * 100 : 0}
          />
        </div>
      )}

      {!courseId ? (
        <EmptyState title={t("lms.selectCourse")} />
      ) : isLoading ? (
        <div className="p-4">
          <ListSkeleton rows={3} />
        </div>
      ) : content.length === 0 ? (
        <EmptyState title={t("lms.noContent")} />
      ) : (
        <div className="mt-4 space-y-3">
          {content.map((c) => (
            <ContentCard
              key={c.id}
              item={c}
              canManage={canManage}
              isStudent={isStudent && !!studentId}
              progress={myProgress.data?.[c.id]}
              onDelete={() => {
                if (confirm(t("sis.confirmDelete"))) del.mutate(c.id);
              }}
              onToggleComplete={() => {
                if (!studentId) return;
                saveProgress.mutate({
                  studentId,
                  contentId: c.id,
                  state:
                    myProgress.data?.[c.id]?.state === "completed" ? "in_progress" : "completed",
                });
              }}
              onVideoProgress={(positionSeconds) => {
                if (!studentId) return;
                saveProgress.mutate({ studentId, contentId: c.id, positionSeconds });
              }}
              onVideoEnded={() => {
                if (!studentId) return;
                saveProgress.mutate({ studentId, contentId: c.id, state: "completed" });
              }}
            />
          ))}
          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={setLimit}
            isFetching={isFetching}
          />
        </div>
      )}

      {canManage && courseId && (
        <div className="mt-6 rounded-lg border border-border bg-card">
          <h3 className="border-b border-border p-4 text-sm font-semibold">
            {t("lms.rosterProgress")}
          </h3>
          {(roster.data ?? []).length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {t("lms.noEnrolledStudents")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("sis.studentNumber")}</TableHead>
                    <TableHead>{t("sis.student")}</TableHead>
                    <TableHead className="w-1/2">{t("lms.progress")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.data!.map((r) => (
                    <TableRow key={r.studentId}>
                      <TableCell className="font-mono text-xs">{r.studentNumber}</TableCell>
                      <TableCell className="text-sm">
                        {i18n.language.startsWith("ar")
                          ? r.nameAr || r.nameEn
                          : r.nameEn || r.nameAr}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress
                            value={r.total ? (r.completed / r.total) * 100 : 0}
                            className="h-2"
                          />
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {t("lms.completeOf", { done: r.completed, total: r.total })}
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function ContentCard({
  item,
  canManage,
  isStudent,
  progress,
  onDelete,
  onToggleComplete,
  onVideoProgress,
  onVideoEnded,
}: {
  item: Content;
  canManage: boolean;
  isStudent: boolean;
  progress?: LessonProgressRow;
  onDelete: () => void;
  onToggleComplete?: () => void;
  onVideoProgress?: (positionSeconds: number) => void;
  onVideoEnded?: () => void;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const Icon = item.type === "video" ? Film : item.type === "file" ? Paperclip : FileText;
  const completed = progress?.state === "completed";
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-primary/10 p-2 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>
                {t(`contentType.${item.type}`)} · #{item.order}
              </span>
              {isStudent && progress?.state === "completed" && <Badge>{t("lms.completed")}</Badge>}
              {isStudent && progress?.state === "in_progress" && (
                <Badge variant="outline">{t("lms.inProgress")}</Badge>
              )}
            </div>
            <h3 className="font-semibold">{pick(item)}</h3>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {canManage && (
            <LearningScopeEditor
              table="course_content"
              id={item.id}
              courseId={item.course_id}
              initial={{ term_id: item.term_id, target_student_ids: item.target_student_ids }}
            />
          )}
          {isStudent && (
            <Button
              size="sm"
              variant={completed ? "ghost" : "outline"}
              onClick={onToggleComplete}
              className="gap-1.5"
            >
              {completed ? (
                <>
                  <Undo2 className="h-4 w-4" />
                  {t("lms.undoComplete")}
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  {t("lms.markComplete")}
                </>
              )}
            </Button>
          )}
          {canManage && (
            <Button size="icon" variant="ghost" onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      {item.body && (
        <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/90">{item.body}</p>
      )}
      {item.video_url &&
        (isStudent ? (
          <div className="mt-3">
            <LessonVideo
              value={item.video_url}
              resumeAt={progress?.position_seconds ?? 0}
              onProgress={onVideoProgress}
              onEnded={onVideoEnded}
            />
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <FileLink value={item.video_url}>{t("lms.watchVideo")}</FileLink>
          </div>
        ))}
      {item.file_url && (
        <div className="mt-3 flex gap-2">
          <FileLink value={item.file_url}>{t("lms.downloadFile")}</FileLink>
        </div>
      )}
    </div>
  );
}

function ContentDialog({
  courseId,
  nextOrder,
  onSubmit,
  pending,
}: {
  courseId: string;
  nextOrder: number;
  onSubmit: (r: Omit<Content, "id">) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<ContentType>("text");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [body, setBody] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [order, setOrder] = useState(String(nextOrder));
  const [scope, setScope] = useState<LearningScopeValue>({
    term_id: null,
    target_student_ids: null,
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("lms.addContent")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <LearningScope courseId={courseId} value={scope} onChange={setScope} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("lms.contentType")}</Label>
            <Select value={type} onValueChange={(v) => setType(v as ContentType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["text", "file", "video", "mixed"] as ContentType[]).map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {t(`contentType.${tp}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("lms.order")}</Label>
            <Input type="number" value={order} onChange={(e) => setOrder(e.target.value)} />
          </div>
        </div>
        <div>
          <Label>{t("sis.titleAr")}</Label>
          <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.titleEn")}</Label>
          <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </div>
        {(type === "text" || type === "mixed") && (
          <div>
            <Label>{t("lms.body")}</Label>
            <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
        )}
        {(type === "file" || type === "mixed") && (
          <div>
            <Label>{t("lms.fileUrl")}</Label>
            <FileUpload
              bucket={MEDIA_BUCKET}
              folder={`course/${courseId}`}
              value={fileUrl}
              onChange={setFileUrl}
            />
          </div>
        )}
        {(type === "video" || type === "mixed") && (
          <div>
            <Label>{t("lms.videoUrl")}</Label>
            <FileUpload
              bucket={MEDIA_BUCKET}
              folder={`course/${courseId}`}
              value={videoUrl}
              onChange={setVideoUrl}
              accept="video/mp4"
            />
          </div>
        )}
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !titleAr || scope.target_student_ids?.length === 0}
          onClick={() =>
            onSubmit({
              course_id: courseId,
              ...scope,
              type,
              title_ar: titleAr,
              title_en: titleEn || null,
              body: body || null,
              file_url: fileUrl || null,
              video_url: videoUrl || null,
              order: Number(order) || nextOrder,
            })
          }
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
