import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { guardAuthAction } from "@/lib/rate-limit.functions";
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import { AdmissionsPortalFrame } from "@/components/public/AdmissionsPortalFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { emailOnlySchema, signInSchema, signUpSchema } from "@/schemas/auth";
import { postAuthDestination, safeRedirectPath } from "@/lib/auth-redirect";

export const Route = createFileRoute("/auth")({
  // `?mode=signup` lets public "Apply now" CTAs open the create-account form
  // directly instead of the sign-in form. `?redirect=` carries the gated page
  // the visitor was heading for, so sign-in returns them there.
  validateSearch: (search: Record<string, unknown>): { mode?: "signup"; redirect?: string } => ({
    ...(search.mode === "signup" ? { mode: "signup" as const } : {}),
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Sign in — Passion International University" },
      {
        name: "description",
        content: "Secure access to the Passion International University digital portal.",
      },
      { property: "og:title", content: "PIU secure portal sign in" },
      {
        property: "og:description",
        content: "Sign in to the Passion International University digital portal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

/**
 * Marks the browser as "just created an account", so the first assured session
 * lands on the admissions wizard rather than the dashboard. Survives the email
 * confirmation round-trip because it lives in localStorage.
 */
const PENDING_ADMISSION_KEY = "piu.pendingAdmission";

function markPendingAdmission() {
  try {
    localStorage.setItem(PENDING_ADMISSION_KEY, "1");
  } catch {
    /* storage disabled — fall back to the dashboard */
  }
}

function takePendingAdmission() {
  try {
    const pending = localStorage.getItem(PENDING_ADMISSION_KEY) === "1";
    if (pending) localStorage.removeItem(PENDING_ADMISSION_KEY);
    return pending;
  } catch {
    return false;
  }
}

type Mode = "signin" | "signup" | "forgot" | "magic";

type FormValues = { fullName?: string; email: string; password?: string };

/** Maps a server rate-limit rejection onto a friendly message. */
function isRateLimited(error: unknown) {
  return error instanceof Error && /rate_limited|too many/i.test(error.message);
}

function schemaFor(mode: Mode) {
  if (mode === "signup") return signUpSchema;
  if (mode === "signin") return signInSchema;
  return emailOnlySchema;
}

function AuthPage() {
  const { t } = useTranslation();
  const { user, mfaChallengeRequired } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<Mode>(search.mode === "signup" ? "signup" : "signin");
  const [sent, setSent] = useState<null | "verify" | "reset" | "magic">(null);

  const form = useForm<FormValues>({
    // Resolver follows the mode, so the password rule only applies where a
    // password is actually collected.
    resolver: zodResolver(schemaFor(mode) as never),
    defaultValues: { fullName: "", email: "", password: "" },
    mode: "onSubmit",
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    getValues,
    clearErrors,
  } = form;

  /**
   * Where to land once authenticated: the page the visitor originally wanted
   * (when a gated page bounced them here), else the admissions wizard for
   * brand-new accounts, else the dashboard. Always a history replace so the
   * Back button never returns to the sign-in screen.
   */
  function goAfterAuth() {
    const destination = postAuthDestination(
      safeRedirectPath(search.redirect),
      takePendingAdmission(),
    );
    navigate({ to: destination as "/dashboard", replace: true });
  }

  // Only leave the auth page once the session is fully assured (AAL2 when the
  // account has a factor), otherwise the MFA step-up is skippable.
  useEffect(() => {
    if (user && !mfaChallengeRequired) {
      const destination = postAuthDestination(
        safeRedirectPath(search.redirect),
        takePendingAdmission(),
      );
      navigate({ to: destination as "/dashboard", replace: true });
    }
  }, [user, mfaChallengeRequired, navigate, search.redirect]);

  // Creating an account is a full admissions flow, not just an extra name box:
  // send the applicant to the dedicated /apply page.
  useEffect(() => {
    if (!user && search.mode === "signup") navigate({ to: "/apply", replace: true });
  }, [user, search.mode, navigate]);

  function switchMode(next: Mode) {
    if (next === "signup") {
      navigate({ to: "/apply" });
      return;
    }
    clearErrors();
    setMode(next);
  }

  /** Translates a schema message key; falls back to the raw text. */
  const msg = (key?: string) => (key ? t(key, { defaultValue: key }) : null);

  async function guard(action: "signIn" | "signUp" | "recovery" | "magicLink", email: string) {
    // The server contract uses snake_case action names.
    const serverAction = (
      {
        signIn: "sign_in",
        signUp: "sign_up",
        recovery: "recovery",
        magicLink: "magic_link",
      } as const
    )[action];
    await guardAuthAction({ data: { action: serverAction, email } });
  }

  const submit = handleSubmit(async (values) => {
    const email = values.email.trim();
    const password = values.password ?? "";
    try {
      if (mode === "signup") {
        await guard("signUp", email);
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { full_name: values.fullName },
          },
        });
        if (error) throw error;
        // The applicant still has to fill the full admissions form, so remember
        // this signup and route the first assured session to the wizard.
        markPendingAdmission();
        // With email confirmation on, signUp returns no session: the account is
        // not usable until the emailed link is clicked.
        if (data.session) {
          goAfterAuth();
        } else {
          setSent("verify");
          toast.success(t("auth.checkEmail"));
        }
      } else if (mode === "forgot") {
        await guard("recovery", email);
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("reset");
        toast.success(t("auth.resetSent"));
      } else if (mode === "magic") {
        await guard("magicLink", email);
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        setSent("magic");
        toast.success(t("auth.magicSent"));
      } else {
        await guard("signIn", email);
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (/email not confirmed/i.test(error.message)) {
            setSent("verify");
            toast.error(t("auth.notConfirmed"));
            return;
          }
          throw error;
        }
        toast.success(t("auth.signedIn"));
      }
    } catch (err) {
      const message = (err as Error).message ?? "";
      toast.error(
        isRateLimited(err)
          ? t("auth.rateLimited")
          : // Never surface raw auth-server strings to a localized UI.
            /invalid login credentials/i.test(message)
            ? t("auth.invalidCredentials")
            : message || t("auth.error"),
      );
    }
  });

  const [resending, setResending] = useState(false);

  async function resendVerification() {
    const email = getValues("email").trim();
    setResending(true);
    try {
      await guard("signUp", email);
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw error;
      toast.success(t("auth.verificationResent"));
    } catch (err) {
      toast.error(
        isRateLimited(err) ? t("auth.rateLimited") : (err as Error).message || t("auth.error"),
      );
    } finally {
      setResending(false);
    }
  }

  const title =
    mode === "signin"
      ? t("auth.title")
      : mode === "signup"
        ? t("auth.signUpTitle")
        : mode === "forgot"
          ? t("auth.forgotTitle")
          : t("auth.magicTitle");

  // Signed in but the session still needs the second factor.
  if (user && mfaChallengeRequired) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="absolute top-4 end-4 flex gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
        <MfaChallenge onVerified={goAfterAuth} />
      </div>
    );
  }

  return (
    <AdmissionsPortalFrame
      compact
      eyebrow={t("auth.portal", { defaultValue: "Secure portal" })}
      title={title}
      description={t("app.tagline")}
      steps={[
        { label: t("auth.title"), description: t("auth.submit"), state: "current" },
        { label: t("account.viewStatus", { defaultValue: "Account access" }), state: "upcoming" },
        { label: t("nav.dashboard", { defaultValue: "Dashboard" }), state: "upcoming" },
      ]}
    >
      <div className="mx-auto max-w-md">
        {sent ? (
          <div className="rounded-lg border border-border bg-muted/40 p-6 text-center">
            <p className="text-base font-semibold text-foreground">
              {sent === "reset"
                ? t("auth.resetSent")
                : sent === "magic"
                  ? t("auth.magicSent")
                  : t("auth.checkEmail")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">{getValues("email")}</p>
            {sent === "verify" ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-5 w-full"
                onClick={resendVerification}
                disabled={resending}
              >
                {t("auth.resendVerification")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              className="mt-2 w-full text-muted-foreground"
              onClick={() => {
                setSent(null);
                switchMode("signin");
              }}
            >
              {t("auth.backToSignIn")}
            </Button>
          </div>
        ) : (
          <>
            {/* method="post" prevents a pre-hydration native submit from leaking
                credentials into the URL query string. */}
            <form onSubmit={submit} method="post" className="space-y-5" noValidate>
              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="fullName">{t("common.fullName")}</Label>
                  <Input id="fullName" aria-invalid={!!errors.fullName} {...register("fullName")} />
                  {errors.fullName ? (
                    <p className="text-xs text-destructive">{msg(errors.fullName.message)}</p>
                  ) : null}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">{t("common.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  className="h-11 bg-background"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-destructive">{msg(errors.email.message)}</p>
                ) : null}
              </div>
              {(mode === "signin" || mode === "signup") && (
                <div className="space-y-2">
                  <Label htmlFor="password">{t("common.password")}</Label>
                  <Input
                    id="password"
                    type="password"
                    className="h-11 bg-background"
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    aria-invalid={!!errors.password}
                    {...register("password")}
                  />
                  {errors.password ? (
                    <p className="text-xs text-destructive">{msg(errors.password.message)}</p>
                  ) : null}
                </div>
              )}
              <Button
                type="submit"
                variant="brand"
                size="cta"
                className="mt-2 w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? t("common.loading") : t("auth.submit")}
              </Button>
            </form>

            <div className="mt-6 divide-y divide-border border-t border-border text-center text-sm text-muted-foreground">
              {mode === "signin" || mode === "signup" ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 w-full rounded-none text-muted-foreground"
                  onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
                >
                  {mode === "signin" ? t("auth.toggleToSignUp") : t("auth.toggleToSignIn")}
                </Button>
              ) : null}
              {mode !== "forgot" ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 w-full rounded-none text-muted-foreground"
                  onClick={() => switchMode("forgot")}
                >
                  {t("auth.forgotLink")}
                </Button>
              ) : null}
              {mode !== "magic" ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 w-full rounded-none text-muted-foreground"
                  onClick={() => switchMode("magic")}
                >
                  {t("auth.magicLink")}
                </Button>
              ) : null}
              {mode === "forgot" || mode === "magic" ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 w-full rounded-none text-muted-foreground"
                  onClick={() => switchMode("signin")}
                >
                  {t("auth.backToSignIn")}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </AdmissionsPortalFrame>
  );
}
