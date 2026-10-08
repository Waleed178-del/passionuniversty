/**
 * Scholarships and fee waivers — the staff side.
 *
 * Three panels: the programmes list, the award queue (propose, approve, reject,
 * revoke) and the appeals queue. Every decision is refused or accepted by the
 * server; this screen never computes an amount that money depends on — it only
 * shows the figure the programme implies and lets finance override it.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import {
  appealQueue,
  awardQueue,
  decideAppeal,
  decideAward,
  listProgrammes,
  proposeAward,
  saveProgramme,
} from "@/lib/scholarships.functions";
import { SCHOLARSHIP_KINDS } from "@/lib/scholarships.schemas";

const emptyProgramme = {
  nameAr: "",
  nameEn: "",
  funder: "",
  kind: "percentage" as (typeof SCHOLARSHIP_KINDS)[number],
  value: "0",
  seatsPerTerm: "0",
};

export function ScholarshipsAdmin({ canDecide }: { canDecide: boolean }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const loadProgrammes = useServerFn(listProgrammes);
  const loadAwards = useServerFn(awardQueue);
  const loadAppeals = useServerFn(appealQueue);
  const save = useServerFn(saveProgramme);
  const propose = useServerFn(proposeAward);
  const decide = useServerFn(decideAward);
  const decideOnAppeal = useServerFn(decideAppeal);

  const [form, setForm] = useState(emptyProgramme);
  const [draft, setDraft] = useState({ programmeId: "", studentId: "", termId: "" });
  const [studentSearch, setStudentSearch] = useState("");
  const [reason, setReason] = useState<Record<string, string>>({});

  const onError = (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message }));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["scholarship-programmes"] });
    void qc.invalidateQueries({ queryKey: ["scholarship-awards"] });
    void qc.invalidateQueries({ queryKey: ["scholarship-appeals"] });
  };

  const programmes = useQuery({
    queryKey: ["scholarship-programmes"],
    queryFn: () => loadProgrammes({}),
  });
  const awards = useQuery({
    queryKey: ["scholarship-awards"],
    queryFn: () => loadAwards({ data: {} as never }),
  });
  const appeals = useQuery({
    queryKey: ["scholarship-appeals"],
    enabled: canDecide,
    queryFn: () => loadAppeals({}),
  });

  const { data: students = [] } = useQuery({
    queryKey: ["scholarship-students", studentSearch],
    queryFn: async () => {
      let q = supabase
        .from("students")
        .select("id,student_number")
        .order("student_number")
        .limit(20);
      if (studentSearch) q = q.ilike("student_number", `%${studentSearch}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          nameAr: form.nameAr,
          nameEn: form.nameEn,
          funder: form.funder || null,
          kind: form.kind,
          value: Number(form.value) || 0,
          seatsPerTerm: Number(form.seatsPerTerm) || 0,
          isActive: true,
          displayOrder: 0,
        } as never,
      }),
    onSuccess: () => {
      toast.success(t("scholarships.saved"));
      setForm(emptyProgramme);
      refresh();
    },
    onError,
  });

  const proposeMutation = useMutation({
    mutationFn: () => propose({ data: draft as never }),
    onSuccess: () => {
      toast.success(t("scholarships.proposed"));
      setDraft({ programmeId: "", studentId: "", termId: "" });
      refresh();
    },
    onError,
  });

  const decideMutation = useMutation({
    mutationFn: (input: { awardId: string; decision: string }) =>
      decide({
        data: {
          awardId: input.awardId,
          decision: input.decision,
          reason: reason[input.awardId] || undefined,
        } as never,
      }),
    onSuccess: () => {
      toast.success(t("scholarships.decided"));
      refresh();
    },
    onError,
  });

  const appealMutation = useMutation({
    mutationFn: (input: { appealId: string; outcome: "upheld" | "denied" }) =>
      decideOnAppeal({
        data: {
          appealId: input.appealId,
          outcome: input.outcome,
          outcomeReason: reason[input.appealId] || t("scholarships.noReason"),
        } as never,
      }),
    onSuccess: () => {
      toast.success(t("scholarships.decided"));
      refresh();
    },
    onError,
  });

  if (programmes.isLoading || awards.isLoading) return <ListSkeleton />;

  const localised = (row: any) =>
    (i18n.language === "ar" ? row?.name_ar : row?.name_en) ?? row?.name_en ?? row?.name_ar ?? "";
  const terms = awards.data?.terms ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("scholarships.intro")}</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("scholarships.programmes")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(programmes.data ?? []).length === 0 ? (
              <EmptyState title={t("scholarships.noProgrammes")} />
            ) : (
              <ul className="space-y-2">
                {(programmes.data ?? []).map((p: any) => (
                  <li key={p.id} className="rounded-md bg-muted/40 p-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{localised(p)}</span>
                      <Badge variant={p.is_active ? "default" : "secondary"}>
                        {t(`scholarships.kinds.${p.kind}`, { defaultValue: p.kind })}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.funder ? `${p.funder} · ` : ""}
                      {t("scholarships.seats", { count: p.seats_per_term })}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2 border-t pt-3">
              <p className="text-sm font-medium">{t("scholarships.newProgramme")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label>{t("scholarships.nameAr")}</Label>
                  <Input
                    value={form.nameAr}
                    onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("scholarships.nameEn")}</Label>
                  <Input
                    value={form.nameEn}
                    onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("scholarships.funder")}</Label>
                  <Input
                    value={form.funder}
                    onChange={(e) => setForm({ ...form, funder: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("scholarships.kind")}</Label>
                  <Select
                    value={form.kind}
                    onValueChange={(v) => setForm({ ...form, kind: v as typeof form.kind })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SCHOLARSHIP_KINDS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {t(`scholarships.kinds.${k}`, { defaultValue: k })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("scholarships.value")}</Label>
                  <Input
                    type="number"
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("scholarships.seatsPerTerm")}</Label>
                  <Input
                    type="number"
                    value={form.seatsPerTerm}
                    onChange={(e) => setForm({ ...form, seatsPerTerm: e.target.value })}
                  />
                </div>
              </div>
              <Button
                size="sm"
                disabled={
                  saveMutation.isPending || form.nameAr.length < 2 || form.nameEn.length < 2
                }
                onClick={() => saveMutation.mutate()}
              >
                {t("common.save")}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("scholarships.newAward")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>{t("fees.studentSearch")}</Label>
              <Input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} />
              <Select
                value={draft.studentId}
                onValueChange={(v) => setDraft({ ...draft, studentId: v })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder={t("fees.selectStudent")} />
                </SelectTrigger>
                <SelectContent>
                  {students.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.student_number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("scholarships.programme")}</Label>
              <Select
                value={draft.programmeId}
                onValueChange={(v) => setDraft({ ...draft, programmeId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(programmes.data ?? [])
                    .filter((p: any) => p.is_active)
                    .map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {localised(p)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("scholarships.term")}</Label>
              <Select value={draft.termId} onValueChange={(v) => setDraft({ ...draft, termId: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {terms.map((tm: any) => (
                    <SelectItem key={tm.id} value={tm.id}>
                      {localised(tm)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              disabled={
                !draft.studentId || !draft.programmeId || !draft.termId || proposeMutation.isPending
              }
              onClick={() => proposeMutation.mutate()}
            >
              {t("scholarships.propose")}
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("scholarships.queue")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(awards.data?.awards ?? []).length === 0 ? (
            <EmptyState title={t("scholarships.noAwards")} />
          ) : (
            (awards.data?.awards ?? []).map((a: any) => (
              <div key={a.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {a.student.studentNumber} · {localised(a.programme)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {localised(a.term)} ·{" "}
                      {Number(a.final_amount ?? a.proposed_amount ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={a.status === "active" ? "default" : "secondary"}>
                    {t(`scholarships.statuses.${a.status}`, { defaultValue: a.status })}
                  </Badge>
                </div>

                {canDecide && (a.status === "proposed" || a.status === "active") && (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      rows={2}
                      placeholder={t("scholarships.reasonPlaceholder")}
                      value={reason[a.id] ?? ""}
                      onChange={(e) => setReason({ ...reason, [a.id]: e.target.value })}
                    />
                    <div className="flex flex-wrap gap-2">
                      {a.status === "proposed" && (
                        <>
                          <Button
                            size="sm"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              decideMutation.mutate({ awardId: a.id, decision: "approve" })
                            }
                          >
                            {t("scholarships.approve")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={decideMutation.isPending || !(reason[a.id] ?? "").trim()}
                            onClick={() =>
                              decideMutation.mutate({ awardId: a.id, decision: "reject" })
                            }
                          >
                            {t("scholarships.reject")}
                          </Button>
                        </>
                      )}
                      {a.status === "active" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={decideMutation.isPending || !(reason[a.id] ?? "").trim()}
                          onClick={() =>
                            decideMutation.mutate({ awardId: a.id, decision: "revoke" })
                          }
                        >
                          {t("scholarships.revoke")}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {canDecide && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("scholarships.appeals")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(appeals.data ?? []).filter((ap: any) => ap.status === "submitted").length === 0 ? (
              <EmptyState title={t("scholarships.noAppeals")} />
            ) : (
              (appeals.data ?? [])
                .filter((ap: any) => ap.status === "submitted")
                .map((ap: any) => (
                  <div key={ap.id} className="space-y-2 rounded-md border p-3">
                    <p className="text-sm">{ap.statement}</p>
                    <Textarea
                      rows={2}
                      placeholder={t("scholarships.outcomeReason")}
                      value={reason[ap.id] ?? ""}
                      onChange={(e) => setReason({ ...reason, [ap.id]: e.target.value })}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={appealMutation.isPending || !(reason[ap.id] ?? "").trim()}
                        onClick={() =>
                          appealMutation.mutate({ appealId: ap.id, outcome: "upheld" })
                        }
                      >
                        {t("scholarships.uphold")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={appealMutation.isPending || !(reason[ap.id] ?? "").trim()}
                        onClick={() =>
                          appealMutation.mutate({ appealId: ap.id, outcome: "denied" })
                        }
                      >
                        {t("scholarships.deny")}
                      </Button>
                    </div>
                  </div>
                ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
