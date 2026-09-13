/**
 * Account-free public application wizard.
 *
 * A prospect submits without signing up: the row lands in `admissions` as a
 * lead. No account, no student record — those only appear if the admissions
 * desk provisions the applicant later.
 *
 * Four steps: personal details, academic choice, contact & emergency, then a
 * read-only document checklist plus review. Step 4 collects nothing — no
 * uploads, no bucket, no storage policies.
 *
 * Draft persistence is deliberately partial: the draft is kept in
 * `localStorage` so a refresh does not lose the form, but the national ID is
 * NEVER written there. It stays in memory only and leaves the browser once, in
 * the submit call, where the server seals it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useDirection } from "@/hooks/useDirection";
import { submitPublicApplication } from "@/lib/admissions-crm.functions";
import { FACULTY_CODE_TO_SLUG } from "@/lib/program-filters";
import {
  ApplicationFields,
  draftIsComplete,
  draftPayload,
  emptyDraft,
  type ApplicationDraft,
} from "@/components/admissions/ApplicationFields";

type Named = { id: string; name_ar: string; name_en: string; faculty_id?: string | null };

const STEPS = ["personal", "record", "target", "contact", "documents"] as const;
type Step = (typeof STEPS)[number];

/** Fields rendered per step; the shared field set stays the single source. */
const STEP_FIELDS: Record<Exclude<Step, "documents">, Array<keyof ApplicationDraft>> = {
  personal: [
    "firstNameAr",
    "firstNameEn",
    "lastNameAr",
    "lastNameEn",
    "fatherNameAr",
    "fatherNameEn",
    "motherNameAr",
    "motherNameEn",
    "dateOfBirth",
    "gender",
    "nationality",
    "applicantNationalId",
    "passportNo",
  ],
  record: [
    "priorCertificateLevel",
    "priorCertificateIssuer",
    "priorCertificateCollege",
    "priorCertificateSpecialization",
    "priorCertificateDate",
    "priorCertificateAverage",
    "notes",
  ],
  target: ["termId", "targetDegreeLevel", "targetFacultyId", "programId", "targetSpecializationOther"],
  contact: ["applicantPhone", "applicantEmail", "physicalAddress"],
};

/** Read-only checklist of the documents the admissions desk will ask for. */
const DOCUMENTS = ["idCopy", "passport", "certificate", "photo"] as const;

const DRAFT_KEY = "piu.publicApplicationDraft.v1";

/** National ID is stripped before anything is written to localStorage. */
function storableDraft(draft: ApplicationDraft) {
  const { applicantNationalId: _omitted, ...rest } = draft;
  return rest;
}

export function PublicApplicationForm() {
  const { t } = useTranslation();
  const { rtl } = useDirection();
  const [draft, setDraft] = useState<ApplicationDraft>(emptyDraft);
  const [step, setStep] = useState<Step>("personal");
  const [reference, setReference] = useState<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const submitFn = useServerFn(submitPublicApplication);

  // Restore after hydration only — reading storage during render would
  // mismatch the server HTML.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) setDraft({ ...emptyDraft, ...(JSON.parse(raw) as Partial<ApplicationDraft>) });
    } catch {
      /* a corrupt draft is simply ignored */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(storableDraft(draft)));
    } catch {
      /* private-mode or quota — the form still works */
    }
  }, [draft]);

  // Move focus to the new step heading so keyboard and screen-reader users are
  // not left behind at the bottom of the previous step.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const { data: programs = [] } = useQuery({
    queryKey: ["public-programs-lite"],
    queryFn: async () =>
      ((
        await supabase.from("programs").select("id,name_ar,name_en,faculty_id").order("name_en")
      ).data ?? []) as Named[],
  });
  const { data: faculties = [] } = useQuery({
    queryKey: ["public-faculties-lite"],
    queryFn: async () =>
      ((await supabase.from("faculties").select("id,name_ar,name_en,code").order("name_en")).data ??
        []) as Array<Named & { code: string }>,
  });
  // Only the colleges the public site publishes; retired codes stay hidden.
  const publicFaculties = useMemo(
    () => faculties.filter((f) => FACULTY_CODE_TO_SLUG[f.code] !== undefined),
    [faculties],
  );
  const { data: terms = [] } = useQuery({
    queryKey: ["public-terms-lite"],
    queryFn: async () =>
      ((
        await supabase
          .from("academic_terms")
          .select("id,name_ar,name_en")
          .order("start_date", { ascending: false })
      ).data ?? []) as Named[],
  });

  const submit = useMutation({
    mutationFn: () => submitFn({ data: draftPayload(draft) }),
    onSuccess: (result: { applicationNo?: number }) => {
      setReference(result?.applicationNo ?? null);
      setDraft(emptyDraft);
      setStep("personal");
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      toast.success(t("crm.publicSubmitted"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const index = STEPS.indexOf(step);
  const Back = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  const canContinue = useMemo(() => {
    if (step === "contact") return draftIsComplete(draft);
    if (step === "personal")
      return draft.firstNameAr.trim().length > 0 && draft.lastNameAr.trim().length > 0;
    return true;
  }, [step, draft]);

  if (reference !== null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("crm.publicThanksTitle")}</CardTitle>
          <CardDescription>{t("crm.publicThanksBody", { no: reference })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => setReference(null)}>
            {t("crm.publicAnother")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-lg border-border shadow-none">
      <CardHeader className="border-b border-border p-5 sm:p-6">
        <CardTitle>{t("crm.publicTitle")}</CardTitle>
        <CardDescription>{t("crm.publicIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-7 p-5 sm:p-6">
        <div>
          <div className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold text-ink">
            <span>
              {t("apply.wizard.stepOf", { current: index + 1, total: STEPS.length })}
            </span>
            <span className="text-ink/70">
              {t(`apply.wizard.steps.${STEPS[Math.min(index + 1, STEPS.length - 1)]}`)}
            </span>
          </div>
          <Progress value={((index + 1) / STEPS.length) * 100} />
        </div>

        <div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            aria-live="polite"
            className="text-lg font-bold text-brand-ink outline-none"
          >
            {t(`apply.wizard.steps.${step}`)}
          </h2>
          <p className="site-body mt-1 text-ink/80">{t(`apply.wizard.hints.${step}`)}</p>
        </div>

        {step === "documents" ? (
          <div className="space-y-3">
            <ul className="space-y-2">
              {DOCUMENTS.map((doc) => (
                <li key={doc} className="flex items-start gap-2 rounded-lg border border-line p-3">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
                  <span className="site-body text-ink">{t(`apply.wizard.documents.${doc}`)}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-ink/70">{t("apply.wizard.documentsNote")}</p>
          </div>
        ) : (
          <ApplicationFields
            value={draft}
            onChange={setDraft}
            programs={programs}
            terms={terms}
            faculties={publicFaculties}
            only={STEP_FIELDS[step]}
          />
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            disabled={index === 0}
            onClick={() => setStep(STEPS[Math.max(index - 1, 0)])}
          >
            <Back className="h-4 w-4" aria-hidden />
            {t("apply.wizard.back")}
          </Button>
          {step === "documents" ? (
            <Button
              variant="brand"
              className="w-full sm:w-auto"
              disabled={submit.isPending || !draftIsComplete(draft)}
              onClick={() => submit.mutate()}
            >
              <Check className="h-4 w-4" aria-hidden />
              {t("crm.publicSubmit")}
            </Button>
          ) : (
            <Button
              variant="brand"
              className="w-full sm:w-auto"
              disabled={!canContinue}
              onClick={() => setStep(STEPS[index + 1])}
            >
              {t("apply.wizard.next")}
              <Next className="h-4 w-4" aria-hidden />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
