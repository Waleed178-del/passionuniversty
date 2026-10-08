import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ListOrdered, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import {
  allocatePreferenceRound,
  decidePreferenceSubmission,
  listPreferenceRounds,
  listPreferenceSubmissions,
  myPreferenceRound,
  savePreferenceList,
  setPreferenceRoundStatus,
  submitPreferenceList,
  withdrawPreferenceList,
} from "@/lib/mufadala.functions";
import { roundIsOpen, type RoundStatusValue } from "@/lib/mufadala.schemas";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TITLE = "Course Selection — University Hub";
const DESCRIPTION =
  "Rank your course preferences for the open selection round and follow the allocation outcome.";

export const Route = createFileRoute("/_authenticated/course-selection")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CourseSelectionPage,
});

const OFFICER_ROLES = [
  "staff",
  "super_admin",
  "registrar",
  "student_affairs",
  "department_head",
  "dean",
] as const;

function outcomeVariant(outcome: string) {
  if (outcome === "allocated") return "default" as const;
  if (outcome === "rejected") return "destructive" as const;
  return "outline" as const;
}

function statusVariant(status: string) {
  if (status === "confirmed" || status === "allocated" || status === "published")
    return "default" as const;
  if (status === "rejected") return "destructive" as const;
  if (status === "draft") return "outline" as const;
  return "secondary" as const;
}

function CourseSelectionPage() {
  const { t, i18n } = useTranslation();
  const { hasAnyRole } = useAuth();
  const isOfficer = hasAnyRole([...OFFICER_ROLES]);
  const [tab, setTab] = useState<"mine" | "manage">("mine");

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={t("mufadala.title")} description={t("mufadala.subtitle")} />

      {isOfficer ? (
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="mine">{t("mufadala.myList")}</TabsTrigger>
            <TabsTrigger value="manage">{t("mufadala.manage")}</TabsTrigger>
          </TabsList>
        </Tabs>
      ) : null}

      {tab === "mine" || !isOfficer ? <StudentPanel lang={i18n.language} /> : null}
      {isOfficer && tab === "manage" ? <OfficerPanel lang={i18n.language} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Student: rank, submit, see outcome
 * ------------------------------------------------------------------ */

function StudentPanel({ lang }: { lang: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const ar = lang.startsWith("ar");

  const view = useQuery({
    queryKey: ["mufadala", "mine"],
    queryFn: () => myPreferenceRound({ data: {} }),
  });

  const [draft, setDraft] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  // Server list is the source of truth until the student starts reordering.
  useEffect(() => {
    if (!view.data || dirty) return;
    setDraft(view.data.items.map((i) => i.offering_id));
  }, [view.data, dirty]);

  const round = view.data?.round ?? null;
  const submission = view.data?.submission ?? null;
  const offerings = view.data?.offerings ?? [];
  const open = round ? roundIsOpen(round) : false;
  const editable = open && (!submission || submission.status === "draft");

  const byId = useMemo(() => new Map(offerings.map((o) => [o.id, o])), [offerings]);

  const invalidate = () => {
    setDirty(false);
    queryClient.invalidateQueries({ queryKey: ["mufadala"] });
  };

  const saveMutation = useMutation({
    mutationFn: savePreferenceList,
    onSuccess: () => {
      toast.success(t("mufadala.saved"));
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  const submitMutation = useMutation({
    mutationFn: submitPreferenceList,
    onSuccess: () => {
      toast.success(t("mufadala.submitted"));
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  const withdrawMutation = useMutation({
    mutationFn: withdrawPreferenceList,
    onSuccess: () => {
      toast.success(t("mufadala.withdrawn"));
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  if (view.isLoading) return <ListSkeleton />;
  if (!round) {
    return <EmptyState title={t("mufadala.noRound")} description={t("mufadala.noRoundHint")} />;
  }

  const label = (offeringId: string) => {
    const o = byId.get(offeringId);
    if (!o) return offeringId;
    const course = o.courses as { code: string; title_ar: string; title_en: string } | null;
    return `${course?.code ?? ""} — ${ar ? course?.title_ar : course?.title_en} (${t("mufadala.section")} ${o.section_number})`;
  };

  const move = (index: number, delta: number) => {
    const next = [...draft];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target] as string, next[index] as string];
    setDraft(next);
    setDirty(true);
  };

  const remaining = offerings.filter((o) => !draft.includes(o.id));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-start">{ar ? round.name_ar : round.name_en}</CardTitle>
          <Badge variant={statusVariant(round.status)}>{t(`mufadala.round.${round.status}`)}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground text-start">
            {(ar ? round.instructions_ar : round.instructions_en) || t("mufadala.defaultHint")}
          </p>
          <p className="text-sm text-start">
            {t("mufadala.bounds", {
              min: round.min_preferences,
              max: round.max_preferences,
            })}
          </p>
          {submission ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">{t("mufadala.myStatus")}</span>
              <Badge variant={statusVariant(submission.status)}>
                {t(`mufadala.submission.${submission.status}`)}
              </Badge>
              {submission.review_note ? (
                <span className="text-sm text-muted-foreground">{submission.review_note}</span>
              ) : null}
            </div>
          ) : null}

          {editable ? (
            <div className="space-y-2">
              <Label>{t("mufadala.addPreference")}</Label>
              <Select
                value=""
                onValueChange={(value) => {
                  if (draft.length >= round.max_preferences) {
                    toast.error(t("mufadala.errors.too_many"));
                    return;
                  }
                  setDraft([...draft, value]);
                  setDirty(true);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("mufadala.pickOffering")} />
                </SelectTrigger>
                <SelectContent>
                  {remaining.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {label(o.id)} — {o.enrolled_count}/{o.capacity}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-start">
            <ListOrdered className="size-4 shrink-0" />
            {t("mufadala.ranked")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {draft.length === 0 ? (
            <p className="text-sm text-muted-foreground text-start">{t("mufadala.emptyList")}</p>
          ) : (
            <ol className="space-y-2">
              {draft.map((offeringId, index) => {
                const item = view.data?.items.find((i) => i.offering_id === offeringId);
                return (
                  <li
                    key={offeringId}
                    className="flex min-w-0 flex-wrap items-center gap-2 rounded-md border p-2"
                  >
                    <span className="text-sm font-medium">{index + 1}.</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-start">
                      {label(offeringId)}
                    </span>
                    {item && item.outcome !== "pending" ? (
                      <Badge variant={outcomeVariant(item.outcome)}>
                        {t(`mufadala.outcome.${item.outcome}`)}
                      </Badge>
                    ) : null}
                    {editable ? (
                      <span className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("mufadala.moveUp")}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("mufadala.moveDown")}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("common.delete")}
                          onClick={() => {
                            setDraft(draft.filter((id) => id !== offeringId));
                            setDirty(true);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}

          {item_reasons(view.data?.items ?? [])}

          {editable ? (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() =>
                  saveMutation.mutate({ data: { roundId: round.id, offeringIds: draft } })
                }
                disabled={saveMutation.isPending}
              >
                {t("common.save")}
              </Button>
              <Button
                variant="secondary"
                disabled={submitMutation.isPending || draft.length < round.min_preferences || dirty}
                onClick={() => submitMutation.mutate({ data: { roundId: round.id } })}
              >
                {t("mufadala.submit")}
              </Button>
              {dirty ? (
                <span className="self-center text-xs text-muted-foreground">
                  {t("mufadala.saveFirst")}
                </span>
              ) : null}
            </div>
          ) : null}

          {open && submission?.status === "submitted" ? (
            <Button
              variant="outline"
              disabled={withdrawMutation.isPending}
              onClick={() => withdrawMutation.mutate({ data: { roundId: round.id } })}
            >
              {t("mufadala.withdraw")}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/** Allocation reasons are the whole point of the outcome view, so surface them. */
function item_reasons(items: { outcome: string; outcome_reason: string | null }[]) {
  const reasons = items.filter((i) => i.outcome_reason);
  if (reasons.length === 0) return null;
  return (
    <ul className="space-y-1 text-xs text-muted-foreground text-start">
      {reasons.map((r, index) => (
        <li key={index}>{r.outcome_reason}</li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ *
 * Officer: rounds, review queue, allocation
 * ------------------------------------------------------------------ */

function OfficerPanel({ lang }: { lang: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const ar = lang.startsWith("ar");
  const [selected, setSelected] = useState<string | null>(null);

  const roundsQuery = useQuery({
    queryKey: ["mufadala", "rounds"],
    queryFn: () => listPreferenceRounds(),
  });

  const rounds = roundsQuery.data ?? [];
  const activeRound = selected ?? rounds[0]?.id ?? null;

  const submissionsQuery = useQuery({
    queryKey: ["mufadala", "submissions", activeRound],
    queryFn: () => listPreferenceSubmissions({ data: { roundId: activeRound as string } }),
    enabled: Boolean(activeRound),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["mufadala"] });

  const statusMutation = useMutation({
    mutationFn: setPreferenceRoundStatus,
    onSuccess: () => {
      toast.success(t("mufadala.roundUpdated"));
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  const allocateMutation = useMutation({
    mutationFn: allocatePreferenceRound,
    onSuccess: (result) => {
      toast.success(
        t("mufadala.allocated", { confirmed: result.confirmed, rejected: result.rejected }),
      );
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  const decideMutation = useMutation({
    mutationFn: decidePreferenceSubmission,
    onSuccess: () => {
      toast.success(t("mufadala.decided"));
      invalidate();
    },
    onError: (error: Error) =>
      toast.error(t(`mufadala.errors.${error.message}`, t("common.error"))),
  });

  if (roundsQuery.isLoading) return <ListSkeleton />;
  if (rounds.length === 0) {
    return <EmptyState title={t("mufadala.noRounds")} description={t("mufadala.noRoundsHint")} />;
  }

  const current = rounds.find((r) => r.id === activeRound) ?? null;

  return (
    <div className="space-y-6">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-start">{t("mufadala.rounds")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select value={activeRound ?? ""} onValueChange={setSelected}>
            <SelectTrigger className="max-w-md">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rounds.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {ar ? r.name_ar : r.name_en} — {t(`mufadala.round.${r.status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {current ? (
            <div className="flex flex-wrap items-center gap-2">
              {(["draft", "open", "closed", "published"] as RoundStatusValue[]).map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={current.status === status ? "default" : "outline"}
                  disabled={statusMutation.isPending || current.status === status}
                  onClick={() => statusMutation.mutate({ data: { roundId: current.id, status } })}
                >
                  {t(`mufadala.round.${status}`)}
                </Button>
              ))}
              <Button
                size="sm"
                variant="secondary"
                disabled={allocateMutation.isPending || current.status === "open"}
                onClick={() => allocateMutation.mutate({ data: { roundId: current.id } })}
              >
                <Play className="me-2 size-4" />
                {t("mufadala.allocate")}
              </Button>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground text-start">{t("mufadala.allocateHint")}</p>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-start">{t("mufadala.queue")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {submissionsQuery.isLoading ? <ListSkeleton /> : null}
          {(submissionsQuery.data ?? []).length === 0 && !submissionsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground text-start">{t("mufadala.emptyQueue")}</p>
          ) : null}
          {(submissionsQuery.data ?? []).map((s) => {
            // PostgREST returns embedded rows as arrays or objects depending on
            // the relationship, so normalise before reading names.
            const student = s.students as unknown as {
              student_number: string;
              profiles:
                | { full_name_ar: string | null; full_name_en: string | null }
                | { full_name_ar: string | null; full_name_en: string | null }[]
                | null;
            } | null;
            const holder = Array.isArray(student?.profiles)
              ? (student?.profiles[0] ?? null)
              : (student?.profiles ?? null);
            const items = (s.preference_items ?? []) as unknown as {
              id: string;
              rank: number;
              outcome: string;
              outcome_reason: string | null;
              course_offerings: {
                section_number: string;
                courses: { code: string; title_ar: string; title_en: string } | null;
              } | null;
            }[];
            return (
              <div key={s.id} className="min-w-0 space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-start">
                    {(ar ? holder?.full_name_ar : holder?.full_name_en) ?? student?.student_number}
                  </span>
                  <span className="text-xs text-muted-foreground">{student?.student_number}</span>

                  <Badge variant={statusVariant(s.status)}>
                    {t(`mufadala.submission.${s.status}`)}
                  </Badge>
                </div>
                <ol className="space-y-1 text-sm text-start">
                  {items
                    .slice()
                    .sort((a, b) => a.rank - b.rank)
                    .map((i) => (
                      <li key={i.id} className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground">{i.rank}.</span>
                        <span className="min-w-0 truncate">
                          {i.course_offerings?.courses?.code} —{" "}
                          {ar
                            ? i.course_offerings?.courses?.title_ar
                            : i.course_offerings?.courses?.title_en}
                        </span>
                        <Badge variant={outcomeVariant(i.outcome)}>
                          {t(`mufadala.outcome.${i.outcome}`)}
                        </Badge>
                        {i.outcome_reason ? (
                          <span className="text-xs text-muted-foreground">{i.outcome_reason}</span>
                        ) : null}
                      </li>
                    ))}
                </ol>
                <div className="flex flex-wrap gap-2">
                  {(["validated", "under_review", "confirmed", "rejected"] as const).map(
                    (decision) => (
                      <Button
                        key={decision}
                        size="sm"
                        variant={decision === "rejected" ? "destructive" : "outline"}
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate({
                            data: { submissionId: s.id, decision },
                          })
                        }
                      >
                        {t(`mufadala.submission.${decision}`)}
                      </Button>
                    ),
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
