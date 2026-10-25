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
import { Badge } from "@/components/ui/badge";
import { FileUpload, FileLink } from "@/components/common/FileUpload";
import { SUBMISSION_BUCKET } from "@/lib/storage";

import { toast } from "sonner";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses, useStudentId } from "@/lib/lms";
import {
  CourseGateMessage,
  CourseSelect,
  useAutoSelectSingleCourse,
} from "@/components/common/CourseGate";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { LearningScope, type LearningScopeValue } from "@/components/lms/LearningScope";

export const Route = createFileRoute("/_authenticated/assignments")({
  head: () => ({
    meta: [
      { title: "Assignments — Passion International University" },
      { name: "description", content: "Course assignments and student submissions." },
      { property: "og:title", content: "Assignments — Passion International University" },
      { property: "og:description", content: "Course assignments and student submissions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AssignmentsPage,
});

type Assignment = {
  id: string;
  course_id: string;
  title_ar: string;
  title_en: string | null;
  description: string | null;
  due_date: string;
  max_score: number;
  created_by: string | null;
  term_id: string | null;
  target_student_ids: string[] | null;
};
type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  content: string | null;
  file_url: string | null;
  submitted_at: string;
  score: number | null;
  feedback: string | null;
  graded_at: string | null;
};

function AssignmentsPage() {
  const { t } = useTranslation();
  const { user, hasRole, hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["teacher", "trainer", "staff", "super_admin"]);
  const isStudent = hasRole("student");
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [courseId, setCourseId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  const { data: courses = [], isLoading: cLoading } = useAccessibleCourses();
  const { data: studentId } = useStudentId();
  useAutoSelectSingleCourse(courses, courseId, setCourseId);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["assignments", courseId, page, limit],
    enabled: !!courseId,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("assignments")
        .select("*", { count: "exact" })
        .eq("course_id", courseId)
        .order("due_date")
        .range(from, to);
      if (error) throw error;
      return { rows: data as Assignment[], total: count ?? 0 };
    },
  });
  const assignments = data?.rows ?? [];
  const meta = paginationMeta(page, limit, data?.total ?? 0);

  const create = useMutation({
    mutationFn: async (row: Omit<Assignment, "id" | "created_by">) => {
      const { error } = await db("assignments").insert({ ...row, created_by: user?.id ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments", courseId] });
      setOpen(false);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("assignments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignments", courseId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (cLoading)
    return (
      <div className="p-4">
        <ListSkeleton />
      </div>
    );

  return (
    <>
      <PageHeader
        title={t("nav.assignments")}
        actions={
          <div className="flex items-center gap-2">
            <CourseSelect
              courses={courses}
              courseId={courseId}
              onChange={(v) => {
                setCourseId(v);
                reset();
              }}
            />
            {canManage && courseId && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4 me-1" />
                    {t("lms.addAssignment")}
                  </Button>
                </DialogTrigger>
                <AssignmentDialog
                  courseId={courseId}
                  onSubmit={(r) => create.mutate(r)}
                  pending={create.isPending}
                />
              </Dialog>
            )}
          </div>
        }
      />

      {!courseId ? (
        <CourseGateMessage courses={courses} courseId={courseId} />
      ) : isLoading ? (
        <div className="p-4">
          <ListSkeleton rows={3} />
        </div>
      ) : assignments.length === 0 ? (
        <EmptyState title={t("lms.noAssignments")} />
      ) : (
        <div className="mt-4 space-y-3">
          {assignments.map((a) => (
            <AssignmentCard
              key={a.id}
              assignment={a}
              canManage={canManage}
              isStudent={isStudent}
              studentId={studentId ?? null}
              onDelete={() => {
                if (confirm(t("sis.confirmDelete"))) del.mutate(a.id);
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
    </>
  );
}

function AssignmentCard({
  assignment,
  canManage,
  isStudent,
  studentId,
  onDelete,
}: {
  assignment: Assignment;
  canManage: boolean;
  isStudent: boolean;
  studentId: string | null;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const pick = useLocaleName();
  const overdue = new Date(assignment.due_date) < new Date();
  const dueStr = new Date(assignment.due_date).toLocaleString(i18n.language);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{pick(assignment)}</h3>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>{dueStr}</span>
            {overdue && <Badge variant="destructive">{t("lms.overdue")}</Badge>}
            <span>
              · {t("lms.maxScore")}: {assignment.max_score}
            </span>
          </div>
        </div>
        {canManage && (
          <div className="flex items-center gap-1">
            <LearningScopeEditor
              table="assignments"
              id={assignment.id}
              courseId={assignment.course_id}
              initial={{
                term_id: assignment.term_id,
                target_student_ids: assignment.target_student_ids,
              }}
            />
            <Button size="icon" variant="ghost" onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
      {assignment.description && (
        <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/90">
          {assignment.description}
        </p>
      )}
      {isStudent && studentId && (
        <StudentSubmission
          assignmentId={assignment.id}
          studentId={studentId}
          maxScore={assignment.max_score}
        />
      )}
      {canManage && (
        <TeacherSubmissions assignmentId={assignment.id} maxScore={assignment.max_score} />
      )}
    </div>
  );
}

function StudentSubmission({
  assignmentId,
  studentId,
  maxScore,
}: {
  assignmentId: string;
  studentId: string;
  maxScore: number;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [content, setContent] = useState("");
  const [fileUrl, setFileUrl] = useState("");

  const { data: sub } = useQuery({
    queryKey: ["submission", assignmentId, studentId],
    queryFn: async () => {
      const { data } = await supabase
        .from("assignment_submissions")
        .select("*")
        .eq("assignment_id", assignmentId)
        .eq("student_id", studentId)
        .maybeSingle();
      return (data as Submission | null) ?? null;
    },
  });

  const submit = useMutation({
    mutationFn: async () => {
      const { error } = await db("assignment_submissions").insert({
        assignment_id: assignmentId,
        student_id: studentId,
        content: content || null,
        file_url: fileUrl || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["submission", assignmentId, studentId] });
      setContent("");
      setFileUrl("");
      toast.success(t("lms.submitted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (sub) {
    return (
      <div className="mt-4 rounded-md border border-border bg-muted/30 p-3 text-sm">
        <div className="flex items-center gap-2">
          <Badge>{t("lms.submitted")}</Badge>
          {sub.score !== null && (
            <Badge variant="secondary">
              {t("lms.score")}: {sub.score}/{maxScore}
            </Badge>
          )}
        </div>
        {sub.content && (
          <p className="mt-2 whitespace-pre-wrap text-foreground/90">{sub.content}</p>
        )}
        {sub.feedback && (
          <p className="mt-2 text-muted-foreground">
            <strong>{t("lms.feedback")}:</strong> {sub.feedback}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-2 rounded-md border border-dashed border-border p-3">
      <Label className="text-xs">{t("lms.submissionContent")}</Label>
      <Textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} />
      <FileUpload
        bucket={SUBMISSION_BUCKET}
        folder={`${user?.id}/${assignmentId}`}
        value={fileUrl}
        onChange={setFileUrl}
        allowUrl={false}
        label={t("lms.fileUrl")}
      />

      <Button
        size="sm"
        disabled={submit.isPending || (!content && !fileUrl)}
        onClick={() => submit.mutate()}
      >
        {t("lms.submit")}
      </Button>
    </div>
  );
}

function TeacherSubmissions({
  assignmentId,
  maxScore,
}: {
  assignmentId: string;
  maxScore: number;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: subs = [] } = useQuery({
    queryKey: ["submissions", assignmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignment_submissions")
        .select("*")
        .eq("assignment_id", assignmentId)
        .order("submitted_at");
      if (error) throw error;
      return data as Submission[];
    },
  });

  const grade = useMutation({
    mutationFn: async (v: { id: string; score: number; feedback: string }) => {
      const { error } = await db("assignment_submissions")
        .update({
          score: v.score,
          feedback: v.feedback || null,
          graded_by: user?.id ?? null,
          graded_at: new Date().toISOString(),
        })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["submissions", assignmentId] });
      toast.success(t("lms.graded"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (subs.length === 0)
    return <p className="mt-4 text-xs text-muted-foreground">{t("lms.submissions")}: 0</p>;

  return (
    <div className="mt-4 space-y-2">
      <div className="text-sm font-medium">
        {t("lms.submissions")} ({subs.length})
      </div>
      {subs.map((s) => (
        <SubmissionRow
          key={s.id}
          sub={s}
          maxScore={maxScore}
          onGrade={(score, feedback) => grade.mutate({ id: s.id, score, feedback })}
        />
      ))}
    </div>
  );
}

function SubmissionRow({
  sub,
  maxScore,
  onGrade,
}: {
  sub: Submission;
  maxScore: number;
  onGrade: (score: number, feedback: string) => void;
}) {
  const { t } = useTranslation();
  const [score, setScore] = useState(sub.score?.toString() ?? "");
  const [feedback, setFeedback] = useState(sub.feedback ?? "");
  return (
    <div className="rounded-md border border-border bg-background p-3 text-sm">
      <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono">{sub.student_id.slice(0, 8)}</span>
        <span>{new Date(sub.submitted_at).toLocaleString()}</span>
      </div>
      {sub.content && <p className="mb-2 whitespace-pre-wrap text-foreground/90">{sub.content}</p>}
      {sub.file_url && <FileLink value={sub.file_url}>{t("lms.downloadFile")}</FileLink>}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div>
          <Label className="text-xs">
            {t("lms.score")} / {maxScore}
          </Label>
          <Input
            className="w-24"
            type="number"
            min={0}
            max={maxScore}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs">{t("lms.feedback")}</Label>
          <Input value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </div>
        <Button size="sm" disabled={!score} onClick={() => onGrade(Number(score), feedback)}>
          {sub.score !== null ? t("lms.graded") : t("lms.grade")}
        </Button>
      </div>
    </div>
  );
}

function AssignmentDialog({
  courseId,
  onSubmit,
  pending,
}: {
  courseId: string;
  onSubmit: (r: Omit<Assignment, "id" | "created_by">) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [maxScore, setMaxScore] = useState("100");
  const [scope, setScope] = useState<LearningScopeValue>({
    term_id: null,
    target_student_ids: null,
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("lms.addAssignment")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <LearningScope courseId={courseId} value={scope} onChange={setScope} />
        <div>
          <Label>{t("sis.titleAr")}</Label>
          <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.titleEn")}</Label>
          <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </div>
        <div>
          <Label>{t("lms.description")}</Label>
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("lms.dueDate")}</Label>
            <Input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <Label>{t("lms.maxScore")}</Label>
            <Input
              type="number"
              min={1}
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
            />
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !titleAr || !dueDate || scope.target_student_ids?.length === 0}
          onClick={() =>
            onSubmit({
              course_id: courseId,
              ...scope,
              title_ar: titleAr,
              title_en: titleEn || null,
              description: description || null,
              due_date: new Date(dueDate).toISOString(),
              max_score: Number(maxScore),
            })
          }
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
