import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  deleteQuestion,
  inviteAudience,
  listForms,
  myFeedbackCourses,
  myInvitations,
  publishedFeedbackForms,
  saveForm,
  saveQuestion,
  submitSurvey,
  surveyQuestions,
  surveyResults,
} from "@/lib/surveys.functions";
import { QUESTION_KINDS, RATING_SCALE, SURVEY_KINDS } from "@/lib/surveys.schemas";
import { SURVEY_OFFICER_ROLE_NAMES, TEACHING_ROLE_NAMES } from "@/lib/surveys-client";

export const Route = createFileRoute("/_authenticated/surveys")({
  head: () => ({
    meta: [
      { title: "Questionnaires — Passion International University" },
      {
        name: "description",
        content:
          "Answer course feedback and graduate questionnaires anonymously, and read the aggregated results.",
      },
      { property: "og:title", content: "Questionnaires — Passion International University" },
      {
        property: "og:description",
        content: "Anonymous course feedback and graduate follow-up questionnaires.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SurveysPage,
});

function SurveysPage() {
  const { t, i18n } = useTranslation();
  const { hasRole } = useAuth();
  const ar = i18n.language.startsWith("ar");
  const isOfficer = SURVEY_OFFICER_ROLE_NAMES.some((r) => hasRole(r as AppRole));
  const isTeacher = TEACHING_ROLE_NAMES.some((r) => hasRole(r as AppRole));

  return (
    <div className="space-y-6">
      <PageHeader title={t("surveys.title")} description={t("surveys.intro")} />
      <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
        {t("surveys.anonymityNote")}
      </p>
      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">{t("surveys.mine")}</TabsTrigger>
          {(isTeacher || isOfficer) && (
            <TabsTrigger value="results">{t("surveys.results")}</TabsTrigger>
          )}
          {isOfficer && <TabsTrigger value="manage">{t("surveys.manage")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="mine" className="mt-4">
          <MyInvitations ar={ar} />
        </TabsContent>
        {(isTeacher || isOfficer) && (
          <TabsContent value="results" className="mt-4">
            <Results ar={ar} isOfficer={isOfficer} />
          </TabsContent>
        )}
        {isOfficer && (
          <TabsContent value="manage" className="mt-4">
            <Manage ar={ar} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

/* ------------------------------- answering ------------------------------- */

function MyInvitations({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const load = useServerFn(myInvitations);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useQuery({ queryKey: ["survey-invitations"], queryFn: () => load() });

  if (query.isLoading) return <ListSkeleton />;
  const rows = (query.data ?? []) as any[];
  if (rows.length === 0) return <EmptyState title={t("surveys.noInvitations")} />;

  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const form = row.survey_forms ?? {};
        return (
          <Card key={row.id}>
            <CardContent className="space-y-3 pt-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{ar ? form.title_ar : form.title_en}</p>
                  {row.courses && (
                    <p className="text-sm text-muted-foreground">
                      {row.courses.code} — {ar ? row.courses.name_ar : row.courses.name_en}
                    </p>
                  )}
                </div>
                {row.has_responded ? (
                  <Badge variant="secondary">{t("surveys.answered")}</Badge>
                ) : (
                  <Button size="sm" onClick={() => setOpenId(openId === row.id ? null : row.id)}>
                    {openId === row.id ? t("common.cancel") : t("surveys.answer")}
                  </Button>
                )}
              </div>
              {openId === row.id && !row.has_responded && (
                <AnswerForm
                  invitationId={row.id}
                  formId={row.form_id}
                  ar={ar}
                  onDone={() => {
                    setOpenId(null);
                    query.refetch();
                  }}
                />
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

type AnswerState = Record<string, { rating?: number; choices: string[]; textValue?: string }>;

function AnswerForm({
  invitationId,
  formId,
  ar,
  onDone,
}: {
  invitationId: string;
  formId: string;
  ar: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const loadQuestions = useServerFn(surveyQuestions);
  const send = useServerFn(submitSurvey);
  const [answers, setAnswers] = useState<AnswerState>({});

  const query = useQuery({
    queryKey: ["survey-questions", formId],
    queryFn: () => loadQuestions({ data: { formId } } as never),
  });

  const mutation = useMutation({
    mutationFn: () =>
      send({
        data: {
          invitationId,
          answers: Object.entries(answers).map(([questionId, a]) => ({
            questionId,
            rating: a.rating,
            choices: a.choices ?? [],
            textValue: a.textValue,
          })),
        },
      } as never),
    onSuccess: () => {
      toast.success(t("surveys.submitted"));
      onDone();
    },
    onError: () => toast.error(t("surveys.submitFailed")),
  });

  if (query.isLoading) return <ListSkeleton />;
  const questions = (query.data ?? []) as any[];

  const setAnswer = (id: string, patch: Partial<AnswerState[string]>) =>
    setAnswers((prev) => {
      const existing = prev[id] ?? { choices: [] };
      return { ...prev, [id]: { ...existing, ...patch } };
    });

  return (
    <div className="space-y-4 border-t pt-4">
      {questions.map((q) => {
        const value = answers[q.id] ?? { choices: [] };
        const options: string[] = Array.isArray(q.options) ? q.options : [];
        return (
          <div key={q.id} className="space-y-2">
            <Label>
              {ar ? q.prompt_ar : q.prompt_en}
              {q.is_required ? " *" : ""}
            </Label>
            {q.kind === "rating" && (
              <div className="flex gap-2">
                {RATING_SCALE.map((n) => (
                  <Button
                    key={n}
                    type="button"
                    size="sm"
                    variant={value.rating === n ? "default" : "outline"}
                    onClick={() => setAnswer(q.id, { rating: n })}
                  >
                    {n}
                  </Button>
                ))}
              </div>
            )}
            {q.kind === "single_choice" && (
              <Select
                value={value.choices[0] ?? ""}
                onValueChange={(v) => setAnswer(q.id, { choices: [v] })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("surveys.choose")} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {q.kind === "multi_choice" && (
              <div className="space-y-2">
                {options.map((o) => (
                  <label key={o} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={value.choices.includes(o)}
                      onCheckedChange={(checked) =>
                        setAnswer(q.id, {
                          choices: checked
                            ? [...value.choices, o]
                            : value.choices.filter((c) => c !== o),
                        })
                      }
                    />
                    {o}
                  </label>
                ))}
              </div>
            )}
            {q.kind === "text" && (
              <Textarea
                rows={3}
                value={value.textValue ?? ""}
                onChange={(e) => setAnswer(q.id, { textValue: e.target.value })}
              />
            )}
          </div>
        );
      })}
      <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
        {t("surveys.submit")}
      </Button>
    </div>
  );
}

/* -------------------------------- results -------------------------------- */

function Results({ ar, isOfficer }: { ar: boolean; isOfficer: boolean }) {
  const { t } = useTranslation();
  const loadForms = useServerFn(publishedFeedbackForms);
  const loadCourses = useServerFn(myFeedbackCourses);
  const loadResults = useServerFn(surveyResults);
  const [formId, setFormId] = useState("");
  const [courseId, setCourseId] = useState("");

  const forms = useQuery({ queryKey: ["survey-published"], queryFn: () => loadForms() });
  const courses = useQuery({
    queryKey: ["survey-my-courses", formId],
    queryFn: () => loadCourses({ data: { formId } } as never),
    enabled: Boolean(formId),
  });
  const results = useQuery({
    queryKey: ["survey-results", formId, courseId],
    queryFn: () => loadResults({ data: { formId, courseId: courseId || undefined } } as never),
    enabled: Boolean(formId) && (isOfficer || Boolean(courseId)),
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>{t("surveys.form")}</Label>
          <Select value={formId} onValueChange={setFormId}>
            <SelectTrigger>
              <SelectValue placeholder={t("surveys.choose")} />
            </SelectTrigger>
            <SelectContent>
              {(forms.data ?? []).map((f: any) => (
                <SelectItem key={f.id} value={f.id}>
                  {ar ? f.title_ar : f.title_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("surveys.course")}</Label>
          <Select value={courseId} onValueChange={setCourseId} disabled={!formId}>
            <SelectTrigger>
              <SelectValue
                placeholder={isOfficer ? t("surveys.allCourses") : t("surveys.choose")}
              />
            </SelectTrigger>
            <SelectContent>
              {(courses.data ?? []).map((c: any) => (
                <SelectItem key={c.course_id} value={c.course_id}>
                  {c.courses?.code} — {ar ? c.courses?.name_ar : c.courses?.name_en} ({c.responses})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {results.isLoading && formId ? <ListSkeleton /> : null}
      {results.data?.withheld ? (
        <EmptyState
          title={t("surveys.withheld", {
            count: results.data.responseCount,
            min: results.data.minResponses,
          })}
        />
      ) : null}
      {results.data && !results.data.withheld ? (
        <div className="space-y-3">
          <Badge variant="secondary">
            {t("surveys.responseCount", { count: results.data.responseCount })}
          </Badge>
          {results.data.questions.map((q: any) => (
            <Card key={q.id}>
              <CardContent className="space-y-2 pt-6">
                <p className="font-medium">{ar ? q.prompt_ar : q.prompt_en}</p>
                {q.average !== null && (
                  <p className="text-sm text-muted-foreground">
                    {t("surveys.average", { value: q.average })}
                  </p>
                )}
                {q.counts && (
                  <ul className="text-sm text-muted-foreground">
                    {Object.entries(q.counts).map(([label, count]) => (
                      <li key={label}>
                        {label}: {count as number}
                      </li>
                    ))}
                  </ul>
                )}
                {q.comments && q.comments.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {q.comments.map((c: string, i: number) => (
                      <li key={i} className="rounded-md bg-muted/40 p-2">
                        {c}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------- authoring ------------------------------- */

function Manage({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const load = useServerFn(listForms);
  const save = useServerFn(saveForm);
  const invite = useServerFn(inviteAudience);

  const forms = useQuery({ queryKey: ["survey-forms"], queryFn: () => load() });
  const [draft, setDraft] = useState({
    kind: SURVEY_KINDS[0] as (typeof SURVEY_KINDS)[number],
    titleAr: "",
    titleEn: "",
    minResponses: "5",
  });
  const [openId, setOpenId] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      save({
        data: {
          kind: draft.kind,
          titleAr: draft.titleAr,
          titleEn: draft.titleEn,
          minResponses: Number(draft.minResponses),
          isPublished: false,
        },
      } as never),
    onSuccess: () => {
      toast.success(t("surveys.saved"));
      setDraft({ ...draft, titleAr: "", titleEn: "" });
      qc.invalidateQueries({ queryKey: ["survey-forms"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  const publish = useMutation({
    mutationFn: (form: any) =>
      save({
        data: {
          id: form.id,
          kind: form.kind,
          titleAr: form.title_ar,
          titleEn: form.title_en,
          minResponses: form.min_responses,
          isPublished: !form.is_published,
        },
      } as never),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["survey-forms"] }),
    onError: () => toast.error(t("common.error")),
  });

  const sendInvites = useMutation({
    mutationFn: (formId: string) => invite({ data: { formId } } as never),
    onSuccess: (res: any) => {
      toast.success(t("surveys.invited", { count: res.invited }));
      qc.invalidateQueries({ queryKey: ["survey-forms"] });
    },
    onError: () => toast.error(t("surveys.inviteFailed")),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-4">
          <div>
            <Label>{t("surveys.kind")}</Label>
            <Select
              value={draft.kind}
              onValueChange={(v) => setDraft({ ...draft, kind: v as never })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SURVEY_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`surveys.kinds.${k}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="title-en">{t("surveys.titleEn")}</Label>
            <Input
              id="title-en"
              value={draft.titleEn}
              onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="title-ar">{t("surveys.titleAr")}</Label>
            <Input
              id="title-ar"
              value={draft.titleAr}
              onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
            />
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => create.mutate()}
              disabled={!draft.titleAr || !draft.titleEn || create.isPending}
            >
              {t("surveys.newForm")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {forms.isLoading ? (
        <ListSkeleton />
      ) : (forms.data ?? []).length === 0 ? (
        <EmptyState title={t("surveys.noForms")} />
      ) : (
        (forms.data ?? []).map((form: any) => (
          <Card key={form.id}>
            <CardContent className="space-y-3 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{ar ? form.title_ar : form.title_en}</p>
                  <p className="text-sm text-muted-foreground">
                    {t(`surveys.kinds.${form.kind}`)} ·{" "}
                    {t("surveys.questionCount", {
                      count: (form.survey_questions ?? []).length,
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      id={`pub-${form.id}`}
                      checked={form.is_published}
                      onCheckedChange={() => publish.mutate(form)}
                    />
                    <Label htmlFor={`pub-${form.id}`}>{t("surveys.published")}</Label>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => sendInvites.mutate(form.id)}
                    disabled={sendInvites.isPending}
                  >
                    {t("surveys.invite")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenId(openId === form.id ? null : form.id)}
                  >
                    {openId === form.id ? t("alumni.hide") : t("surveys.questions")}
                  </Button>
                </div>
              </div>
              {openId === form.id && <QuestionEditor form={form} ar={ar} />}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function QuestionEditor({ form, ar }: { form: any; ar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const save = useServerFn(saveQuestion);
  const remove = useServerFn(deleteQuestion);
  const existing = [...(form.survey_questions ?? [])].sort(
    (a: any, b: any) => a.ordinal - b.ordinal,
  );
  const [draft, setDraft] = useState({
    kind: QUESTION_KINDS[0] as (typeof QUESTION_KINDS)[number],
    promptAr: "",
    promptEn: "",
    options: "",
  });

  const add = useMutation({
    mutationFn: () =>
      save({
        data: {
          formId: form.id,
          ordinal: existing.length + 1,
          kind: draft.kind,
          promptAr: draft.promptAr,
          promptEn: draft.promptEn,
          options: draft.options
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean),
          isRequired: true,
        },
      } as never),
    onSuccess: () => {
      toast.success(t("surveys.saved"));
      setDraft({ ...draft, promptAr: "", promptEn: "", options: "" });
      qc.invalidateQueries({ queryKey: ["survey-forms"] });
    },
    onError: () => toast.error(t("surveys.questionInvalid")),
  });

  const drop = useMutation({
    mutationFn: (id: string) => remove({ data: { id } } as never),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["survey-forms"] }),
  });

  return (
    <div className="space-y-3 border-t pt-4">
      <ul className="space-y-2">
        {existing.map((q: any) => (
          <li key={q.id} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {q.ordinal}. {ar ? q.prompt_ar : q.prompt_en}{" "}
              <Badge variant="outline">{t(`surveys.questionKinds.${q.kind}`)}</Badge>
            </span>
            <Button size="sm" variant="ghost" onClick={() => drop.mutate(q.id)}>
              {t("common.delete")}
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 md:grid-cols-4">
        <div>
          <Label>{t("surveys.questionKind")}</Label>
          <Select
            value={draft.kind}
            onValueChange={(v) => setDraft({ ...draft, kind: v as never })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {QUESTION_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`surveys.questionKinds.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Input
          value={draft.promptEn}
          onChange={(e) => setDraft({ ...draft, promptEn: e.target.value })}
          placeholder={t("surveys.promptEn")}
        />
        <Input
          value={draft.promptAr}
          onChange={(e) => setDraft({ ...draft, promptAr: e.target.value })}
          placeholder={t("surveys.promptAr")}
        />
        <Input
          value={draft.options}
          onChange={(e) => setDraft({ ...draft, options: e.target.value })}
          placeholder={t("surveys.optionsPlaceholder")}
        />
      </div>
      <Button
        size="sm"
        onClick={() => add.mutate()}
        disabled={!draft.promptAr || !draft.promptEn || add.isPending}
      >
        {t("surveys.addQuestion")}
      </Button>
    </div>
  );
}
