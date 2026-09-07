import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { useFormatDate } from "@/lib/format-date";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Pagination } from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  alumniRegister,
  decideOutreach,
  graduationCandidates,
  logOutreach,
  myAlumniRecord,
  pendingOutreach,
  saveAlumnus,
  saveEmployment,
  saveFurtherStudy,
  updateOwnAlumniProfile,
} from "@/lib/alumni.functions";
import { OUTREACH_CHANNELS, outcomeRate } from "@/lib/alumni.schemas";
import { ALUMNI_OFFICER_ROLE_NAMES, OUTREACH_APPROVER_ROLE_NAMES } from "@/lib/alumni-client";

export const Route = createFileRoute("/_authenticated/alumni")({
  head: () => ({
    meta: [
      { title: "Alumni — Passion International University" },
      {
        name: "description",
        content:
          "Graduate records, employment and further-study outcomes, and the outreach log for the alumni office.",
      },
      { property: "og:title", content: "Alumni — Passion International University" },
      {
        property: "og:description",
        content: "Graduate outcomes and contact records, with consent respected on every message.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AlumniPage,
});

function AlumniPage() {
  const { t, i18n } = useTranslation();
  const { hasRole } = useAuth();
  const isOfficer = ALUMNI_OFFICER_ROLE_NAMES.some((r) => hasRole(r as AppRole));
  const isApprover = OUTREACH_APPROVER_ROLE_NAMES.some((r) => hasRole(r as AppRole));
  const ar = i18n.language.startsWith("ar");

  return (
    <div className="space-y-6">
      <PageHeader title={t("alumni.title")} description={t("alumni.intro")} />
      <Tabs defaultValue={isOfficer ? "register" : "mine"}>
        <TabsList>
          {isOfficer && <TabsTrigger value="register">{t("alumni.register")}</TabsTrigger>}
          {isApprover && <TabsTrigger value="approvals">{t("alumni.approvals")}</TabsTrigger>}
          <TabsTrigger value="mine">{t("alumni.mine")}</TabsTrigger>
        </TabsList>
        {isOfficer && (
          <TabsContent value="register" className="mt-4">
            <Register ar={ar} />
          </TabsContent>
        )}
        {isApprover && (
          <TabsContent value="approvals" className="mt-4">
            <OutreachApprovals ar={ar} />
          </TabsContent>
        )}
        <TabsContent value="mine" className="mt-4">
          <MyRecord />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* --------------------------- outreach approvals --------------------------- */

/**
 * The supervisory queue. An officer's outreach request sits here until someone
 * else approves it; the database refuses self-approval and re-checks consent at
 * the moment of the decision, so this screen cannot be the weak link.
 */
function OutreachApprovals({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formatDate = useFormatDate();
  const load = useServerFn(pendingOutreach);
  const decide = useServerFn(decideOutreach);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const query = useQuery({ queryKey: ["alumni-outreach-pending"], queryFn: () => load() });

  const mutation = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) =>
      decide({ data: { ...input, note: notes[input.id]?.trim() || undefined } } as never),
    onSuccess: () => {
      toast.success(t("alumni.decisionSaved"));
      void qc.invalidateQueries({ queryKey: ["alumni-outreach-pending"] });
      void qc.invalidateQueries({ queryKey: ["alumni-register"] });
    },
    onError: () => toast.error(t("alumni.decisionFailed")),
  });

  const rows = (query.data ?? []) as any[];

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <p className="text-sm text-muted-foreground">{t("alumni.approvalsIntro")}</p>
        {query.isPending ? (
          <ListSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState title={t("alumni.approvalsEmpty")} />
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              const p = row.alumni?.students?.profiles ?? {};
              const name =
                (ar ? p.full_name_ar : p.full_name_en) || p.full_name_en || p.full_name_ar || "—";
              return (
                <div key={row.id} className="space-y-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{name}</span>
                    <Badge variant="secondary">{t(`alumni.channels.${row.channel}`)}</Badge>
                    <Badge variant="outline">{t("alumni.pending")}</Badge>
                    {row.alumni?.contact_consent ? null : (
                      <Badge variant="destructive">{t("alumni.consentNo")}</Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {t("alumni.requestedBy")}: {formatDate(row.created_at)}
                    </span>
                  </div>
                  <p className="text-sm">{row.summary}</p>
                  <Textarea
                    rows={2}
                    value={notes[row.id] ?? ""}
                    placeholder={t("alumni.decisionNote")}
                    onChange={(e) => setNotes({ ...notes, [row.id]: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={mutation.isPending || row.alumni?.contact_consent !== true}
                      onClick={() => mutation.mutate({ id: row.id, approve: true })}
                    >
                      {t("alumni.approve")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ id: row.id, approve: false })}
                    >
                      {t("alumni.reject")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function nameOf(row: any, ar: boolean): string {
  const p = row?.students?.profiles ?? {};
  return (ar ? p.full_name_ar : p.full_name_en) || p.full_name_en || p.full_name_ar || "—";
}

/* ------------------------------- register ------------------------------- */

function Register({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formatDate = useFormatDate();
  const load = useServerFn(alumniRegister);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const { page, limit, setPage, setLimit } = usePagination();
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["alumni-register", debounced, page, limit],
    queryFn: () =>
      load({ data: { search: debounced || undefined, page, pageSize: limit } } as never),
    placeholderData: keepPreviousData,
  });

  const rows = query.data?.rows ?? [];
  const rate = outcomeRate({
    withOutcome: query.data?.withOutcome ?? 0,
    total: rows.length,
  });

  return (
    <div className="space-y-4">
      <NewAlumnus onSaved={() => qc.invalidateQueries({ queryKey: ["alumni-register"] })} />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label htmlFor="alumni-search">{t("alumni.search")}</Label>
          <Input
            id="alumni-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("alumni.searchPlaceholder")}
          />
        </div>
        <Badge variant="secondary">{t("alumni.outcomeRate", { rate })}</Badge>
      </div>

      {query.isLoading ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState title={t("alumni.noAlumni")} />
      ) : (
        <div className="space-y-3">
          {rows.map((row: any) => {
            const jobs = row.alumni_employment ?? [];
            const study = row.alumni_further_study ?? [];
            const current = jobs.find((j: any) => !j.ended_on);
            return (
              <Card key={row.id}>
                <CardContent className="space-y-3 pt-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{nameOf(row, ar)}</p>
                      <p className="text-sm text-muted-foreground">
                        {row.students?.student_number} · {row.graduation_year}
                        {row.programs
                          ? ` · ${ar ? row.programs.name_ar : row.programs.name_en}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {row.contact_consent ? (
                        <Badge>{t("alumni.consentYes")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("alumni.consentNo")}</Badge>
                      )}
                      {current ? (
                        <Badge variant="secondary">
                          {current.job_title} — {current.employer}
                        </Badge>
                      ) : null}
                      {study.length > 0 ? (
                        <Badge variant="secondary">{t("alumni.studying")}</Badge>
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setOpenId(openId === row.id ? null : row.id)}
                      >
                        {openId === row.id ? t("alumni.hide") : t("alumni.manage")}
                      </Button>
                    </div>
                  </div>

                  {jobs.length > 0 && (
                    <ul className="space-y-1 text-sm text-muted-foreground">
                      {jobs.map((j: any) => (
                        <li key={j.id}>
                          {j.job_title} — {j.employer} · {formatDate(j.started_on)}
                          {j.ended_on ? ` → ${formatDate(j.ended_on)}` : ` → ${t("alumni.now")}`}
                        </li>
                      ))}
                    </ul>
                  )}

                  {openId === row.id && (
                    <ManagePanel
                      alumniId={row.id}
                      canContact={row.contact_consent === true}
                      onDone={() => qc.invalidateQueries({ queryKey: ["alumni-register"] })}
                    />
                  )}
                </CardContent>
              </Card>
            );
          })}
          <Pagination
            meta={paginationMeta(page, limit, query.data?.total ?? 0)}
            onPageChange={setPage}
            onLimitChange={setLimit}
            isFetching={query.isFetching}
          />
        </div>
      )}
    </div>
  );
}

function NewAlumnus({ onSaved }: { onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const loadCandidates = useServerFn(graduationCandidates);
  const save = useServerFn(saveAlumnus);
  const [open, setOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const debounced = useDebouncedValue(studentSearch, 300);
  const [studentId, setStudentId] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [consent, setConsent] = useState(false);

  const candidates = useQuery({
    queryKey: ["alumni-candidates", debounced],
    queryFn: () => loadCandidates({ data: { search: debounced || undefined } } as never),
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          studentId,
          graduationYear: Number(year),
          contactConsent: consent,
        },
      } as never),
    onSuccess: () => {
      toast.success(t("alumni.saved"));
      setStudentId("");
      setConsent(false);
      onSaved();
    },
    onError: () => toast.error(t("common.error")),
  });

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t("alumni.newAlumnus")}
      </Button>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <Label htmlFor="student-search">{t("alumni.student")}</Label>
          <Input
            id="student-search"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder={t("alumni.studentPlaceholder")}
          />
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger className="mt-2">
              <SelectValue placeholder={t("alumni.choose")} />
            </SelectTrigger>
            <SelectContent>
              {(candidates.data ?? []).map((s: any) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.student_number} —{" "}
                  {(ar ? s.profiles?.full_name_ar : s.profiles?.full_name_en) ?? ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="grad-year">{t("alumni.graduationYear")}</Label>
          <Input
            id="grad-year"
            type="number"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 md:col-span-2">
          <Switch id="consent" checked={consent} onCheckedChange={setConsent} />
          <Label htmlFor="consent">{t("alumni.consentLabel")}</Label>
        </div>
        <div className="flex items-end gap-2">
          <Button
            onClick={() => mutation.mutate()}
            disabled={!studentId || mutation.isPending}
          >
            {t("common.save")}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ManagePanel({
  alumniId,
  canContact,
  onDone,
}: {
  alumniId: string;
  canContact: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const addJob = useServerFn(saveEmployment);
  const addStudy = useServerFn(saveFurtherStudy);
  const addOutreach = useServerFn(logOutreach);

  const [job, setJob] = useState({ employer: "", jobTitle: "", startedOn: "" });
  const [study, setStudy] = useState({ institution: "", qualification: "", startedOn: "" });
  const [reach, setReach] = useState({
    channel: OUTREACH_CHANNELS[0] as (typeof OUTREACH_CHANNELS)[number],
    summary: "",
  });

  const jobMutation = useMutation({
    mutationFn: () => addJob({ data: { alumniId, ...job, relatedToStudy: true } } as never),
    onSuccess: () => {
      toast.success(t("alumni.saved"));
      setJob({ employer: "", jobTitle: "", startedOn: "" });
      onDone();
    },
    onError: () => toast.error(t("common.error")),
  });

  const studyMutation = useMutation({
    mutationFn: () => addStudy({ data: { alumniId, ...study } } as never),
    onSuccess: () => {
      toast.success(t("alumni.saved"));
      setStudy({ institution: "", qualification: "", startedOn: "" });
      onDone();
    },
    onError: () => toast.error(t("common.error")),
  });

  const reachMutation = useMutation({
    mutationFn: () => addOutreach({ data: { alumniId, ...reach } } as never),
    onSuccess: () => {
      toast.success(t("alumni.outreachLogged"));
      setReach({ ...reach, summary: "" });
    },
    onError: () => toast.error(t("alumni.outreachRefused")),
  });

  return (
    <div className="grid gap-4 border-t pt-4 md:grid-cols-3">
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("alumni.addJob")}</p>
        <Input
          value={job.employer}
          onChange={(e) => setJob({ ...job, employer: e.target.value })}
          placeholder={t("alumni.employer")}
        />
        <Input
          value={job.jobTitle}
          onChange={(e) => setJob({ ...job, jobTitle: e.target.value })}
          placeholder={t("alumni.jobTitle")}
        />
        <Input
          type="date"
          value={job.startedOn}
          onChange={(e) => setJob({ ...job, startedOn: e.target.value })}
        />
        <Button
          size="sm"
          onClick={() => jobMutation.mutate()}
          disabled={!job.employer || !job.jobTitle || !job.startedOn || jobMutation.isPending}
        >
          {t("common.save")}
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("alumni.addStudy")}</p>
        <Input
          value={study.institution}
          onChange={(e) => setStudy({ ...study, institution: e.target.value })}
          placeholder={t("alumni.institution")}
        />
        <Input
          value={study.qualification}
          onChange={(e) => setStudy({ ...study, qualification: e.target.value })}
          placeholder={t("alumni.qualification")}
        />
        <Input
          type="date"
          value={study.startedOn}
          onChange={(e) => setStudy({ ...study, startedOn: e.target.value })}
        />
        <Button
          size="sm"
          onClick={() => studyMutation.mutate()}
          disabled={
            !study.institution || !study.qualification || !study.startedOn || studyMutation.isPending
          }
        >
          {t("common.save")}
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("alumni.addOutreach")}</p>
        {!canContact && (
          <p className="text-sm text-destructive">{t("alumni.consentBlocked")}</p>
        )}
        <Select
          value={reach.channel}
          onValueChange={(v) => setReach({ ...reach, channel: v as never })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OUTREACH_CHANNELS.map((c) => (
              <SelectItem key={c} value={c}>
                {t(`alumni.channels.${c}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Textarea
          value={reach.summary}
          onChange={(e) => setReach({ ...reach, summary: e.target.value })}
          placeholder={t("alumni.outreachPlaceholder")}
          rows={3}
        />
        <Button
          size="sm"
          onClick={() => reachMutation.mutate()}
          disabled={!canContact || reach.summary.trim().length < 5 || reachMutation.isPending}
        >
          {t("alumni.logOutreach")}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------ own record ------------------------------ */

function MyRecord() {
  const { t } = useTranslation();
  const load = useServerFn(myAlumniRecord);
  const update = useServerFn(updateOwnAlumniProfile);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["my-alumni-record"],
    queryFn: () => load(),
  });

  const record = query.data as any;
  const [form, setForm] = useState<{
    contactEmail: string;
    contactPhone: string;
    city: string;
    country: string;
    contactConsent: boolean;
  } | null>(null);

  const current = form ?? {
    contactEmail: record?.contact_email ?? "",
    contactPhone: record?.contact_phone ?? "",
    city: record?.city ?? "",
    country: record?.country ?? "",
    contactConsent: record?.contact_consent === true,
  };

  const mutation = useMutation({
    mutationFn: () =>
      update({
        data: {
          contactEmail: current.contactEmail || undefined,
          contactPhone: current.contactPhone || undefined,
          city: current.city || undefined,
          country: current.country || undefined,
          contactConsent: current.contactConsent,
        },
      } as never),
    onSuccess: () => {
      toast.success(t("alumni.saved"));
      qc.invalidateQueries({ queryKey: ["my-alumni-record"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  if (query.isLoading) return <ListSkeleton />;
  if (!record) return <EmptyState title={t("alumni.noRecord")} />;

  return (
    <Card>
      <CardContent className="grid gap-3 pt-6 md:grid-cols-2">
        <div>
          <Label htmlFor="my-email">{t("alumni.contactEmail")}</Label>
          <Input
            id="my-email"
            value={current.contactEmail}
            onChange={(e) => setForm({ ...current, contactEmail: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="my-phone">{t("alumni.contactPhone")}</Label>
          <Input
            id="my-phone"
            value={current.contactPhone}
            onChange={(e) => setForm({ ...current, contactPhone: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="my-city">{t("alumni.city")}</Label>
          <Input
            id="my-city"
            value={current.city}
            onChange={(e) => setForm({ ...current, city: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="my-country">{t("alumni.country")}</Label>
          <Input
            id="my-country"
            value={current.country}
            onChange={(e) => setForm({ ...current, country: e.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 md:col-span-2">
          <Switch
            id="my-consent"
            checked={current.contactConsent}
            onCheckedChange={(v) => setForm({ ...current, contactConsent: v })}
          />
          <Label htmlFor="my-consent">{t("alumni.consentLabel")}</Label>
        </div>
        <div className="md:col-span-2">
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
