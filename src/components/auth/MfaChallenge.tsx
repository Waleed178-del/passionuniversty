import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { redeemRecoveryCode } from "@/lib/mfa.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Step-up challenge. Rendered whenever the account has a verified factor but
 * the session is still AAL1 — after sign-in, and before any MFA-gated exam.
 */
export function MfaChallenge({ onVerified }: { onVerified?: () => void }) {
  const { t } = useTranslation();
  const { refreshMfaState, signOut } = useAuth();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);

  const { data: factorId } = useQuery({
    queryKey: ["mfa-challenge-factor"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return (data.totp ?? []).find((f) => f.status === "verified")?.id ?? null;
    },
  });

  const verify = useMutation({
    mutationFn: async () => {
      if (!factorId) throw new Error("no_factor");
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId });
      if (cErr) throw cErr;
      const { error } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: code.replace(/\s/g, ""),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshMfaState();
      toast.success(t("mfa.verified"));
      onVerified?.();
    },
    onError: (e: Error) => toast.error(e.message || t("mfa.invalidCode")),
  });

  const useRecovery = useMutation({
    mutationFn: async () => redeemRecoveryCode({ data: { code } }),
    onSuccess: async () => {
      toast.success(t("mfa.recoveryUsed"));
      await refreshMfaState();
      onVerified?.();
    },
    onError: (e: Error) => toast.error(e.message || t("mfa.invalidCode")),
  });

  const pending = verify.isPending || useRecovery.isPending;

  return (
    <div className="mx-auto w-full max-w-sm space-y-3 rounded-lg border border-border bg-card p-6">
      <h2 className="text-base font-semibold">{t("mfa.challengeTitle")}</h2>
      <p className="text-xs text-muted-foreground">
        {recovery ? t("mfa.recoveryPrompt") : t("mfa.challengeHint")}
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          (recovery ? useRecovery : verify).mutate();
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="mfa-code">{recovery ? t("mfa.recoveryCode") : t("mfa.codeLabel")}</Label>
          <Input
            id="mfa-code"
            autoFocus
            inputMode={recovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? t("common.loading") : t("mfa.verify")}
        </Button>
      </form>
      <button
        type="button"
        className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
        onClick={() => {
          setRecovery(!recovery);
          setCode("");
        }}
      >
        {recovery ? t("mfa.useApp") : t("mfa.useRecovery")}
      </button>
      <button
        type="button"
        className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
        onClick={() => void signOut()}
      >
        {t("common.signOut")}
      </button>
    </div>
  );
}
