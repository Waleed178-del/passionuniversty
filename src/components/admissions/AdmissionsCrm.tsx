/**
 * Admissions CRM triage dashboard.
 *
 * Applications are leads: they live in `admissions` only, with no student and
 * no account behind them, until an officer runs "Approve & provision account".
 * Every mutation goes through a server function so the role check and the audit
 * entry happen once, server-side.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TableSkeleton } from "@/components/common/DataState";
import { RequestErrorState } from "@/components/common/RequestErrorState";
import { Pagination } from "@/components/common/Pagination";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useLocaleName } from "@/lib/sis";
import { TRIAGE_STATUSES, type TriageStatusValue } from "@/lib/admissions-crm.schemas";
import {
  createAdmissionApplication,
  deleteAdmissionApplication,
  getAdmissionApplicationCounts,
  listAdmissionApplications,
  provisionAdmissionAccount,
  setAdmissionApplicationReview,
  setAdmissionApplicationStatus,
  updateAdmissionApplication,
} from "@/lib/admissions-crm.functions";
import {
  ApplicationFields,
  draftIsComplete,
  draftPayload,
  emptyDraft,
  SPECIALIZATION_OTHER,
  type ApplicationDraft,
} from "@/components/admissions/ApplicationFields";
import {
  ApplicationReviewDialog,
  cycleCode,
  whatsappUrl,
} from "@/components/admissions/ApplicationReviewDialog";

type Named = { id: string; name_ar: string; name_en: string; start_date?: string | null };

type Row = {
  id: string;
  application_no: number;
  applicant_full_name: string | null;
  applicant_email: string | null;
  applicant_phone: string | null;
  date_of_birth: string | null;
  applicant_national_id_last4: string | null;
  program_id: string | null;
  term_id: string | null;
  status: TriageStatusValue;
  source: string | null;
  gender: string | null;
  nationality: string | null;
  physical_address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  previous_institution: string | null;
  high_school_gpa: number | null;
  passport_no?: string | null;
  first_name_ar?: string | null;
  first_name_en?: string | null;
  last_name_ar?: string | null;
  last_name_en?: string | null;
  father_name_ar?: string | null;
  father_name_en?: string | null;
  mother_name_ar?: string | null;
  mother_name_en?: string | null;
  prior_certificate_level?: string | null;
  prior_certificate_issuer?: string | null;
  prior_certificate_college?: string | null;
  prior_certificate_specialization?: string | null;
  prior_certificate_date?: string | null;
  prior_certificate_average?: number | null;
  target_degree_level?: string | null;
  target_faculty_id?: string | null;
  target_specialization_other?: string | null;
  guardian_full_name?: string | null;
  guardian_relation?: string | null;
  guardian_phone?: string | null;
  guardian_consent_at?: string | null;
  nomination_summary?: string | null;
  doc_portfolio_path?: string | null;
  review_identity_verified?: boolean | null;
  review_documents_verified?: boolean | null;
  reviewed_at?: string | null;
  review_notes?: string | null;
  notes: string | null;
  doc_identity_path?: string | null;
  doc_certificate_path?: string | null;
  doc_photo_path?: string | null;
  provisioned_user_id: string | null;
  provisioned_student_id: string | null;
  provisioned_at: string | null;
  submitted_at?: string | null;
  created_at: string;
  programs?: Named | null;
};

function statusVariant(s: string): "default" | "secondary" | "destructive" | "outline" {
  if (s === "final_accept") return "default";
  if (s === "rejected") return "destructive";
  if (s === "conditional_accept" || s === "deferred") return "secondary";
  return "outline";
}

function rowToDraft(row: Row): ApplicationDraft {
  return {
    // Uploaded documents are managed on the public intake path, not edited here.
    docIdentityPath: "",
    docCertificatePath: "",
    docPhotoPath: "",
    applicantFullName: row.applicant_full_name ?? "",
    applicantEmail: row.applicant_email ?? "",
    applicantPhone: row.applicant_phone ?? "",
    // Left blank on purpose: the stored identifier is encrypted and never sent
    // to the browser. Empty means "leave unchanged"; typing replaces it.
    applicantNationalId: "",
    dateOfBirth: row.date_of_birth ?? "",
    programId: row.program_id ?? (row.target_specialization_other ? SPECIALIZATION_OTHER : ""),
    termId: row.term_id ?? "",
    // Legacy rows may hold a value the form no longer offers (e.g. the retired
    // "undisclosed"). Treat anything unknown as blank so the edit still saves.
    gender: (["male", "female", "other"] as const).includes(
      (row.gender ?? "") as "male" | "female" | "other",
    )
      ? (row.gender as ApplicationDraft["gender"])
      : "",
    nationality: row.nationality ?? "",
    physicalAddress: row.physical_address ?? "",
    emergencyContactName: row.emergency_contact_name ?? "",
    emergencyContactPhone: row.emergency_contact_phone ?? "",
    emergencyContactRelation: row.emergency_contact_relation ?? "",
    previousInstitution: row.previous_institution ?? "",
    highSchoolGpa: row.high_school_gpa == null ? "" : String(row.high_school_gpa),
    passportNo: row.passport_no ?? "",
    firstNameAr: row.first_name_ar ?? "",
    firstNameEn: row.first_name_en ?? "",
    lastNameAr: row.last_name_ar ?? "",
    lastNameEn: row.last_name_en ?? "",
    fatherNameAr: row.father_name_ar ?? "",
    fatherNameEn: row.father_name_en ?? "",
    motherNameAr: row.mother_name_ar ?? "",
    motherNameEn: row.mother_name_en ?? "",
    priorCertificateLevel: row.prior_certificate_level ?? "",
    priorCertificateIssuer: row.prior_certificate_issuer ?? "",
    priorCertificateCollege: row.prior_certificate_college ?? "",
    priorCertificateSpecialization: row.prior_certificate_specialization ?? "",
    priorCertificateDate: row.prior_certificate_date ?? "",
    priorCertificateAverage:
      row.prior_certificate_average == null ? "" : String(row.prior_certificate_average),
    targetDegreeLevel: row.target_degree_level ?? "",
    targetFacultyId: row.target_faculty_id ?? "",
    targetSpecializationOther: row.target_specialization_other ?? "",
    guardianFullName: row.guardian_full_name ?? "",
    guardianRelation: row.guardian_relation ?? "",
    guardianPhone: row.guardian_phone ?? "",
    guardianConsent: Boolean(row.guardian_consent_at),
    nominationSummary: row.nomination_summary ?? "",
    notes: row.notes ?? "",
  };
}

export function AdmissionsCrm() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [status, setStatus] = useState<TriageStatusValue | "all">("all");
  const [view, setView] = useState<"inbox" | "awaiting_account" | "all">("inbox");
  const [credentials, setCredentials] = useState<{
    name: string;
    email: string;
    password: string | null;
    studentNumber: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [sort, setSort] = useState<"application_no" | "created_at">("application_no");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const { page, limit, setPage, setLimit, reset } = usePagination();

  const [editRow, setEditRow] = useState<Row | null>(null);
  const [viewRow, setViewRow] = useState<Row | null>(null);
  const [draft, setDraft] = useState<ApplicationDraft>(emptyDraft);
  const [creating, setCreating] = useState(false);
  const [deleteRow, setDeleteRow] = useState<Row | null>(null);
  const [statusRow, setStatusRow] = useState<Row | null>(null);
  const [nextStatus, setNextStatus] = useState<TriageStatusValue>("under_review");
  const [statusNote, setStatusNote] = useState("");
  const [provisionRow, setProvisionRow] = useState<Row | null>(null);
  // Reviewer checklist for the open application; reset whenever it changes.
  const [review, setReview] = useState({ identity: false, documents: false, notes: "" });
  useEffect(() => {
    setReview({
      identity: Boolean(editRow?.review_identity_verified),
      documents: Boolean(editRow?.review_documents_verified),
      notes: editRow?.review_notes ?? "",
    });
  }, [editRow]);

  const list = useServerFn(listAdmissionApplications);
  const counts = useServerFn(getAdmissionApplicationCounts);
  const createFn = useServerFn(createAdmissionApplication);
  const updateFn = useServerFn(updateAdmissionApplication);
  const statusFn = useServerFn(setAdmissionApplicationStatus);
  const deleteFn = useServerFn(deleteAdmissionApplication);
  const provisionFn = useServerFn(provisionAdmissionAccount);
  const reviewFn = useServerFn(setAdmissionApplicationReview);

  const { data: programs = [] } = useQuery({
    queryKey: ["programs-lite"],
    queryFn: async () =>
      ((await supabase.from("programs").select("id,name_ar,name_en,faculty_id").order("name_en"))
        .data ?? []) as Named[],
  });
  const { data: faculties = [] } = useQuery({
    queryKey: ["faculties-lite"],
    queryFn: async () =>
      ((await supabase.from("faculties").select("id,name_ar,name_en").order("name_en")).data ??
        []) as Named[],
  });
  const { data: terms = [] } = useQuery({
    queryKey: ["terms-lite"],
    queryFn: async () =>
      ((
        await supabase
          .from("academic_terms")
          .select("id,name_ar,name_en,start_date")
          .order("start_date", {
            ascending: false,
          })
      ).data ?? []) as Named[],
  });

  const listKey = ["admissions-crm", view, status, debouncedSearch, sort, direction, page, limit];
  const {
    data,
    isLoading,
    isFetching,
    error: listError,
  } = useQuery({
    queryKey: listKey,
    queryFn: () =>
      list({
        data: { view, status, search: debouncedSearch, sort, direction, page, pageSize: limit },
      }) as Promise<{ rows: Row[]; total: number }>,
  });
  const { data: summary } = useQuery({
    queryKey: ["admissions-crm-counts"],
    queryFn: () => counts() as Promise<{ counts: Record<string, number>; total: number }>,
  });

  const rows = data?.rows ?? [];
  const meta = paginationMeta(page, limit, data?.total ?? 0);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admissions-crm"] });
    qc.invalidateQueries({ queryKey: ["admissions-crm-counts"] });
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = draftPayload(draft);
      if (creating) return createFn({ data: payload });
      // Fields this dialog does not edit must not be sent: an omitted key is
      // left untouched, while an explicit null would erase the stored value.
      // nominationSummary IS editable here and prefilled by rowToDraft, so it
      // must travel with the update or staff edits would be silently dropped.
      const {
        docIdentityPath: _i,
        docCertificatePath: _c,
        docPhotoPath: _p,
        ...editable
      } = payload;
      return updateFn({ data: { applicationId: editRow!.id, ...editable } });
    },
    onSuccess: () => {
      invalidate();
      setEditRow(null);
      setCreating(false);
      toast.success(t("crm.saved"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const changeStatus = useMutation({
    mutationFn: () =>
      statusFn({
        data: {
          applicationId: statusRow!.id,
          status: nextStatus,
          note: statusNote.trim() || null,
        },
      }),
    onSuccess: () => {
      invalidate();
      setStatusRow(null);
      setStatusNote("");
      toast.success(t("crm.statusUpdated"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { applicationId: deleteRow!.id } }),
    onSuccess: () => {
      invalidate();
      setDeleteRow(null);
      toast.success(t("crm.deleted"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const provision = useMutation({
    mutationFn: () => provisionFn({ data: { applicationId: provisionRow!.id } }),
    onSuccess: (result: { studentNumber?: string; email?: string; password?: string | null }) => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["students"] });
      setCredentials({
        name: provisionRow?.applicant_full_name ?? "",
        email: result?.email ?? provisionRow?.applicant_email ?? "",
        password: result?.password ?? null,
        studentNumber: result?.studentNumber ?? "",
      });
      setProvisionRow(null);
      toast.success(t("crm.provisioned", { number: result?.studentNumber ?? "" }));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const saveReview = useMutation({
    mutationFn: () =>
      reviewFn({
        data: {
          applicationId: editRow!.id,
          identityVerified: review.identity,
          documentsVerified: review.documents,
          reviewNotes: review.notes.trim() || null,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t("crm.reviewSaved"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const summaryChips = useMemo(
    () =>
      TRIAGE_STATUSES.map((s) => ({ status: s, count: summary?.counts?.[s] ?? 0 })).filter(
        (c) => c.count > 0,
      ),
    [summary],
  );

  return (
    <>
      <PageHeader
        title={t("crm.title")}
        description={t("crm.subtitle")}
        actions={
          <Button
            onClick={() => {
              setCreating(true);
              setEditRow(null);
              setDraft(emptyDraft);
            }}
          >
            {t("crm.newApplication")}
          </Button>
        }
      />

      <div role="tablist" className="flex flex-wrap gap-2">
        {(["inbox", "awaiting_account", "all"] as const).map((v) => (
          <Button
            key={v}
            role="tab"
            aria-selected={view === v}
            variant={view === v ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setView(v);
              reset();
            }}
          >
            {t(`crm.view.${v}`)}
          </Button>
        ))}
      </div>

      {summaryChips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {summaryChips.map((c) => (
            <Badge key={c.status} variant={statusVariant(c.status)}>
              {t(`admissionStatus.${c.status}`)}: {c.count}
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <Label>{t("crm.search")}</Label>
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              reset();
            }}
            placeholder={t("crm.searchPlaceholder")}
          />
        </div>
        <div>
          <Label>{t("sis.status")}</Label>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as TriageStatusValue | "all");
              reset();
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("crm.allStatuses")}</SelectItem>
              {TRIAGE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`admissionStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("crm.sortBy")}</Label>
          <Select
            value={sort}
            onValueChange={(v) => {
              setSort(v as typeof sort);
              reset();
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="application_no">{t("crm.applicationNo")}</SelectItem>
              <SelectItem value="created_at">{t("crm.submittedAt")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          onClick={() => setDirection(direction === "desc" ? "asc" : "desc")}
        >
          {direction === "desc" ? t("crm.newestFirst") : t("crm.oldestFirst")}
        </Button>
      </div>

      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>{t("crm.applicant")}</TableHead>
              <TableHead>{t("crm.contact")}</TableHead>
              <TableHead>{t("crm.program")}</TableHead>
              <TableHead>{t("sis.status")}</TableHead>
              <TableHead>{t("crm.submittedAt")}</TableHead>
              <TableHead>{t("crm.cycle")}</TableHead>
              <TableHead>{t("sis.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton columns={8} />
            ) : listError ? (
              <TableRow>
                <TableCell colSpan={8}>
                  <RequestErrorState error={listError} />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button,a")) return;
                    setViewRow(row);
                  }}
                >
                  <TableCell className="font-mono text-sm">{row.application_no}</TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{row.applicant_full_name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {t(`crm.source_${row.source ?? "public"}`, {
                        defaultValue: row.source ?? "",
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div>{row.applicant_email ?? "—"}</div>
                    <div className="text-muted-foreground" dir="ltr">
                      {row.applicant_phone ?? ""}
                      {whatsappUrl(row.applicant_phone) ? (
                        <a
                          href={whatsappUrl(row.applicant_phone)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ms-2 text-primary underline"
                        >
                          WhatsApp
                        </a>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.programs
                      ? pick({ name_en: row.programs.name_en, name_ar: row.programs.name_ar })
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(row.status)}>
                      {t(`admissionStatus.${row.status}`)}
                    </Badge>
                    {row.provisioned_at && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        {t("crm.provisionedTag")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(row.submitted_at ?? row.created_at).toLocaleString()}
                    {row.term_id ? (
                      <div className="mt-1">
                        {(() => {
                          const term = terms.find((item) => item.id === row.term_id);
                          return term ? pick(term) : t("crm.term");
                        })()}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {cycleCode(terms.find((item) => item.id === row.term_id)?.start_date) ?? "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setViewRow(row)}>
                        {t("crm.review.open")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCreating(false);
                          setEditRow(row);
                          setDraft(rowToDraft(row));
                        }}
                      >
                        {t("common.edit")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setStatusRow(row);
                          setNextStatus(row.status);
                          setStatusNote("");
                        }}
                      >
                        {t("crm.changeStatus")}
                      </Button>
                      {!row.provisioned_at && row.status === "final_accept" && (
                        <Button size="sm" onClick={() => setProvisionRow(row)}>
                          {t("crm.provision")}
                        </Button>
                      )}
                      {!row.provisioned_at && (
                        <Button size="sm" variant="destructive" onClick={() => setDeleteRow(row)}>
                          {t("crm.delete")}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination
          meta={meta}
          onPageChange={setPage}
          onLimitChange={setLimit}
          isFetching={isFetching}
        />
      </div>

      <ApplicationReviewDialog
        row={viewRow}
        onClose={() => setViewRow(null)}
        termLabel={(() => {
          const term = terms.find((item) => item.id === viewRow?.term_id);
          return term ? pick(term) : null;
        })()}
        facultyLabel={(() => {
          const f = faculties.find((item) => item.id === viewRow?.target_faculty_id);
          return f ? pick(f) : null;
        })()}
        programLabel={viewRow?.programs ? pick(viewRow.programs) : null}
      />

      <Dialog
        open={creating || !!editRow}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditRow(null);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {creating
                ? t("crm.newApplication")
                : `${t("crm.editApplication")} #${editRow?.application_no ?? ""}`}
            </DialogTitle>
            <DialogDescription>{t("crm.editHint")}</DialogDescription>
          </DialogHeader>
          <ApplicationFields
            value={draft}
            onChange={setDraft}
            programs={programs}
            terms={terms}
            faculties={faculties}
          />
          {!creating && editRow && (
            <div className="mt-4 space-y-3 rounded-lg border p-4">
              <p className="text-sm font-medium">{t("crm.reviewTitle")}</p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={review.identity}
                  onChange={(e) => setReview({ ...review, identity: e.target.checked })}
                />
                {t("crm.reviewIdentity")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={review.documents}
                  onChange={(e) => setReview({ ...review, documents: e.target.checked })}
                />
                {t("crm.reviewDocuments")}
              </label>
              <div>
                <Label>{t("crm.reviewNotes")}</Label>
                <Textarea
                  rows={2}
                  value={review.notes}
                  onChange={(e) => setReview({ ...review, notes: e.target.value })}
                />
              </div>
              {editRow.reviewed_at && (
                <p className="text-xs text-muted-foreground">
                  {t("crm.reviewedAt", { date: editRow.reviewed_at.slice(0, 10) })}
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={saveReview.isPending}
                onClick={() => saveReview.mutate()}
              >
                {t("crm.saveReview")}
              </Button>
            </div>
          )}

          <DialogFooter>
            <Button
              disabled={save.isPending || !draftIsComplete(draft, { staffEdit: !creating })}
              onClick={() => save.mutate()}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!statusRow} onOpenChange={(open) => !open && setStatusRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("crm.changeStatus")} #{statusRow?.application_no}
            </DialogTitle>
            <DialogDescription>{t("crm.statusHint")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("sis.status")}</Label>
              <Select
                value={nextStatus}
                onValueChange={(v) => setNextStatus(v as TriageStatusValue)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TRIAGE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`admissionStatus.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("crm.internalNote")}</Label>
              <Textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button disabled={changeStatus.isPending} onClick={() => changeStatus.mutate()}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!provisionRow} onOpenChange={(open) => !open && setProvisionRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("crm.provisionTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("crm.provisionConfirm", {
                name: provisionRow?.applicant_full_name ?? "",
                email: provisionRow?.applicant_email ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={provision.isPending}
              onClick={(e) => {
                e.preventDefault();
                provision.mutate();
              }}
            >
              {t("crm.provision")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!credentials} onOpenChange={(open) => !open && setCredentials(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("crm.credentials.title")}</DialogTitle>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3 text-sm">
              <p>
                {credentials.name} — {credentials.studentNumber}
              </p>
              <div>
                <Label>{t("crm.credentials.email")}</Label>
                <Input readOnly dir="ltr" value={credentials.email} />
              </div>
              {credentials.password ? (
                <>
                  <div>
                    <Label>{t("crm.credentials.password")}</Label>
                    <Input readOnly dir="ltr" className="font-mono" value={credentials.password} />
                  </div>
                  <p className="text-muted-foreground">{t("crm.credentials.once")}</p>
                </>
              ) : (
                <p className="text-muted-foreground">{t("crm.credentials.existing")}</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              onClick={async () => {
                if (!credentials) return;
                const text = [
                  credentials.name,
                  `${t("crm.credentials.studentNumber")}: ${credentials.studentNumber}`,
                  `${t("crm.credentials.email")}: ${credentials.email}`,
                  credentials.password
                    ? `${t("crm.credentials.password")}: ${credentials.password}`
                    : "",
                  `${window.location.origin}/auth`,
                ]
                  .filter(Boolean)
                  .join("\n");
                await navigator.clipboard.writeText(text);
                toast.success(t("crm.credentials.copied"));
              }}
            >
              {t("crm.credentials.copy")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteRow} onOpenChange={(open) => !open && setDeleteRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("crm.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("crm.deleteConfirm", { no: deleteRow?.application_no ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                remove.mutate();
              }}
            >
              {t("crm.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
