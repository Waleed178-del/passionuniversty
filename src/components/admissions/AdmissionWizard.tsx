import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useLocaleName } from "@/lib/sis";
import { DOCS_BUCKET, deleteStoredFile } from "@/lib/storage";
import { FileUpload } from "@/components/common/FileUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ADMISSION_WIZARD_STEPS,
  AdmissionApplicationSchema,
  type AdmissionApplicationValue,
} from "@/lib/admissions.schemas";

type Named = { id: string; name_ar: string; name_en: string };

const GENDERS = ["male", "female", "other", "undisclosed"] as const;

export function AdmissionWizard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [step, setStep] = useState(0);

  const { data: programs = [] } = useQuery({
    queryKey: ["programs-lite"],
    queryFn: async () =>
      (await supabase.from("programs").select("id,name_ar,name_en").order("name_en"))
        .data as Named[],
  });

  // Identity comes from the account created at sign-up: the applicant never
  // retypes it here, and it stays read-only (profile edits go through the
  // data-change-request flow).
  const { data: profile } = useQuery({
    queryKey: ["my-profile-identity", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name_en,full_name_ar,email")
        .eq("id", userId)
        .maybeSingle();
      return data as { full_name_en: string | null; full_name_ar: string | null; email: string | null } | null;
    },
  });

  const { data: terms = [] } = useQuery({
    queryKey: ["terms-lite"],
    queryFn: async () =>
      (
        await supabase
          .from("academic_terms")
          .select("id,name_ar,name_en")
          .order("start_date", { ascending: false })
      ).data as Named[],
  });

  const form = useForm<AdmissionApplicationValue>({
    resolver: zodResolver(AdmissionApplicationSchema),
    mode: "onTouched",
    defaultValues: {
      programId: "",
      termId: "",
      gender: "undisclosed",
      nationality: "",
      physicalAddress: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      previousInstitution: "",
      highSchoolGpa: 0,
      notes: "",
      idDocument: "",
      lastCertification: "",
    },
  });

  const { register, setValue, watch, formState, trigger, handleSubmit } = form;
  const values = watch();

  const submit = useMutation({
    mutationFn: async (v: AdmissionApplicationValue) => {
      const studentNumber = `APP-${Date.now().toString().slice(-8)}`;
      const { data: sRow, error: sErr } = await db("students")
        .insert({
          user_id: userId,
          student_number: studentNumber,
          program_id: v.programId,
          admission_status: "submitted" as const,
          nationality: v.nationality,
        })
        .select("id")
        .single();
      if (sErr) throw sErr;
      const studentId = (sRow as { id: string }).id;

      const intake = terms.find((x) => x.id === v.termId);
      const notes = [v.notes?.trim(), intake ? `Intake term: ${intake.name_en}` : null]
        .filter(Boolean)
        .join("\n");

      const { error: aErr } = await db("admissions").insert({
        student_id: studentId,
        status: "submitted" as const,
        notes: notes || null,
        gender: v.gender,
        nationality: v.nationality,
        physical_address: v.physicalAddress,
        emergency_contact_name: v.emergencyContactName,
        emergency_contact_phone: v.emergencyContactPhone,
        emergency_contact_relation: v.emergencyContactRelation,
        previous_institution: v.previousInstitution,
        high_school_gpa: v.highSchoolGpa,
      });
      if (aErr) throw aErr;

      const { error: dErr } = await db("student_documents").insert([
        {
          student_id: studentId,
          uploaded_by: userId,
          title: t("admissionsWizard.docId"),
          kind: "id",
          file_path: v.idDocument,
          status: "pending_verification",
        },
        {
          student_id: studentId,
          uploaded_by: userId,
          title: t("admissionsWizard.docCertificate"),
          kind: "certificate",
          file_path: v.lastCertification,
          status: "pending_verification",
        },
      ]);
      // Compensating delete: never leave uploaded objects without tracking rows.
      if (dErr) {
        await Promise.all(
          [v.idDocument, v.lastCertification].map((p) =>
            deleteStoredFile(p).catch(() => undefined),
          ),
        );
        throw dErr;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-student"] });
      toast.success(t("sis.applicationSubmitted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const total = ADMISSION_WIZARD_STEPS.length;
  const current = ADMISSION_WIZARD_STEPS[step]!;

  async function next() {
    const ok = await trigger([...current.fields]);
    if (!ok) return;
    setStep((s) => Math.min(s + 1, total - 1));
  }

  const err = (k: keyof AdmissionApplicationValue) =>
    formState.errors[k] ? (
      <p className="mt-1 text-xs text-destructive">{t("admissionsWizard.invalidField")}</p>
    ) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <span>{t(`admissionsWizard.step.${current.id}`)}</span>
          <span className="text-sm font-normal text-muted-foreground">
            {t("admissionsWizard.progress", { current: step + 1, total })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4 rounded-md border border-border bg-muted/40 p-3 text-sm">
          <div className="text-xs text-muted-foreground">
            {t("admissionsWizard.applicantIdentity")}
          </div>
          <div className="font-medium">
            {pick({
              name_en: profile?.full_name_en ?? "",
              name_ar: profile?.full_name_ar ?? profile?.full_name_en ?? "",
            } as Named) || "—"}
          </div>
          {profile?.email ? (
            <div className="text-xs text-muted-foreground">{profile.email}</div>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground">
            {t("admissionsWizard.identityFromAccount")}
          </p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit((v) => submit.mutate(v))} noValidate>
          {current.id === "program" && (
            <>
              <div>
                <Label>{t("sis.program")}</Label>
                <Select
                  value={values.programId}
                  onValueChange={(v) => setValue("programId", v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {programs.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {pick(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {err("programId")}
              </div>
              <div>
                <Label>{t("admissionsWizard.term")}</Label>
                <Select
                  value={values.termId}
                  onValueChange={(v) => setValue("termId", v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {terms.map((x) => (
                      <SelectItem key={x.id} value={x.id}>
                        {pick(x)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {err("termId")}
              </div>
            </>
          )}

          {current.id === "biographic" && (
            <>
              <div>
                <Label>{t("admissionsWizard.gender")}</Label>
                <Select
                  value={values.gender}
                  onValueChange={(v) =>
                    setValue("gender", v as AdmissionApplicationValue["gender"], {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g} value={g}>
                        {t(`admissionsWizard.genders.${g}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {err("gender")}
              </div>
              <div>
                <Label>{t("sis.nationality")}</Label>
                <Input {...register("nationality")} />
                {err("nationality")}
              </div>
              <div>
                <Label>{t("admissionsWizard.address")}</Label>
                <Textarea rows={3} {...register("physicalAddress")} />
                {err("physicalAddress")}
              </div>
            </>
          )}

          {current.id === "emergency" && (
            <>
              <div>
                <Label>{t("admissionsWizard.contactName")}</Label>
                <Input {...register("emergencyContactName")} />
                {err("emergencyContactName")}
              </div>
              <div>
                <Label>{t("admissionsWizard.contactPhone")}</Label>
                <Input inputMode="tel" {...register("emergencyContactPhone")} />
                {err("emergencyContactPhone")}
              </div>
              <div>
                <Label>{t("admissionsWizard.contactRelation")}</Label>
                <Input {...register("emergencyContactRelation")} />
                {err("emergencyContactRelation")}
              </div>
            </>
          )}

          {current.id === "academic" && (
            <>
              <div>
                <Label>{t("admissionsWizard.previousInstitution")}</Label>
                <Input {...register("previousInstitution")} />
                {err("previousInstitution")}
              </div>
              <div>
                <Label>{t("admissionsWizard.gpa")}</Label>
                <Input type="number" step="0.01" min={0} max={100} {...register("highSchoolGpa")} />
                {err("highSchoolGpa")}
              </div>
              <div>
                <Label>{t("sis.notes")}</Label>
                <Textarea rows={3} {...register("notes")} />
                {err("notes")}
              </div>
            </>
          )}

          {current.id === "documents" && (
            <>
              <p className="text-sm text-muted-foreground">
                {t("admissionsWizard.documentsIntro")}
              </p>
              <div>
                <Label>{t("admissionsWizard.docId")}</Label>
                <FileUpload
                  bucket={DOCS_BUCKET}
                  folder={`admissions/${userId}`}
                  value={values.idDocument}
                  onChange={(v) => setValue("idDocument", v, { shouldValidate: true })}
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  allowUrl={false}
                />
                {err("idDocument")}
              </div>
              <div>
                <Label>{t("admissionsWizard.docCertificate")}</Label>
                <FileUpload
                  bucket={DOCS_BUCKET}
                  folder={`admissions/${userId}`}
                  value={values.lastCertification}
                  onChange={(v) => setValue("lastCertification", v, { shouldValidate: true })}
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  allowUrl={false}
                />
                {err("lastCertification")}
              </div>
            </>
          )}

          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(s - 1, 0))}
            >
              {t("admissionsWizard.back")}
            </Button>
            {step < total - 1 ? (
              <Button type="button" onClick={next}>
                {t("admissionsWizard.next")}
              </Button>
            ) : (
              <Button type="submit" disabled={submit.isPending}>
                {t("sis.apply")}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
