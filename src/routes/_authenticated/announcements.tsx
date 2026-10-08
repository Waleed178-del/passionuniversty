/**
 * Announcements.
 *
 * Two audiences on one page: authors (teachers for their own courses, admins
 * for anything) get the composer and their own list including scheduled items;
 * everybody else gets the read-time inbox, which the database resolves by
 * enrolment rather than by a fan-out copy.
 */
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MessageSquare, Pencil, Plus, Send, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ApprovalQueue } from "@/components/admin/ApprovalQueue";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import {
  announcementCourses,
  announcementThreads,
  deleteAnnouncement,
  listAnnouncements,
  replyToAnnouncement,
  saveAnnouncement,
} from "@/lib/announcements.functions";

export const Route = createFileRoute("/_authenticated/announcements")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Course Announcements | Passion International University" },
      {
        name: "description",
        content:
          "Compose and read course and campus-wide announcements: bilingual notices, scheduled publishing and enrolment-based visibility.",
      },
      { property: "og:title", content: "Course Announcements | Passion International University" },
      {
        property: "og:description",
        content:
          "Teacher announcement composer and student announcement inbox for the university platform.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnnouncementsPage,
});

type Draft = {
  id?: string;
  audience: "course" | "all_students";
  courseId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  replyAllowed: boolean;
  publishAt: string;
  expiresAt: string;
};

const EMPTY: Draft = {
  audience: "course",
  courseId: "",
  titleAr: "",
  titleEn: "",
  bodyAr: "",
  bodyEn: "",
  replyAllowed: false,
  publishAt: "",
  expiresAt: "",
};

/** `datetime-local` gives a value without a zone; treat it as local time. */
function toIso(value: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function AnnouncementsPage() {
  const { t, i18n } = useTranslation();
  const arabic = i18n.language.startsWith("ar");
  const { hasAnyRole } = useAuth();
  const qc = useQueryClient();

  const canAuthor = hasAnyRole([
    "teacher",
    "trainer",
    "staff",
    "registrar",
    "admin",
    "super_admin",
  ]);
  const [scope, setScope] = useState<"inbox" | "mine">(canAuthor ? "mine" : "inbox");
  const [draft, setDraft] = useState<Draft | null>(null);

  const fetchList = useServerFn(listAnnouncements);
  const fetchCourses = useServerFn(announcementCourses);
  const save = useServerFn(saveAnnouncement);
  const remove = useServerFn(deleteAnnouncement);

  const list = useQuery({
    queryKey: ["announcements", scope],
    queryFn: () => fetchList({ data: { scope, limit: 50 } }),
  });

  const courses = useQuery({
    queryKey: ["announcement-courses"],
    enabled: canAuthor,
    queryFn: () => fetchCourses(),
  });

  const saveMutation = useMutation({
    mutationFn: (value: Draft) =>
      save({
        data: {
          ...(value.id ? { id: value.id } : {}),
          audience: value.audience,
          courseId: value.audience === "course" ? value.courseId : null,
          titleAr: value.titleAr.trim(),
          titleEn: value.titleEn.trim(),
          bodyAr: value.bodyAr.trim(),
          bodyEn: value.bodyEn.trim(),
          replyAllowed: value.replyAllowed,
          publishAt: toIso(value.publishAt),
          expiresAt: toIso(value.expiresAt) ?? null,
        },
      }),
    onSuccess: (result) => {
      setDraft(null);
      if (result.pending) toast.success(t("announce.broadcastRequested"));
      else toast.success(t("announce.saved", { count: result.notified }));
      void qc.invalidateQueries({ queryKey: ["announcements"] });
    },

    onError: (error: Error) => toast.error(t(`errors.${error.message}`, t("announce.saveFailed"))),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success(t("announce.deleted"));
      void qc.invalidateQueries({ queryKey: ["announcements"] });
    },
    onError: (error: Error) => toast.error(t(`errors.${error.message}`, t("announce.saveFailed"))),
  });

  const courseOptions = useMemo(() => courses.data?.courses ?? [], [courses.data]);
  const rows = list.data ?? [];

  return (
    <>
      <PageHeader
        title={t("announce.title")}
        description={t("announce.subtitle")}
        actions={
          canAuthor ? (
            <Button size="sm" onClick={() => setDraft({ ...EMPTY })}>
              <Plus className="me-2 h-4 w-4" />
              {t("announce.new")}
            </Button>
          ) : null
        }
      />

      {canAuthor && (
        <Tabs
          value={scope}
          onValueChange={(value) => setScope(value as "inbox" | "mine")}
          className="mb-4"
        >
          <TabsList>
            <TabsTrigger value="mine">{t("announce.tabs.mine")}</TabsTrigger>
            <TabsTrigger value="inbox">{t("announce.tabs.inbox")}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {scope === "mine" && (
        <div className="mb-4">
          <ApprovalQueue
            actionKeys={["announcement.broadcast_all"]}
            titleKey="announce.awaitingApproval"
            compact
            hideWhenEmpty
          />
        </div>
      )}

      {list.isPending ? (
        <ListSkeleton rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("announce.empty")} description={t("announce.emptyBody")} />
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const scheduled = new Date(row.publish_at).getTime() > Date.now();
            return (
              <Card key={row.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">
                      {arabic ? row.title_ar : row.title_en}
                    </CardTitle>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.course
                        ? `${row.course.code} · ${arabic ? row.course.title_ar : row.course.title_en}`
                        : t("announce.allStudents")}
                      {" · "}
                      {new Date(row.publish_at).toLocaleString(i18n.language)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {scheduled && <Badge variant="outline">{t("announce.scheduled")}</Badge>}
                    {!row.notified_at && !scheduled && (
                      <Badge variant="secondary">{t("announce.pendingFanout")}</Badge>
                    )}
                    {scope === "mine" && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("common.edit")}
                          onClick={() =>
                            setDraft({
                              id: row.id,
                              audience: row.audience === "course" ? "course" : "all_students",
                              courseId: row.course_id ?? "",
                              titleAr: row.title_ar,
                              titleEn: row.title_en,
                              bodyAr: row.body_ar,
                              bodyEn: row.body_en,
                              replyAllowed: row.reply_allowed,
                              publishAt: "",
                              expiresAt: "",
                            })
                          }
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("common.delete")}
                          onClick={() => deleteMutation.mutate(row.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-muted-foreground">
                  <p className="whitespace-pre-wrap">{arabic ? row.body_ar : row.body_en}</p>
                  {row.reply_allowed &&
                    (scope === "mine" ? (
                      <ThreadList announcementId={row.id} />
                    ) : (
                      <ReplyBox announcementId={row.id} />
                    ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? t("announce.edit") : t("announce.new")}</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("announce.audience")}</Label>
                  <Select
                    value={draft.audience}
                    onValueChange={(value) =>
                      setDraft({ ...draft, audience: value as Draft["audience"] })
                    }
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="course">{t("announce.audienceCourse")}</SelectItem>
                      <SelectItem value="all_students">{t("announce.allStudents")}</SelectItem>
                    </SelectContent>
                  </Select>
                  {draft.audience === "all_students" && !courses.data?.isAdmin && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t("announce.broadcastNeedsApproval")}
                    </p>
                  )}
                </div>

                {draft.audience === "course" && (
                  <div>
                    <Label>{t("announce.course")}</Label>
                    <Select
                      value={draft.courseId}
                      onValueChange={(value) => setDraft({ ...draft, courseId: value })}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder={t("announce.selectCourse")} />
                      </SelectTrigger>
                      <SelectContent>
                        {courseOptions.map((course) => (
                          <SelectItem key={course.id} value={course.id}>
                            {course.code} · {arabic ? course.title_ar : course.title_en}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="title-ar">{t("announce.titleAr")}</Label>
                  <Input
                    id="title-ar"
                    className="mt-1"
                    dir="rtl"
                    value={draft.titleAr}
                    onChange={(event) => setDraft({ ...draft, titleAr: event.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="title-en">{t("announce.titleEn")}</Label>
                  <Input
                    id="title-en"
                    className="mt-1"
                    dir="ltr"
                    value={draft.titleEn}
                    onChange={(event) => setDraft({ ...draft, titleEn: event.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="body-ar">{t("announce.bodyAr")}</Label>
                  <Textarea
                    id="body-ar"
                    className="mt-1 min-h-32"
                    dir="rtl"
                    value={draft.bodyAr}
                    onChange={(event) => setDraft({ ...draft, bodyAr: event.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="body-en">{t("announce.bodyEn")}</Label>
                  <Textarea
                    id="body-en"
                    className="mt-1 min-h-32"
                    dir="ltr"
                    value={draft.bodyEn}
                    onChange={(event) => setDraft({ ...draft, bodyEn: event.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="publish-at">{t("announce.publishAt")}</Label>
                  <Input
                    id="publish-at"
                    type="datetime-local"
                    className="mt-1"
                    value={draft.publishAt}
                    onChange={(event) => setDraft({ ...draft, publishAt: event.target.value })}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">{t("announce.publishHint")}</p>
                </div>
                <div>
                  <Label htmlFor="expires-at">{t("announce.expiresAt")}</Label>
                  <Input
                    id="expires-at"
                    type="datetime-local"
                    className="mt-1"
                    value={draft.expiresAt}
                    onChange={(event) => setDraft({ ...draft, expiresAt: event.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <div>
                  <Label htmlFor="reply-allowed">{t("announce.replyAllowed")}</Label>
                  <p className="text-xs text-muted-foreground">{t("announce.replyHint")}</p>
                </div>
                <Switch
                  id="reply-allowed"
                  checked={draft.replyAllowed}
                  onCheckedChange={(checked) => setDraft({ ...draft, replyAllowed: checked })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={
                saveMutation.isPending ||
                !draft ||
                !draft.titleAr.trim() ||
                !draft.titleEn.trim() ||
                !draft.bodyAr.trim() ||
                !draft.bodyEn.trim() ||
                (draft.audience === "course" && !draft.courseId)
              }
              onClick={() => draft && saveMutation.mutate(draft)}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Student reply. The thread behind it is created on first send, not at publish
 * time, so a broadcast to a full roster costs nothing until somebody answers.
 */
function ReplyBox({ announcementId }: { announcementId: string }) {
  const { t } = useTranslation();
  const [body, setBody] = useState("");
  const reply = useServerFn(replyToAnnouncement);
  const mutation = useMutation({
    mutationFn: (value: string) => reply({ data: { id: announcementId, body: value } }),
    onSuccess: () => {
      setBody("");
      toast.success(t("announce.replySent"));
    },
    onError: (error: Error) => toast.error(t(`errors.${error.message}`, t("announce.replyFailed"))),
  });

  return (
    <div className="flex items-end gap-2 border-t border-border pt-3">
      <Textarea
        aria-label={t("announce.replyPlaceholder")}
        placeholder={t("announce.replyPlaceholder")}
        className="min-h-16"
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <Button
        size="icon"
        aria-label={t("announce.reply")}
        disabled={!body.trim() || mutation.isPending}
        onClick={() => mutation.mutate(body.trim())}
      >
        <Send className="h-4 w-4" />
      </Button>
    </div>
  );
}

/** Author view: the replies grouped under their announcement. */
function ThreadList({ announcementId }: { announcementId: string }) {
  const { t, i18n } = useTranslation();
  const arabic = i18n.language.startsWith("ar");
  const fetchThreads = useServerFn(announcementThreads);
  const { data } = useQuery({
    queryKey: ["announcement-threads", announcementId],
    queryFn: () => fetchThreads({ data: { id: announcementId } }),
  });

  const threads = data?.threads ?? [];
  if (!threads.length) {
    return <p className="border-t border-border pt-3 text-xs">{t("announce.noReplies")}</p>;
  }
  const names = new Map((data?.participants ?? []).map((p) => [p.id, p]));

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs font-medium text-foreground">
        {t("announce.replyCount", { count: threads.length })}
      </p>
      {threads.map((thread) => {
        const person = names.get(thread.student_user_id);
        return (
          <Link
            key={thread.id}
            to="/messaging"
            className="flex items-center gap-2 rounded-md border border-border p-2 text-xs hover:bg-muted"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="truncate">
              {(arabic ? person?.full_name_ar : person?.full_name_en) ??
                person?.full_name_en ??
                t("announce.aStudent")}
            </span>
            <span className="ms-auto text-muted-foreground">
              {new Date(thread.updated_at).toLocaleDateString(i18n.language)}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
