import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { guardAuthAction } from "@/lib/rate-limit.functions";
import { AdmissionWizard } from "@/components/admissions/AdmissionWizard";
import { ApplicationConfirmation } from "@/components/admissions/ApplicationConfirmation";
import { InstructorIntakeForm } from "@/components/intake/InstructorIntakeForm";
import { PublicApplicationForm } from "@/components/admissions/PublicApplicationForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import piusadLogo from "@/assets/piusad-logo.png?format=webp&w=128&quality=85&as=url";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { signUpWithRoleSchema, type SignUpWithRoleValues } from "@/schemas/auth";
import { STAFF_DEPARTMENTS } from "@/lib/roles";
import { parseCollegeSlug, parseProgramLevel } from "@/lib/program-filters";

export const Route = createFileRoute("/apply")({
  /**
   * Public-site prefill contract: the homepage pathway navigator/wizard and
   * faculty drawer link here with `?level=` / `?college=`. Values are
   * validated against the canonical slugs and silently dropped otherwise, so
   * the form can read `Route.useSearch()` without re-validating.
   */
  validateSearch: (search: Record<string, unknown>) => {
    const level = parseProgramLevel(search.level);
    const college = parseCollegeSlug(search.college);
    return {
      ...(level ? { level } : {}),
      ...(college ? { college } : {}),
    } as { level?: ReturnType<typeof parseProgramLevel>; college?: ReturnType<typeof parseCollegeSlug> };
  },
  head: () => ({
    meta: [
      { title: "Apply — Passion International University" },
      {
        name: "description",
        content:
          "Create your applicant account and complete the full Passion International University admissions application in one guided flow.",
      },
      { property: "og:title", content: "Apply — Passion International University" },
      {
        property: "og:description",
        content: "Create an account and submit your complete admissions application.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ApplyPage,
});

function ApplyPage() {
  const { t } = useTranslation();
  const { user, mfaChallengeRequired } = useAuth();
  const navigate = useNavigate();
  const [awaitingEmail, setAwaitingEmail] = useState(false);
  const [role, setRole] = useState<"student" | "instructor" | "staff">("student");
  // Prospective students may apply with no account at all: the submission lands
  // in the admissions CRM as a lead and only becomes a student account if the
  // admissions desk provisions it.
  const [quickApply, setQuickApply] = useState(true);

  // QA v1.2 item 1: if the signed-in user already has an active (non-rejected,
  // not yet enrolled) application, show the confirmation/status view instead of
  // the form — survives refresh and prevents double submission.
  const { data: hasActiveApplication = false } = useQuery({
    queryKey: ["my-application-active", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id")
        .eq("user_id", user!.id)
        .in("admission_status", ["draft", "submitted", "under_review", "conditional_accept"])
        .limit(1);
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
  });

  const form = useForm<SignUpWithRoleValues>({
    resolver: zodResolver(signUpWithRoleSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      requestedRole: "student",
      department: "general",
      employeeId: "",
      jobTitle: "",
    },
  });
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = form;

  const msg = (key?: string) => (key ? t(key, { defaultValue: key }) : null);

  const submit = handleSubmit(async (values) => {
    try {
      if (role === "staff" && !values.department) {
        toast.error(t("apply.departmentRequired", { defaultValue: "Choose a department." }));
        return;
      }
      await guardAuthAction({ data: { action: "sign_up", email: values.email.trim() } });
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: `${window.location.origin}/apply`,
          // The database trigger stores this as the *requested* role: the
          // account stays a guest until an admin approves it.
          data: {
            full_name: values.fullName,
            requested_role: role,
            department: role === "staff" ? values.department : null,
            employee_id: role === "staff" ? values.employeeId || null : null,
            job_title: role === "staff" ? values.jobTitle || null : null,
          },
        },
      });
      if (error) throw error;
      if (!data.session) {
        setAwaitingEmail(true);
        toast.success(t("auth.checkEmail"));
      }
    } catch (err) {
      toast.error((err as Error).message || t("auth.error"));
    }
  });

  const steps =
    role === "staff"
      ? [
          t("apply.stepAccount", { defaultValue: "Account" }),
          t("apply.stepReview", { defaultValue: "Admin review" }),
        ]
      : role === "instructor"
      ? [
          t("apply.stepAccount", { defaultValue: "Account" }),
          t("intake.steps.personal"),
          t("intake.steps.required"),
          t("intake.steps.optional"),
          t("intake.steps.competencies"),
          t("intake.steps.review"),
        ]
      : [
          t("apply.stepAccount", { defaultValue: "Account" }),
          t("admissionsWizard.step.program", { defaultValue: "Program & term" }),
          t("admissionsWizard.step.biographic", { defaultValue: "Legal & biographic" }),
          t("admissionsWizard.step.emergency", { defaultValue: "Emergency contact" }),
          t("admissionsWizard.step.academic", { defaultValue: "Academic history" }),
          t("admissionsWizard.step.documents", { defaultValue: "Documents" }),
        ];

  const signedIn = !!user && !mfaChallengeRequired;

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <Link to="/" className="flex items-center gap-2">
          <img
            src={piusadLogo}
            alt="PIUSAD"
            className="h-9 w-9 rounded-md bg-white object-contain"
          />
          <span className="text-sm font-semibold">{t("app.shortName")}</span>
        </Link>
        <div className="flex gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-semibold">
          {t("apply.title", { defaultValue: "Admissions application" })}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("apply.subtitle", {
            defaultValue:
              "Create your applicant account, then complete every section of the application.",
          })}
        </p>

        <div className="mt-6 inline-flex rounded-lg border border-border p-1" role="tablist">
          {(["student", "instructor", "staff"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={role === r}
              onClick={() => setRole(r)}
              className={`min-h-[44px] rounded-md px-4 text-sm font-medium transition-colors ${
                role === r
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t(`intake.role.${r}`)}
            </button>
          ))}
        </div>

        <ol className="mt-6 flex flex-wrap gap-2 text-xs">
          {steps.map((label, i) => (
            <li
              key={label}
              className={`rounded-full border px-3 py-1 ${
                (signedIn ? i > 0 : i === 0)
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground"
              }`}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <div className="mt-6">
          {signedIn ? (
            role === "staff" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t("account.pendingTitle", { defaultValue: "Application under review" })}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    {t("account.pendingBody", {
                      defaultValue:
                        "Your account has been created and is waiting for an administrator to approve it. You will get access as soon as it is reviewed.",
                    })}
                  </p>
                  <Button variant="outline" onClick={() => navigate({ to: "/pending" })}>
                    {t("account.viewStatus", { defaultValue: "View status" })}
                  </Button>
                </CardContent>
              </Card>
            ) : role === "instructor" ? (
              <InstructorIntakeForm userId={user.id} />
            ) : hasActiveApplication ? (
              <ApplicationConfirmation userId={user.id} />
            ) : (
              <AdmissionWizard userId={user.id} />
            )
          ) : awaitingEmail ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("auth.checkEmail")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>{getValues("email")}</p>
                <p>
                  {t("apply.afterConfirm", {
                    defaultValue: "Confirm your email, then return here to finish the application.",
                  })}
                </p>
              </CardContent>
            </Card>
          ) : role === "student" && quickApply ? (
            <div className="space-y-4">
              <PublicApplicationForm />
              <button
                type="button"
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setQuickApply(false)}
              >
                {t("crm.preferAccount")}
              </button>
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("apply.stepAccount", { defaultValue: "Account" })}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submit} className="space-y-3" noValidate>
                  <div className="space-y-1">
                    <Label htmlFor="fullName">{t("common.fullName")}</Label>
                    <Input
                      id="fullName"
                      aria-invalid={!!errors.fullName}
                      {...register("fullName")}
                    />
                    {errors.fullName ? (
                      <p className="text-xs text-destructive">{msg(errors.fullName.message)}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="email">{t("common.email")}</Label>
                    <Input
                      id="email"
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
                    <Label htmlFor="password">{t("common.password")}</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={!!errors.password}
                      {...register("password")}
                    />
                    {errors.password ? (
                      <p className="text-xs text-destructive">{msg(errors.password.message)}</p>
                    ) : null}
                  </div>
                  {role === "staff" ? (
                    <>
                      <div className="space-y-1">
                        <Label htmlFor="department">
                          {t("account.department", { defaultValue: "Department" })}
                        </Label>
                        <select
                          id="department"
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          {...register("department")}
                        >
                          {STAFF_DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {t(`account.departments.${d}`, { defaultValue: d })}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="employeeId">
                          {t("account.employeeId", { defaultValue: "Employee ID" })}
                        </Label>
                        <Input id="employeeId" {...register("employeeId")} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="jobTitle">
                          {t("account.jobTitle", { defaultValue: "Job title" })}
                        </Label>
                        <Input id="jobTitle" {...register("jobTitle")} />
                      </div>
                    </>
                  ) : null}
                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting
                      ? t("common.loading")
                      : t("apply.createAndContinue", {
                          defaultValue: "Create account & continue",
                        })}
                  </Button>
                  <button
                    type="button"
                    className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => navigate({ to: "/auth" })}
                  >
                    {t("auth.toggleToSignIn")}
                  </button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
