import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { requestAccountReview } from "@/lib/accounts.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import piusadLogo from "@/assets/piusad-logo.png?format=webp&w=128&quality=85&as=url";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/pending")({
  head: () => ({
    meta: [
      { title: "Account under review — Passion International University" },
      {
        name: "description",
        content:
          "Your Passion International University account is awaiting administrator approval. Check the status of your access request here.",
      },
      { property: "og:title", content: "Account under review — Passion International University" },
      {
        property: "og:description",
        content: "Track the approval status of your university account request.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: PendingPage,
});

/**
 * Landing screen for accounts that are not provisioned yet. New sign-ups are
 * `guest` until an administrator approves them and grants a role; rejected
 * applicants can ask for one more review from here.
 */
function PendingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, loading, accountStatus, accountLoading, requestedRole, signOut } = useAuth();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [reapplied, setReapplied] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (accountStatus === "approved") navigate({ to: "/dashboard", replace: true });
  }, [accountStatus, navigate]);

  const rejected = accountStatus === "rejected" && !reapplied;

  async function reapply() {
    setBusy(true);
    try {
      await requestAccountReview({ data: { note: note.trim() || null } });
      setReapplied(true);
      toast.success(t("account.reapplySent", { defaultValue: "Sent for another review." }));
    } catch {
      toast.error(t("common.error", { defaultValue: "Something went wrong." }));
    } finally {
      setBusy(false);
    }
  }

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

      <main className="mx-auto w-full max-w-xl px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {rejected
                ? t("account.rejectedTitle", { defaultValue: "Application not approved" })
                : t("account.pendingTitle", { defaultValue: "Application under review" })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {accountLoading ? (
              <p className="text-muted-foreground">{t("common.loading")}</p>
            ) : rejected ? (
              <>
                <p className="text-muted-foreground">
                  {t("account.rejectedBody", {
                    defaultValue:
                      "An administrator did not approve this account. You can send it back for another review.",
                  })}
                </p>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  placeholder={t("account.reapplyNote", {
                    defaultValue: "Add anything the reviewer should know (optional)",
                  })}
                />
                <Button onClick={reapply} disabled={busy}>
                  {t("account.reapply", { defaultValue: "Request another review" })}
                </Button>
              </>
            ) : (
              <>
                <p className="text-muted-foreground">
                  {t("account.pendingBody", {
                    defaultValue:
                      "Your account has been created and is waiting for an administrator to approve it. You will get access as soon as it is reviewed.",
                  })}
                </p>
                {requestedRole && requestedRole !== "staff" ? (
                  <p className="text-muted-foreground">
                    {t("account.finishApplication", {
                      defaultValue:
                        "You can keep filling in your application while the review is pending.",
                    })}
                  </p>
                ) : null}
                {requestedRole && requestedRole !== "staff" ? (
                  <Button asChild variant="outline">
                    <Link to="/apply">
                      {t("account.continueApplication", { defaultValue: "Continue application" })}
                    </Link>
                  </Button>
                ) : null}
              </>
            )}

            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button variant="ghost" asChild>
                <Link to="/">{t("common.backToHome", { defaultValue: "Back to home" })}</Link>
              </Button>
              <Button variant="ghost" onClick={() => void signOut()}>
                {t("auth.signOut", { defaultValue: "Sign out" })}
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
