/**
 * Read-only review of one submitted application: every captured field plus the
 * uploaded documents. Documents live in the private `applicant-docs` bucket and
 * are opened through short-lived signed URLs; the storage policy only lets
 * intake reviewers read them.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Download, Eye, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { APPLICANT_DOC_BUCKET } from "@/components/admissions/ApplicantDocumentUploads";
import { priorCertificateNeedsCollege } from "@/components/admissions/ApplicationFields";

export type ReviewRow = Record<string, unknown> & {
  id: string;
  application_no: number;
  status: string;
};

export function whatsappUrl(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

/** Admissions-cycle code from a term start date: F = fall, S = spring, U = summer. */
export function cycleCode(startDate: string | null | undefined): string | null {
  if (!startDate) return null;
  const d = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const m = d.getUTCMonth() + 1;
  const letter = m >= 8 ? "F" : m <= 5 ? "S" : "U";
  return `${letter}${String(d.getUTCFullYear()).slice(-2)}`;
}

const DOCS = [
  { key: "doc_identity_path", label: "crm.review.docIdentity" },
  { key: "doc_certificate_path", label: "crm.review.docCertificate" },
  { key: "doc_photo_path", label: "crm.review.docPhoto" },
  { key: "doc_portfolio_path", label: "crm.review.docPortfolio" },
] as const;

export function ApplicationReviewDialog({
  row,
  onClose,
  termLabel,
  facultyLabel,
  programLabel,
}: {
  row: ReviewRow | null;
  onClose: () => void;
  termLabel: string | null;
  facultyLabel: string | null;
  programLabel: string | null;
}) {
  const { t } = useTranslation();
  const s = (k: string) => {
    const v = row?.[k];
    return v == null || v === "" ? null : String(v);
  };

  const paths = DOCS.map((d) => ({ ...d, path: s(d.key) })).filter((d) => d.path);
  const { data: signed = {}, isLoading } = useQuery({
    enabled: !!row && paths.length > 0,
    queryKey: ["applicant-docs-signed", row?.id, paths.map((p) => p.path).join("|")],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const out: Record<string, { view?: string; download?: string; error?: boolean }> = {};
      for (const p of paths) {
        const bucket = supabase.storage.from(APPLICANT_DOC_BUCKET);
        const [view, dl] = await Promise.all([
          bucket.createSignedUrl(p.path!, 600),
          bucket.createSignedUrl(p.path!, 600, { download: p.path!.split("/").pop() }),
        ]);
        out[p.key] =
          view.error || dl.error
            ? { error: true }
            : { view: view.data?.signedUrl, download: dl.data?.signedUrl };
      }
      return out;
    },
  });

  const level = s("prior_certificate_level");
  const wa = whatsappUrl(s("applicant_phone"));

  const Item = ({
    label,
    value,
    wide,
  }: {
    label: string;
    value: React.ReactNode;
    wide?: boolean;
  }) => (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-words">{value ?? "—"}</dd>
    </div>
  );
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="space-y-3">
      <h3 className="border-b border-border pb-1 text-sm font-bold">{title}</h3>
      <dl className="grid gap-3 sm:grid-cols-2">{children}</dl>
    </section>
  );

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {t("crm.review.title")} #{row?.application_no}
            {row ? <Badge variant="outline">{t(`admissionStatus.${row.status}`)}</Badge> : null}
          </DialogTitle>
          <DialogDescription>{s("applicant_full_name") ?? ""}</DialogDescription>
        </DialogHeader>
        {row ? (
          <div className="space-y-6">
            <Section title={t("crm.review.personal")}>
              <Item
                label={t("crm.review.nameAr")}
                value={
                  [s("first_name_ar"), s("father_name_ar"), s("last_name_ar")]
                    .filter(Boolean)
                    .join(" ") || null
                }
              />
              <Item
                label={t("crm.review.nameEn")}
                value={
                  [s("first_name_en"), s("father_name_en"), s("last_name_en")]
                    .filter(Boolean)
                    .join(" ") || null
                }
              />
              <Item
                label={t("crm.review.motherName")}
                value={
                  [s("mother_name_ar"), s("mother_name_en")].filter(Boolean).join(" / ") || null
                }
              />
              <Item
                label={t("crm.dateOfBirth", { defaultValue: "Date of birth" })}
                value={s("date_of_birth")}
              />
              <Item
                label={t("crm.gender")}
                value={
                  s("gender")
                    ? t(`crm.gender_${s("gender")}`, { defaultValue: s("gender")! })
                    : null
                }
              />
              <Item
                label={t("crm.nationality", { defaultValue: "Nationality" })}
                value={s("nationality")}
              />
              <Item
                label={t("crm.review.nationalId")}
                value={
                  s("applicant_national_id_last4")
                    ? `•••• ${s("applicant_national_id_last4")}`
                    : null
                }
              />
              <Item label={t("crm.review.passport")} value={s("passport_no")} />
              {s("guardian_full_name") ? (
                <Item
                  wide
                  label={t("crm.guardianName")}
                  value={`${s("guardian_full_name")} — ${s("guardian_relation") ?? ""} — ${s("guardian_phone") ?? ""}`}
                />
              ) : null}
            </Section>

            <Section title={t("crm.review.contact")}>
              <Item
                label={t("crm.review.phone")}
                value={
                  s("applicant_phone") ? (
                    <a className="underline" href={`tel:${s("applicant_phone")}`} dir="ltr">
                      {s("applicant_phone")}
                    </a>
                  ) : null
                }
              />
              <Item
                label="WhatsApp"
                value={
                  wa ? (
                    <a className="underline" href={wa} target="_blank" rel="noopener noreferrer">
                      {t("crm.review.openWhatsapp")}
                    </a>
                  ) : null
                }
              />
              <Item
                label={t("crm.review.email")}
                value={
                  s("applicant_email") ? (
                    <a className="underline" href={`mailto:${s("applicant_email")}`}>
                      {s("applicant_email")}
                    </a>
                  ) : null
                }
              />
              <Item wide label={t("crm.address")} value={s("physical_address")} />
            </Section>

            <Section title={t("crm.review.academic")}>
              <Item
                label={t("crm.priorCertificate")}
                value={level ? t(`crm.priorCertificate_${level}`, { defaultValue: level }) : null}
              />
              <Item label={t("crm.certificateIssuer")} value={s("prior_certificate_issuer")} />
              {level && priorCertificateNeedsCollege(level) ? (
                <>
                  <Item
                    label={t("crm.certificateCollege")}
                    value={s("prior_certificate_college")}
                  />
                  <Item
                    label={t("crm.certificateSpecialization")}
                    value={s("prior_certificate_specialization")}
                  />
                </>
              ) : null}
              <Item label={t("crm.certificateDate")} value={s("prior_certificate_date")} />
              <Item label={t("crm.certificateAverage")} value={s("prior_certificate_average")} />
              <Item wide label={t("crm.notes")} value={s("notes")} />
            </Section>

            <Section title={t("crm.review.target")}>
              <Item label={t("crm.term")} value={termLabel} />
              <Item
                label={t("crm.review.degree")}
                value={
                  s("target_degree_level")
                    ? t(`crm.targetDegree_${s("target_degree_level")}`, {
                        defaultValue: s("target_degree_level")!,
                      })
                    : null
                }
              />
              <Item label={t("crm.review.college")} value={facultyLabel} />
              <Item
                label={t("crm.program")}
                value={programLabel ?? s("target_specialization_other")}
              />
            </Section>

            <section className="space-y-3">
              <h3 className="border-b border-border pb-1 text-sm font-bold">
                {t("crm.review.documents")}
              </h3>
              {paths.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("crm.review.noDocuments")}</p>
              ) : (
                <ul className="space-y-2">
                  {paths.map((d) => {
                    const link = signed[d.key];
                    return (
                      <li
                        key={d.key}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                      >
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <FileText className="h-4 w-4" aria-hidden />
                          {t(d.label)}
                        </span>
                        {link?.error ? (
                          <span className="text-xs text-destructive">
                            {t("crm.review.docError")}
                          </span>
                        ) : (
                          <span className="flex gap-2">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              disabled={isLoading || !link?.view}
                            >
                              <a href={link?.view ?? "#"} target="_blank" rel="noopener noreferrer">
                                <Eye className="h-4 w-4" aria-hidden />
                                {t("crm.review.view")}
                              </a>
                            </Button>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              disabled={isLoading || !link?.download}
                            >
                              <a href={link?.download ?? "#"}>
                                <Download className="h-4 w-4" aria-hidden />
                                {t("crm.review.download")}
                              </a>
                            </Button>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
