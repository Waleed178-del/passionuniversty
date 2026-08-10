/**
 * Instructor / trainer intake form.
 *
 * Five steps: identity, required documents, optional documents, competencies,
 * review. Nothing is submitted until every rule in `intake-files.ts` and
 * `intake.schemas.ts` is satisfied; the same schema runs again on the server.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { IntakeFileField } from "@/components/intake/IntakeFileField";
import { INTAKE_FILE_CATEGORIES, checkIntakeManifest, ruleFor } from "@/lib/intake-files";
import type { IntakeFileCategory } from "@/lib/intake-files";
import {
  COMPETENCY_CODES,
  InstructorApplicationSchema,
  type CompetencyCode,
  type IntakeFileDescriptorValue,
  type InstructorApplicationValue,
} from "@/lib/intake.schemas";
import {
  getMyInstructorApplication,
  submitInstructorApplication,
} from "@/lib/intake.functions";

type FilesState = Record<IntakeFileCategory, IntakeFileDescriptorValue[]>;

const EMPTY_FILES = Object.fromEntries(
  INTAKE_FILE_CATEGORIES.map((c) => [c, [] as IntakeFileDescriptorValue[]]),
) as FilesState;

const REQUIRED_CATEGORIES = INTAKE_FILE_CATEGORIES.filter((c) => ruleFor(c).required);
const OPTIONAL_CATEGORIES = INTAKE_FILE_CATEGORIES.filter((c) => !ruleFor(c).required);

type Identity = Pick<InstructorApplicationValue, "fullName" | "phone" | "email" | "nationalId">;

const IdentitySchema = InstructorApplicationSchema.pick({
  fullName: true,
  phone: true,
  email: true,
  nationalId: true,
});

export function InstructorIntakeForm({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<FilesState>(EMPTY_FILES);
  const [competencies, setCompetencies] = useState<CompetencyCode[]>([]);
  const [reference, setReference] = useState<string | null>(null);

  const fetchMine = useServerFn(getMyInstructorApplication);
  const { data: existing, isLoading } = useQuery({
    queryKey: ["instructor-application", userId],
    queryFn: () => fetchMine(),
  });

  const form = useForm<Identity>({
    resolver: zodResolver(IdentitySchema),
    defaultValues: { fullName: "", phone: "", email: "", nationalId: "" },
  });
  const {
    register,
    trigger,
    getValues,
    formState: { errors },
  } = form;
  const msg = (key?: string) => (key ? t(key, { defaultValue: key }) : null);

  const submitFn = useServerFn(submitInstructorApplication);
  const submit = useMutation({
    mutationFn: async () => {
      const payload: InstructorApplicationValue = {
        ...getValues(),
        competencies,
        files,
      };
      const parsed = InstructorApplicationSchema.safeParse(payload);
      if (!parsed.success) throw new Error("invalid_input");
      return submitFn({ data: parsed.data });
    },
    onSuccess: (result) => {
      setReference(result.referenceCode);
      toast.success(t("intake.submitted"));
    },
    onError: (error) => {
      const code = error instanceof Error ? error.message : "";
      if (code.includes("duplicate_national_id")) toast.error(t("intake.errors.duplicateId"));
      else if (code.includes("already_submitted")) toast.error(t("intake.errors.alreadySubmitted"));
      else if (code.startsWith("file_")) toast.error(t("intake.errors.files"));
      else toast.error(t("common.error"));
    },
  });

  const requiredComplete = useMemo(
    () => REQUIRED_CATEGORIES.every((c) => !checkIntakeManifest(c, files[c])),
    [files],
  );
  const optionalValid = useMemo(
    () => OPTIONAL_CATEGORIES.every((c) => !checkIntakeManifest(c, files[c])),
    [files],
  );

  const doneCode = reference ?? (existing?.status ? existing.reference_code : null);

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  }

  if (doneCode) {
    const status = reference ? "pending" : (existing?.status ?? "pending");
    return (
      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{t(`intake.status.${status}Title`)}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">{t(`intake.status.${status}Body`)}</p>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">{t("intake.reference")}</span>
            <code className="rounded bg-muted px-2 py-1 font-mono text-sm">{doneCode}</code>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label={t("common.copy", { defaultValue: "Copy" })}
              onClick={() => {
                void navigator.clipboard.writeText(doneCode);
                toast.success(t("common.copied", { defaultValue: "Copied" }));
              }}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const stepIds = ["personal", "required", "optional", "competencies", "review"] as const;

  async function next() {
    if (step === 0) {
      const ok = await trigger();
      if (!ok) return;
    }
    if (step === 1 && !requiredComplete) {
      toast.error(t("intake.errors.requiredDocs"));
      return;
    }
    if (step === 2 && !optionalValid) {
      toast.error(t("intake.errors.files"));
      return;
    }
    if (step === 3 && competencies.length === 0) {
      toast.error(t("intake.errors.competency"));
      return;
    }
    setStep((s) => Math.min(s + 1, stepIds.length - 1));
  }

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-2 text-xs">
        {stepIds.map((id, i) => (
          <li
            key={id}
            className={`rounded-full border px-3 py-1 ${
              i === step ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
            }`}
          >
            {i + 1}. {t(`intake.steps.${id}`)}
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(`intake.steps.${stepIds[step]}`)}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 0 && (
            <form className="space-y-3" noValidate onSubmit={(e) => e.preventDefault()}>
              <div className="space-y-1">
                <Label htmlFor="i-fullName">{t("common.fullName")}</Label>
                <Input id="i-fullName" aria-invalid={!!errors.fullName} {...register("fullName")} />
                {errors.fullName ? (
                  <p className="text-xs text-destructive">{msg(errors.fullName.message)}</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="i-phone">{t("intake.fields.phone")}</Label>
                <Input
                  id="i-phone"
                  inputMode="tel"
                  autoComplete="tel"
                  aria-invalid={!!errors.phone}
                  {...register("phone")}
                />
                {errors.phone ? (
                  <p className="text-xs text-destructive">{msg(errors.phone.message)}</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="i-email">{t("common.email")}</Label>
                <Input
                  id="i-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-destructive">{msg(errors.email.message)}</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="i-nationalId">{t("intake.fields.nationalId")}</Label>
                <Input
                  id="i-nationalId"
                  aria-invalid={!!errors.nationalId}
                  {...register("nationalId")}
                />
                <p className="text-xs text-muted-foreground">{t("intake.fields.nationalIdHint")}</p>
                {errors.nationalId ? (
                  <p className="text-xs text-destructive">{msg(errors.nationalId.message)}</p>
                ) : null}
              </div>
            </form>
          )}

          {(step === 1 || step === 2) &&
            (step === 1 ? REQUIRED_CATEGORIES : OPTIONAL_CATEGORIES).map((category) => (
              <div key={category} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Label>{t(`intake.files.labels.${category}`)}</Label>
                  {ruleFor(category).required ? (
                    <Badge variant="secondary">{t("intake.files.requiredBadge")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("intake.files.optional")}</Badge>
                  )}
                </div>
                <IntakeFileField
                  category={category}
                  value={files[category]}
                  folder={`intake/${userId}/${category}`}
                  onChange={(next) => setFiles((prev) => ({ ...prev, [category]: next }))}
                />
              </div>
            ))}

          {step === 3 && (
            <fieldset className="space-y-3">
              <legend className="text-sm text-muted-foreground">
                {t("intake.competencies.hint")}
              </legend>
              {COMPETENCY_CODES.map((code) => (
                <label key={code} className="flex items-center gap-3 text-sm">
                  <Checkbox
                    checked={competencies.includes(code)}
                    onCheckedChange={(checked) =>
                      setCompetencies((prev) =>
                        checked ? [...prev, code] : prev.filter((c) => c !== code),
                      )
                    }
                  />
                  {t(`intake.competencies.${code}`)}
                </label>
              ))}
            </fieldset>
          )}

          {step === 4 && (
            <div className="space-y-3 text-sm">
              <dl className="grid gap-2 sm:grid-cols-2">
                <Row label={t("common.fullName")} value={getValues("fullName")} />
                <Row label={t("intake.fields.phone")} value={getValues("phone")} />
                <Row label={t("common.email")} value={getValues("email")} />
                <Row label={t("intake.fields.nationalId")} value={getValues("nationalId")} />
              </dl>
              <Separator />
              <ul className="space-y-1">
                {INTAKE_FILE_CATEGORIES.map((c) => (
                  <li key={c} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(`intake.files.labels.${c}`)}
                    </span>
                    <span>{files[c].length}</span>
                  </li>
                ))}
              </ul>
              <Separator />
              <div className="flex flex-wrap gap-2">
                {competencies.map((c) => (
                  <Badge key={c} variant="secondary">
                    {t(`intake.competencies.${c}`)}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={step === 0 || submit.isPending}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              {t("common.back", { defaultValue: "Back" })}
            </Button>
            {step < stepIds.length - 1 ? (
              <Button type="button" onClick={() => void next()}>
                {t("common.next", { defaultValue: "Next" })}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submit.isPending || !requiredComplete || competencies.length === 0}
                onClick={() => submit.mutate()}
              >
                {submit.isPending ? t("common.loading") : t("intake.submit")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate">{value}</dd>
    </div>
  );
}
