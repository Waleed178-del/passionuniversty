import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { guardAuthAction } from "@/lib/rate-limit.functions";
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import piusadLogo from "@/assets/piusad-logo.jpg.asset.json";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/auth")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot" | "magic";

/** Maps a server rate-limit rejection onto a friendly message. */
function isRateLimited(error: unknown) {
  return error instanceof Error && /rate_limited|too many/i.test(error.message);
}

function AuthPage() {
  const { t } = useTranslation();
  const { user, mfaChallengeRequired } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<null | "verify" | "reset" | "magic">(null);

  // Only leave the auth page once the session is fully assured (AAL2 when the
  // account has a factor), otherwise the MFA step-up is skippable.
  useEffect(() => {
    if (user && !mfaChallengeRequired) navigate({ to: "/dashboard", replace: true });
  }, [user, mfaChallengeRequired, navigate]);

  async function guard(action: "signIn" | "signUp" | "recovery" | "magicLink") {
    await guardAuthAction({ data: { action, email } });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        await guard("signUp");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { full_name: fullName },
          },
        });
        if (error) throw error;
        // With email confirmation on, signUp returns no session: the account is
        // not usable until the emailed link is clicked.
        if (data.session) {
          navigate({ to: "/dashboard", replace: true });
        } else {
          setSent("verify");
          toast.success(t("auth.checkEmail"));
        }
      } else if (mode === "forgot") {
        await guard("recovery");
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("reset");
        toast.success(t("auth.resetSent"));
      } else if (mode === "magic") {
        await guard("magicLink");
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        setSent("magic");
        toast.success(t("auth.magicSent"));
      } else {
        await guard("signIn");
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
      toast.error(
        isRateLimited(err) ? t("auth.rateLimited") : (err as Error).message || t("auth.error"),
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    setLoading(true);
    try {
      await guard("signUp");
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
      setLoading(false);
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
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="absolute top-4 end-4 flex gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
        <MfaChallenge onVerified={() => navigate({ to: "/dashboard", replace: true })} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="absolute top-4 end-4 flex gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <img
            src={piusadLogo.url}
            alt="PIUSAD"
            className="h-12 w-12 rounded-md object-contain bg-white"
          />
          <div className="text-sm font-semibold">{t("app.shortName")}</div>
        </Link>
        <h1 className="mb-1 text-center text-xl font-semibold">{title}</h1>
        <p className="mb-6 text-center text-xs text-muted-foreground">{t("app.tagline")}</p>

        {sent ? (
          <div className="space-y-3 text-center">
            <p className="text-sm">
              {sent === "reset"
                ? t("auth.resetSent")
                : sent === "magic"
                  ? t("auth.magicSent")
                  : t("auth.checkEmail")}
            </p>
            <p className="text-xs text-muted-foreground">{email}</p>
            {sent === "verify" ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={resendVerification}
                disabled={loading}
              >
                {t("auth.resendVerification")}
              </Button>
            ) : null}
            <button
              type="button"
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setSent(null);
                setMode("signin");
              }}
            >
              {t("auth.backToSignIn")}
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="space-y-3">
              {mode === "signup" && (
                <div className="space-y-1">
                  <Label htmlFor="fullName">{t("common.fullName")}</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="email">{t("common.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
              {(mode === "signin" || mode === "signup") && (
                <div className="space-y-1">
                  <Label htmlFor="password">{t("common.password")}</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    minLength={8}
                    required
                  />
                </div>
              )}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? t("common.loading") : t("auth.submit")}
              </Button>
            </form>

            <div className="mt-4 space-y-2 text-center text-xs text-muted-foreground">
              {mode === "signin" || mode === "signup" ? (
                <button
                  type="button"
                  className="w-full hover:text-foreground"
                  onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                >
                  {mode === "signin" ? t("auth.toggleToSignUp") : t("auth.toggleToSignIn")}
                </button>
              ) : null}
              {mode !== "forgot" ? (
                <button
                  type="button"
                  className="w-full hover:text-foreground"
                  onClick={() => setMode("forgot")}
                >
                  {t("auth.forgotLink")}
                </button>
              ) : null}
              {mode !== "magic" ? (
                <button
                  type="button"
                  className="w-full hover:text-foreground"
                  onClick={() => setMode("magic")}
                >
                  {t("auth.magicLink")}
                </button>
              ) : null}
              {mode === "forgot" || mode === "magic" ? (
                <button
                  type="button"
                  className="w-full hover:text-foreground"
                  onClick={() => setMode("signin")}
                >
                  {t("auth.backToSignIn")}
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
