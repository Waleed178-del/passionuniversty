import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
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
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { gradeExamAnswer, gradeAssignmentSubmission } from "@/lib/grading.functions";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses } from "@/lib/lms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/grading")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: GradingQueuePage,
});

function GradingQueuePage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canGrade = hasAnyRole(["teacher", "staff", "super_admin"]);
  const { data: courses = [], isLoading } = useAccessibleCourses();
  const pick = useLocaleName();
  const [courseId, setCourseId] = useState("");

  if (!canGrade) {
    return (
      <>
        <PageHeader title={t("grading.queue")} />
        <EmptyState title={t("errors.forbiddenTitle")} description={t("errors.forbiddenBody")} />
      </>
    );
  }

  if (isLoading) return <ListSkeleton rows={5} />;

  return (
    <>
      <PageHeader
        title={t("grading.queue")}
        actions={
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder={t("lms.selectCourse")} />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {pick(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {!courseId ? (
        <EmptyState title={t("lms.selectCourse")} />
      ) : (
        <Tabs defaultValue="exams" className="mt-4">
          <TabsList>
            <TabsTrigger value="exams">{t("nav.exams")}</TabsTrigger>
            <TabsTrigger value="assignments">{t("nav.assignments")}</TabsTrigger>
          </TabsList>
          <TabsContent value="exams" className="mt-4">
            <ExamAnswerQueue courseId={courseId} />
          </TabsContent>
          <TabsContent value="assignments" className="mt-4">
            <SubmissionQueue courseId={courseId} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

/* ---------------- Exam essay / short-answer queue ---------------- */

type PendingAnswer = {
  id: string;
  attempt_id: string;
  question_id: string;
  max_score: number;
};

function ExamAnswerQueue({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const pick = useLocaleName();

  const { data, isLoading } = useQuery({
    queryKey: ["grading-exam-queue", courseId],
    queryFn: async () => {
      const { data: exams, error: e1 } = await supabase
        .from("exams")
        .select("id, title_ar, title_en")
        .eq("course_id", courseId);
      if (e1) throw e1;
      const examIds = (exams ?? []).map((e) => e.id);
      if (examIds.length === 0) return { rows: [], exams: exams ?? [] };

      const { data: attempts, error: e2 } = await supabase
        .from("exam_attempts")
        .select("id, exam_id, student_id, answers, voided, submitted_at")
        .in("exam_id", examIds)
        .not("submitted_at", "is", null)
        .eq("voided", false);
      if (e2) throw e2;
      const attemptIds = (attempts ?? []).map((a) => a.id);
      if (attemptIds.length === 0) return { rows: [], exams: exams ?? [] };

      const { data: grades, error: e3 } = await supabase
        .from("exam_answer_grades")
        .select("id, attempt_id, question_id, max_score")
        .in("attempt_id", attemptIds)
        .is("graded_at", null);
      if (e3) throw e3;

      const questionIds = [...new Set((grades ?? []).map((g) => g.question_id))];
      const { data: questions } = questionIds.length
        ? await supabase
            .from("question_bank")
            .select("id, prompt, type, points")
            .in("id", questionIds)
        : { data: [] as { id: string; prompt: string; type: string; points: number }[] };

      const studentIds = [...new Set((attempts ?? []).map((a) => a.student_id))];
      const { data: students } = studentIds.length
        ? await supabase.from("students").select("id, student_number").in("id", studentIds)
        : { data: [] as { id: string; student_number: string }[] };

      const attemptById = new Map((attempts ?? []).map((a) => [a.id, a]));
      const questionById = new Map((questions ?? []).map((q) => [q.id, q]));
      const studentById = new Map((students ?? []).map((s) => [s.id, s]));
      const examById = new Map((exams ?? []).map((e) => [e.id, e]));

      const rows = (grades ?? []).map((g: PendingAnswer) => {
        const attempt = attemptById.get(g.attempt_id);
        const answers = (attempt?.answers ?? {}) as Record<string, unknown>;
        return {
          ...g,
          exam: attempt ? examById.get(attempt.exam_id) : undefined,
          studentNumber: attempt ? studentById.get(attempt.student_id)?.student_number : undefined,
          question: questionById.get(g.question_id),
          answer: answers[g.question_id],
        };
      });
      return { rows, exams: exams ?? [] };
    },
  });

  const rows = data?.rows ?? [];

  if (isLoading) return <ListSkeleton rows={4} />;
  if (rows.length === 0) return <EmptyState title={t("grading.noPending")} />;

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <AnswerGradeCard
          key={r.id}
          examTitle={r.exam ? pick(r.exam) : ""}
          studentNumber={r.studentNumber ?? ""}
          prompt={r.question?.prompt ?? ""}
          answer={r.answer}
          maxScore={Number(r.max_score)}
          onSave={async (score, comment) => {
            await gradeExamAnswer({
              data: { attemptId: r.attempt_id, questionId: r.question_id, score, comment },
            });
            qc.invalidateQueries({ queryKey: ["grading-exam-queue", courseId] });
          }}
        />
      ))}
    </div>
  );
}

function AnswerGradeCard({
  examTitle,
  studentNumber,
  prompt,
  answer,
  maxScore,
  onSave,
}: {
  examTitle: string;
  studentNumber: string;
  prompt: string;
  answer: unknown;
  maxScore: number;
  onSave: (score: number, comment: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [score, setScore] = useState("");
  const [comment, setComment] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const value = Number(score);
      if (Number.isNaN(value) || value < 0 || value > maxScore) {
        throw new Error(t("grading.invalidScore", { max: maxScore }));
      }
      await onSave(value, comment);
    },
    onSuccess: () => toast.success(t("grading.saved")),
    onError: (e: Error) => toast.error(e.message),
  });

  const text = typeof answer === "string" ? answer : answer == null ? "" : JSON.stringify(answer);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline">{examTitle}</Badge>
        <span className="font-mono text-xs text-muted-foreground">{studentNumber}</span>
        <Badge variant="secondary">
          {t("exams.points")}: {maxScore}
        </Badge>
      </div>
      <p className="mt-2 text-sm font-medium">{prompt}</p>
      <div className="mt-2 whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">
        {text || <span className="text-muted-foreground">{t("grading.noAnswer")}</span>}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[8rem_1fr_auto] md:items-end">
        <div>
          <Label>{t("grading.awarded")}</Label>
          <Input
            type="number"
            min={0}
            max={maxScore}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </div>
        <div>
          <Label>{t("grading.feedback")}</Label>
          <Textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </div>
        <Button disabled={!score || save.isPending} onClick={() => save.mutate()}>
          {t("grading.save")}
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Assignment submission queue ---------------- */

function SubmissionQueue({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const pick = useLocaleName();

  const { data, isLoading } = useQuery({
    queryKey: ["grading-assignment-queue", courseId],
    queryFn: async () => {
      const { data: assignments, error } = await supabase
        .from("assignments")
        .select("id, title_ar, title_en, max_score")
        .eq("course_id", courseId);
      if (error) throw error;
      const ids = (assignments ?? []).map((a) => a.id);
      if (ids.length === 0) return [];

      const { data: subs, error: e2 } = await supabase
        .from("assignment_submissions")
        .select("id, assignment_id, student_id, content, file_url, submitted_at")
        .in("assignment_id", ids)
        .is("graded_at", null)
        .order("submitted_at");
      if (e2) throw e2;

      const studentIds = [...new Set((subs ?? []).map((s) => s.student_id))];
      const { data: students } = studentIds.length
        ? await supabase.from("students").select("id, student_number").in("id", studentIds)
        : { data: [] as { id: string; student_number: string }[] };
      const studentById = new Map((students ?? []).map((s) => [s.id, s]));
      const byId = new Map((assignments ?? []).map((a) => [a.id, a]));

      return (subs ?? []).map((s) => ({
        ...s,
        assignment: byId.get(s.assignment_id),
        studentNumber: studentById.get(s.student_id)?.student_number,
      }));
    },
  });

  const rows = useMemo(() => data ?? [], [data]);

  if (isLoading) return <ListSkeleton rows={4} />;
  if (rows.length === 0) return <EmptyState title={t("grading.noPending")} />;

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <AnswerGradeCard
          key={r.id}
          examTitle={r.assignment ? pick(r.assignment) : ""}
          studentNumber={r.studentNumber ?? ""}
          prompt={new Date(r.submitted_at).toLocaleString()}
          answer={r.content ?? r.file_url}
          maxScore={Number(r.assignment?.max_score ?? 100)}
          onSave={async (score, feedback) => {
            await gradeAssignmentSubmission({ data: { submissionId: r.id, score, feedback } });
            qc.invalidateQueries({ queryKey: ["grading-assignment-queue", courseId] });
          }}
        />
      ))}
    </div>
  );
}
