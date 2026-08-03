import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { startExamAttempt } from "@/lib/mfa.functions";
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import { Plus, Trash2, ClipboardList, ShieldCheck, Timer } from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses, useStudentId } from "@/lib/lms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/exams")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ExamsPage,
});

type QType = "mcq_single" | "mcq_multi" | "true_false" | "short_answer" | "essay";
type QDiff = "easy" | "medium" | "hard";
type Question = {
  id: string;
  course_id: string;
  type: QType;
  difficulty: QDiff;
  prompt: string;
  choices: string[] | null;
  correct_answer: unknown;
  points: number;
};
type Exam = {
  id: string;
  course_id: string;
  term_id: string;
  title_ar: string;
  title_en: string | null;
  duration_minutes: number;
  starts_at: string | null;
  ends_at: string | null;
  is_published: boolean;
  requires_mfa: boolean;
};
type Attempt = {
  id: string;
  exam_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  mfa_verified: boolean;
  answers: Record<string, unknown> | null;
  locked: boolean;
};
type Term = { id: string; name_ar: string; name_en: string | null; is_active: boolean };

function ExamsPage() {
  const { t } = useTranslation();
  const { hasAnyRole, hasRole } = useAuth();
  const canManage = hasAnyRole(["teacher", "staff", "super_admin"]);
  const isStudent = hasRole("student");
  const [courseId, setCourseId] = useState("");
  const { data: courses = [], isLoading: cLoading } = useAccessibleCourses();
  const pick = useLocaleName();

  if (cLoading) return <div className="p-4 text-muted-foreground">{t("common.loading")}</div>;
  if (courses.length === 0)
    return (
      <>
        <PageHeader title={t("nav.exams")} />
        <EmptyState title={t("lms.noCourses")} />
      </>
    );

  return (
    <>
      <PageHeader
        title={t("nav.exams")}
        actions={
          <Select value={courseId} onValueChange={setCourseId}>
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
        }
      />
      {!courseId ? (
        <EmptyState title={t("lms.selectCourse")} />
      ) : (
        <Tabs defaultValue={canManage ? "bank" : "exams"} className="mt-4">
          <TabsList>
            {canManage && <TabsTrigger value="bank">{t("exams.questionBank")}</TabsTrigger>}
            <TabsTrigger value="exams">
              {isStudent ? t("exams.myExams") : t("exams.exams")}
            </TabsTrigger>
          </TabsList>
          {canManage && (
            <TabsContent value="bank">
              <QuestionBankTab courseId={courseId} />
            </TabsContent>
          )}
          <TabsContent value="exams">
            <ExamsTab courseId={courseId} canManage={canManage} isStudent={isStudent} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

/* ---------------- Question bank ---------------- */

function QuestionBankTab({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["question-bank", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("question_bank")
        .select("*")
        .eq("course_id", courseId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Question[];
    },
  });

  const create = useMutation({
    mutationFn: async (row: Omit<Question, "id">) => {
      const { error } = await db("question_bank").insert({
        ...row,
        correct_answer: row.correct_answer as never,
        created_by: user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["question-bank", courseId] });
      setOpen(false);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("question_bank").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["question-bank", courseId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 me-1" />
              {t("exams.addQuestion")}
            </Button>
          </DialogTrigger>
          <QuestionDialog
            courseId={courseId}
            onSubmit={(r) => create.mutate(r)}
            pending={create.isPending}
          />
        </Dialog>
      </div>
      {isLoading ? (
        <div className="text-muted-foreground">{t("common.loading")}</div>
      ) : questions.length === 0 ? (
        <EmptyState title={t("exams.noQuestions")} />
      ) : (
        questions.map((q) => (
          <div key={q.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="flex flex-wrap gap-2 mb-2">
                  <Badge variant="secondary">{t(`questionType.${q.type}`)}</Badge>
                  <Badge variant="outline">{t(`difficulty.${q.difficulty}`)}</Badge>
                  <Badge>{q.points} pt</Badge>
                </div>
                <p className="whitespace-pre-wrap text-sm">{q.prompt}</p>
                {q.choices && q.choices.length > 0 && (
                  <ol className="mt-2 list-decimal ps-5 text-xs text-muted-foreground">
                    {q.choices.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ol>
                )}
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => {
                  if (confirm(t("sis.confirmDelete"))) del.mutate(q.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function QuestionDialog({
  courseId,
  onSubmit,
  pending,
}: {
  courseId: string;
  onSubmit: (r: Omit<Question, "id">) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<QType>("mcq_single");
  const [difficulty, setDifficulty] = useState<QDiff>("medium");
  const [prompt, setPrompt] = useState("");
  const [choicesText, setChoicesText] = useState("");
  const [correct, setCorrect] = useState("");
  const [points, setPoints] = useState("1");

  const needsChoices = type === "mcq_single" || type === "mcq_multi";

  const build = (): Omit<Question, "id"> => {
    const choices = needsChoices
      ? choicesText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
      : null;
    let correct_answer: unknown = null;
    if (type === "mcq_single") correct_answer = Number(correct.trim());
    else if (type === "mcq_multi")
      correct_answer = correct
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !Number.isNaN(n));
    else if (type === "true_false") correct_answer = correct.trim().toLowerCase() === "true";
    else if (type === "short_answer") correct_answer = correct.trim();
    else correct_answer = null;
    return {
      course_id: courseId,
      type,
      difficulty,
      prompt,
      choices,
      correct_answer,
      points: Number(points),
    };
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{t("exams.addQuestion")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("exams.type")}</Label>
            <Select value={type} onValueChange={(v) => setType(v as QType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(
                  ["mcq_single", "mcq_multi", "true_false", "short_answer", "essay"] as QType[]
                ).map((v) => (
                  <SelectItem key={v} value={v}>
                    {t(`questionType.${v}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("exams.difficulty")}</Label>
            <Select value={difficulty} onValueChange={(v) => setDifficulty(v as QDiff)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["easy", "medium", "hard"] as QDiff[]).map((v) => (
                  <SelectItem key={v} value={v}>
                    {t(`difficulty.${v}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>{t("exams.prompt")}</Label>
          <Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </div>
        {needsChoices && (
          <div>
            <Label>{t("exams.choices")}</Label>
            <Textarea
              rows={4}
              value={choicesText}
              onChange={(e) => setChoicesText(e.target.value)}
            />
          </div>
        )}
        {type !== "essay" && (
          <div>
            <Label>{t("exams.correctAnswer")}</Label>
            <Input value={correct} onChange={(e) => setCorrect(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">{t("exams.correctAnswerHint")}</p>
          </div>
        )}
        <div>
          <Label>{t("exams.points")}</Label>
          <Input type="number" min={1} value={points} onChange={(e) => setPoints(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button disabled={pending || !prompt} onClick={() => onSubmit(build())}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/* ---------------- Exams tab ---------------- */

function ExamsTab({
  courseId,
  canManage,
  isStudent,
}: {
  courseId: string;
  canManage: boolean;
  isStudent: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: exams = [], isLoading } = useQuery({
    queryKey: ["exams", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exams")
        .select("*")
        .eq("course_id", courseId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Exam[];
    },
  });

  const { data: terms = [] } = useQuery({
    queryKey: ["academic-terms"],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Term[];
    },
  });

  const create = useMutation({
    mutationFn: async (row: Omit<Exam, "id">) => {
      const { error } = await db("exams").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["exams", courseId] });
      setOpen(false);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("exams").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exams", courseId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePublish = useMutation({
    mutationFn: async (e: Exam) => {
      const { error } = await db("exams").update({ is_published: !e.is_published }).eq("id", e.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exams", courseId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-3">
      {canManage && (
        <div className="flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={terms.length === 0}>
                <Plus className="h-4 w-4 me-1" />
                {t("exams.addExam")}
              </Button>
            </DialogTrigger>
            <ExamDialog
              courseId={courseId}
              terms={terms}
              onSubmit={(r) => create.mutate(r)}
              pending={create.isPending}
            />
          </Dialog>
        </div>
      )}
      {isLoading ? (
        <div className="text-muted-foreground">{t("common.loading")}</div>
      ) : exams.length === 0 ? (
        <EmptyState title={t("exams.noExams")} />
      ) : (
        exams.map((e) => (
          <ExamCard
            key={e.id}
            exam={e}
            canManage={canManage}
            isStudent={isStudent}
            onDelete={() => {
              if (confirm(t("sis.confirmDelete"))) del.mutate(e.id);
            }}
            onTogglePublish={() => togglePublish.mutate(e)}
          />
        ))
      )}
    </div>
  );
}

function ExamDialog({
  courseId,
  terms,
  onSubmit,
  pending,
}: {
  courseId: string;
  terms: Term[];
  onSubmit: (r: Omit<Exam, "id">) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const activeTerm = terms.find((x) => x.is_active) ?? terms[0];
  const [termId, setTermId] = useState(activeTerm?.id ?? "");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [duration, setDuration] = useState("60");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [requiresMfa, setRequiresMfa] = useState(false);

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("exams.addExam")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>{t("sis.term")}</Label>
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {terms.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {pick({ title_ar: x.name_ar, title_en: x.name_en })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("sis.titleAr")}</Label>
          <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.titleEn")}</Label>
          <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>{t("exams.duration")}</Label>
            <Input
              type="number"
              min={5}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>
          <div>
            <Label>{t("exams.opensAt")}</Label>
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
            />
          </div>
          <div>
            <Label>{t("exams.closesAt")}</Label>
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={requiresMfa} onCheckedChange={setRequiresMfa} id="mfa" />
          <Label htmlFor="mfa">{t("exams.requiresMfa")}</Label>
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !titleAr || !termId}
          onClick={() =>
            onSubmit({
              course_id: courseId,
              term_id: termId,
              title_ar: titleAr,
              title_en: titleEn || null,
              duration_minutes: Number(duration),
              starts_at: startsAt ? new Date(startsAt).toISOString() : null,
              ends_at: endsAt ? new Date(endsAt).toISOString() : null,
              is_published: false,
              requires_mfa: requiresMfa,
            })
          }
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function ExamCard({
  exam,
  canManage,
  isStudent,
  onDelete,
  onTogglePublish,
}: {
  exam: Exam;
  canManage: boolean;
  isStudent: boolean;
  onDelete: () => void;
  onTogglePublish: () => void;
}) {
  const { t, i18n } = useTranslation();
  const pick = useLocaleName();
  const now = new Date();
  const opens = exam.starts_at ? new Date(exam.starts_at) : null;
  const closes = exam.ends_at ? new Date(exam.ends_at) : null;
  const isOpen = exam.is_published && (!opens || now >= opens) && (!closes || now <= closes);
  const notOpenYet = opens && now < opens;
  const closedNow = closes && now > closes;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            {pick({ title_ar: exam.title_ar, title_en: exam.title_en })}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant={exam.is_published ? "default" : "secondary"}>
              {exam.is_published ? t("exams.published") : t("exams.draft")}
            </Badge>
            <span className="inline-flex items-center gap-1">
              <Timer className="h-3.5 w-3.5" />
              {exam.duration_minutes} min
            </span>
            {exam.requires_mfa && (
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("exams.requiresMfa")}
              </span>
            )}
            {opens && (
              <span>
                · {t("exams.opensAt")}: {opens.toLocaleString(i18n.language)}
              </span>
            )}
            {closes && (
              <span>
                · {t("exams.closesAt")}: {closes.toLocaleString(i18n.language)}
              </span>
            )}
          </div>
        </div>
        {canManage && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onTogglePublish}>
              {exam.is_published ? t("exams.unpublish") : t("exams.publish")}
            </Button>
            <Button size="icon" variant="ghost" onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
      {canManage && <ManageExamQuestions exam={exam} />}
      {canManage && <ManageAttempts exam={exam} />}
      {isStudent && (
        <StudentExamSection
          exam={exam}
          isOpen={!!isOpen}
          notOpenYet={!!notOpenYet}
          closedNow={!!closedNow}
        />
      )}
    </div>
  );
}

/* ---------------- Manage exam questions (teacher) ---------------- */

function ManageExamQuestions({ exam }: { exam: Exam }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: attached = [] } = useQuery({
    queryKey: ["exam-questions", exam.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_questions")
        .select("id, question_id, display_order")
        .eq("exam_id", exam.id)
        .order("display_order");
      if (error) throw error;
      return data as { id: string; question_id: string; display_order: number }[];
    },
  });

  const { data: bank = [] } = useQuery({
    queryKey: ["question-bank", exam.course_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("question_bank")
        .select("*")
        .eq("course_id", exam.course_id);
      if (error) throw error;
      return data as Question[];
    },
  });

  const attachedIds = new Set(attached.map((a) => a.question_id));

  const toggle = useMutation({
    mutationFn: async (qid: string) => {
      if (attachedIds.has(qid)) {
        const row = attached.find((a) => a.question_id === qid);
        if (!row) return;
        const { error } = await db("exam_questions").delete().eq("id", row.id);
        if (error) throw error;
      } else {
        const { error } = await db("exam_questions").insert({
          exam_id: exam.id,
          question_id: qid,
          display_order: attached.length,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exam-questions", exam.id] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mt-3">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline">
            <ClipboardList className="h-4 w-4 me-1" />
            {t("exams.attachQuestions")} ({attached.length})
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("exams.attachQuestions")}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            {bank.length === 0 ? (
              <EmptyState title={t("exams.noQuestions")} />
            ) : (
              bank.map((q) => (
                <label
                  key={q.id}
                  className="flex items-start gap-3 rounded-md border border-border p-3 cursor-pointer hover:bg-muted/30"
                >
                  <Checkbox
                    checked={attachedIds.has(q.id)}
                    onCheckedChange={() => toggle.mutate(q.id)}
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap gap-2 mb-1">
                      <Badge variant="secondary" className="text-xs">
                        {t(`questionType.${q.type}`)}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {q.points} pt
                      </Badge>
                    </div>
                    <p className="text-sm">{q.prompt}</p>
                  </div>
                </label>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------- Manage attempts (teacher grading + finalize) ---------------- */

function ManageAttempts({ exam }: { exam: Exam }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempts", exam.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("exam_id", exam.id)
        .not("submitted_at", "is", null)
        .order("submitted_at");
      if (error) throw error;
      return data as Attempt[];
    },
  });

  const { data: results = [] } = useQuery({
    queryKey: ["results", exam.id],
    queryFn: async () => {
      const ids = attempts.map((a) => a.id);
      if (ids.length === 0) return [];
      const { data, error } = await supabase.from("exam_results").select("*").in("attempt_id", ids);
      if (error) throw error;
      return data as {
        id: string;
        attempt_id: string;
        score: number;
        max_score: number;
        finalized: boolean;
      }[];
    },
    enabled: attempts.length > 0,
  });

  const finalize = useMutation({
    mutationFn: async (attemptId: string) => {
      const { error: uErr } = await db("exam_attempts")
        .update({ locked: true })
        .eq("id", attemptId);
      if (uErr) throw uErr;
      const existing = results.find((r) => r.attempt_id === attemptId);
      if (existing) {
        const { error } = await db("exam_results")
          .update({ finalized: true, graded_by: user?.id ?? null })
          .eq("id", existing.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["results", exam.id] });
      toast.success(t("exams.finalized"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (attempts.length === 0)
    return <p className="mt-3 text-xs text-muted-foreground">{t("exams.attempts")}: 0</p>;

  return (
    <div className="mt-3 space-y-2">
      <div className="text-sm font-medium">
        {t("exams.attempts")} ({attempts.length})
      </div>
      {attempts.map((a) => {
        const r = results.find((x) => x.attempt_id === a.id);
        return (
          <div
            key={a.id}
            className="flex items-center justify-between rounded-md border border-border bg-background p-3 text-sm"
          >
            <div>
              <span className="font-mono text-xs">{a.student_id.slice(0, 8)}</span>
              <span className="ms-3 text-xs text-muted-foreground">
                {a.submitted_at && new Date(a.submitted_at).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {r ? (
                <Badge>
                  {t("exams.score")}: {r.score}/{r.max_score}
                </Badge>
              ) : (
                <Badge variant="secondary">{t("exams.needsManualGrading")}</Badge>
              )}
              {r && !r.finalized && (
                <Button size="sm" onClick={() => finalize.mutate(a.id)}>
                  {t("exams.finalize")}
                </Button>
              )}
              {r?.finalized && <Badge variant="outline">{t("exams.finalized")}</Badge>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Student taking an exam ---------------- */

function StudentExamSection({
  exam,
  isOpen,
  notOpenYet,
  closedNow,
}: {
  exam: Exam;
  isOpen: boolean;
  notOpenYet: boolean;
  closedNow: boolean;
}) {
  const { t } = useTranslation();
  const { data: studentId } = useStudentId();
  const [open, setOpen] = useState(false);

  const { data: attempt } = useQuery({
    queryKey: ["my-attempt", exam.id, studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("exam_id", exam.id)
        .eq("student_id", studentId!)
        .maybeSingle();
      return (data as Attempt | null) ?? null;
    },
  });

  const { data: result } = useQuery({
    queryKey: ["my-result", attempt?.id],
    enabled: !!attempt?.submitted_at,
    queryFn: async () => {
      const { data } = await supabase
        .from("exam_results")
        .select("*")
        .eq("attempt_id", attempt!.id)
        .maybeSingle();
      return data as { score: number; max_score: number; finalized: boolean } | null;
    },
  });

  if (!studentId) return null;

  if (attempt?.submitted_at) {
    return (
      <div className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-sm">
        <Badge>{t("exams.attemptSubmitted")}</Badge>
        {result && (
          <Badge className="ms-2" variant={result.finalized ? "default" : "secondary"}>
            {t("exams.score")}: {result.score}/{result.max_score}{" "}
            {result.finalized && `· ${t("exams.finalized")}`}
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3">
      {notOpenYet ? (
        <Badge variant="secondary">{t("exams.notOpen")}</Badge>
      ) : closedNow ? (
        <Badge variant="destructive">{t("exams.closed")}</Badge>
      ) : !isOpen ? (
        <Badge variant="secondary">{t("exams.draft")}</Badge>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">{t("exams.startExam")}</Button>
          </DialogTrigger>
          {open && (
            <TakeExamDialog
              exam={exam}
              studentId={studentId}
              existingAttempt={attempt ?? null}
              onDone={() => setOpen(false)}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}

/* ---------------- Exam-taking dialog with timer & auto-grade ---------------- */

function TakeExamDialog({
  exam,
  studentId,
  existingAttempt,
  onDone,
}: {
  exam: Exam;
  studentId: string;
  existingAttempt: Attempt | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["take-exam-questions", exam.id],
    queryFn: async () => {
      const { data: eq, error } = await supabase
        .from("exam_questions")
        .select("question_id, display_order")
        .eq("exam_id", exam.id)
        .order("display_order");
      if (error) throw error;
      const ids = (eq ?? []).map((x) => x.question_id);
      if (ids.length === 0) return [] as Question[];
      const { data: qs, error: qErr } = await supabase
        .from("question_bank")
        .select("*")
        .in("id", ids);
      if (qErr) throw qErr;
      const order = new Map(ids.map((id, i) => [id, i]));
      return ((qs ?? []) as Question[]).sort(
        (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
      );
    },
  });

  // The attempt is created server-side: `mfa_verified` is derived from the real
  // session assurance level, the exam window is re-checked, and a locked or
  // already-submitted attempt is never reopened.
  const { data: attempt, error: attemptError } = useQuery({
    queryKey: ["ensure-attempt", exam.id, studentId],
    retry: false,
    queryFn: async (): Promise<Attempt> =>
      (await startExamAttempt({ data: { examId: exam.id, studentId } })) as Attempt,
  });

  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const startedAt = attempt ? new Date(attempt.started_at).getTime() : Date.now();
  const endsAt = startedAt + exam.duration_minutes * 60 * 1000;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  const msLeft = Math.max(0, endsAt - now);
  const mins = Math.floor(msLeft / 60000);
  const secs = Math.floor((msLeft % 60000) / 1000);

  const submit = useMutation({
    mutationFn: async () => {
      if (!attempt) return;
      // Auto-grade objective questions
      let auto = 0,
        autoMax = 0,
        needsManual = false;
      for (const q of questions) {
        const given = answers[q.id];
        autoMax += Number(q.points);
        if (q.type === "essay" || q.type === "short_answer") {
          if (
            q.type === "short_answer" &&
            typeof given === "string" &&
            typeof q.correct_answer === "string" &&
            given.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
          )
            auto += Number(q.points);
          else if (q.type === "essay") needsManual = true;
        } else if (q.type === "true_false") {
          if (typeof given === "boolean" && given === q.correct_answer) auto += Number(q.points);
        } else if (q.type === "mcq_single") {
          if (typeof given === "number" && given === q.correct_answer) auto += Number(q.points);
        } else if (q.type === "mcq_multi") {
          const g = Array.isArray(given) ? [...given].sort() : [];
          const c = Array.isArray(q.correct_answer)
            ? [...(q.correct_answer as number[])].sort()
            : [];
          if (g.length === c.length && g.every((v, i) => v === c[i])) auto += Number(q.points);
        }
      }
      const totalMax = questions.reduce((s, q) => s + Number(q.points), 0);

      const { error: uErr } = await db("exam_attempts")
        .update({
          submitted_at: new Date().toISOString(),
          answers: answers as never,
          locked: true,
        })
        .eq("id", attempt.id);
      if (uErr) throw uErr;

      // Insert preliminary result (teacher will finalize). Needs teacher role for insert per RLS.
      // Use upsert via delete-then-insert not needed; result is inserted by teacher usually.
      // Attempt insert; if RLS blocks, silently ignore (teacher will grade later).
      await db("exam_results").insert({
        attempt_id: attempt.id,
        score: auto,
        max_score: totalMax || autoMax,
        finalized: !needsManual,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-attempt", exam.id, studentId] });
      toast.success(t("exams.attemptSubmitted"));
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Auto-submit when time runs out
  useEffect(() => {
    if (msLeft === 0 && attempt && !submit.isPending && !submit.isSuccess) {
      submit.mutate();
    }
  }, [msLeft, attempt, submit]);

  // The server refuses to open the attempt when the session lacks AAL2 or the
  // previous attempt was locked; surface the step-up instead of a raw error.
  if (attemptError) {
    const reason = attemptError.message;
    if (reason.includes("mfa_required")) {
      return (
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{exam.title_ar}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("mfa.requiredForExam")}</p>
          <MfaChallenge
            onVerified={() =>
              qc.invalidateQueries({ queryKey: ["ensure-attempt", exam.id, studentId] })
            }
          />
        </DialogContent>
      );
    }
    return (
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{exam.title_ar}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-destructive">
          {reason.includes("attempt_locked")
            ? t("mfa.examLocked")
            : reason.includes("exam_not_open")
              ? t("exams.notOpen")
              : reason.includes("exam_closed")
                ? t("exams.closed")
                : t("auth.error")}
        </p>
      </DialogContent>
    );
  }

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle className="flex items-center justify-between">
          <span>{exam.title_ar}</span>
          <span className="inline-flex items-center gap-1 text-sm font-mono text-primary">
            <Timer className="h-4 w-4" />
            {mins}:{secs.toString().padStart(2, "0")}
          </span>
        </DialogTitle>
      </DialogHeader>
      <p className="text-xs text-muted-foreground">{t("exams.proctorNotice")}</p>
      {isLoading ? (
        <div className="text-muted-foreground">{t("common.loading")}</div>
      ) : questions.length === 0 ? (
        <EmptyState title={t("exams.noQuestions")} />
      ) : (
        <div className="max-h-[55vh] space-y-4 overflow-y-auto py-2">
          {questions.map((q, idx) => (
            <div key={q.id} className="rounded-md border border-border p-3">
              <p className="mb-2 text-sm">
                <span className="me-2 font-semibold">{idx + 1}.</span>
                {q.prompt}{" "}
                <Badge variant="outline" className="ms-2 text-xs">
                  {q.points} pt
                </Badge>
              </p>
              <QuestionInput
                q={q}
                value={answers[q.id]}
                onChange={(v) => setAnswers({ ...answers, [q.id]: v })}
              />
            </div>
          ))}
        </div>
      )}
      <DialogFooter>
        <Button
          disabled={submit.isPending || !attempt}
          onClick={() => {
            if (confirm(t("exams.confirmSubmit"))) submit.mutate();
          }}
        >
          {t("exams.submitExam")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function QuestionInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const choices = useMemo(() => q.choices ?? [], [q.choices]);
  if (q.type === "mcq_single") {
    return (
      <RadioGroup
        value={value != null ? String(value) : ""}
        onValueChange={(v) => onChange(Number(v))}
      >
        {choices.map((c, i) => (
          <div key={i} className="flex items-center gap-2">
            <RadioGroupItem value={String(i)} id={`${q.id}-${i}`} />
            <Label htmlFor={`${q.id}-${i}`} className="font-normal">
              {c}
            </Label>
          </div>
        ))}
      </RadioGroup>
    );
  }
  if (q.type === "mcq_multi") {
    const arr = Array.isArray(value) ? (value as number[]) : [];
    return (
      <div className="space-y-1">
        {choices.map((c, i) => (
          <label key={i} className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={arr.includes(i)}
              onCheckedChange={(chk) => {
                const next = chk ? [...arr, i] : arr.filter((x) => x !== i);
                onChange(next);
              }}
            />
            <span className="text-sm">{c}</span>
          </label>
        ))}
      </div>
    );
  }
  if (q.type === "true_false") {
    return (
      <RadioGroup
        value={value === true ? "true" : value === false ? "false" : ""}
        onValueChange={(v) => onChange(v === "true")}
      >
        <div className="flex items-center gap-2">
          <RadioGroupItem value="true" id={`${q.id}-t`} />
          <Label htmlFor={`${q.id}-t`} className="font-normal">
            {t("exams.true")}
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="false" id={`${q.id}-f`} />
          <Label htmlFor={`${q.id}-f`} className="font-normal">
            {t("exams.false")}
          </Label>
        </div>
      </RadioGroup>
    );
  }
  if (q.type === "short_answer") {
    return (
      <Input
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <Textarea
      rows={5}
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
