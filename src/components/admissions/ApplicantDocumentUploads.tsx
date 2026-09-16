/**
 * Mandatory document uploads for the account-free application.
 *
 * Files go straight into the private `applicant-docs` bucket: anonymous
 * visitors may add objects, and only admissions reviewers can read them back.
 * Nothing is resized or re-encoded, so scans keep their original resolution.
 * The form only keeps the resulting object path.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import type { ApplicationDraft } from "@/components/admissions/ApplicationFields";

export const APPLICANT_DOC_BUCKET = "applicant-docs";
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ["application/pdf", "image/png", "image/jpeg"];

export const APPLICANT_DOC_SLOTS = [
  { field: "docIdentityPath", labelKey: "apply.wizard.uploads.identity" },
  { field: "docCertificatePath", labelKey: "apply.wizard.uploads.certificate" },
  { field: "docPhotoPath", labelKey: "apply.wizard.uploads.photo" },
] as const satisfies ReadonlyArray<{ field: keyof ApplicationDraft; labelKey: string }>;

export function applicantDocsComplete(draft: ApplicationDraft): boolean {
  return APPLICANT_DOC_SLOTS.every((slot) => draft[slot.field].trim().length > 0);
}

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "bin";
}

export function ApplicantDocumentUploads({
  value,
  onChange,
}: {
  value: ApplicationDraft;
  onChange: (next: ApplicationDraft) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);

  async function upload(field: keyof ApplicationDraft, file: File) {
    if (!ACCEPTED.includes(file.type)) {
      toast.error(t("apply.wizard.uploads.badType"));
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(t("apply.wizard.uploads.tooLarge"));
      return;
    }
    setBusy(field);
    const path = `intake/${crypto.randomUUID()}/${field}.${extensionOf(file.name)}`;
    const { error } = await supabase.storage
      .from(APPLICANT_DOC_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    setBusy(null);
    if (error) {
      toast.error(t("apply.wizard.uploads.failed"));
      return;
    }
    onChange({ ...value, [field]: path });
    toast.success(t("apply.wizard.uploads.done"));
  }

  return (
    <div className="space-y-4">
      <p className="site-body text-ink/80">{t("apply.wizard.uploads.intro")}</p>
      {APPLICANT_DOC_SLOTS.map((slot) => {
        const done = value[slot.field].trim().length > 0;
        const inputId = `upload-${slot.field}`;
        return (
          <div key={slot.field} className="rounded-lg border border-line p-4">
            <Label htmlFor={inputId} className="flex items-center gap-2 font-semibold text-ink">
              {done ? (
                <Check className="h-4 w-4 text-brand" aria-hidden />
              ) : (
                <Upload className="h-4 w-4 text-brand-ink" aria-hidden />
              )}
              {t(slot.labelKey)}
            </Label>
            <input
              id={inputId}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              className="mt-2 block w-full text-sm"
              disabled={busy === slot.field}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(slot.field, file);
              }}
            />
            <p className="mt-2 flex items-center gap-2 text-xs text-ink/70">
              {busy === slot.field ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : null}
              {done ? t("apply.wizard.uploads.attached") : t("apply.wizard.uploads.rules")}
            </p>
          </div>
        );
      })}
    </div>
  );
}
