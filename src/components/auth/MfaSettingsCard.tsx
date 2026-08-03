import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { syncMfaState, issueRecoveryCodes } from "@/lib/mfa.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

/**
 * Real TOTP enrollment against Supabase Auth. The old cosmetic switch is gone:
 * `profiles.mfa_enabled` is now a mirror written server-side after a factor is
 * actually verified (a database trigger reverts client writes to it).
 */
export function MfaSettingsCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { refreshMfaState } = useAuth();
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);

  const { data: factors, isLoading } = useQuery({
    queryKey: ["mfa-factors"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return data.totp ?? [];
    },
  });

  const verified = (factors ?? []).filter((f) => f.status === "verified");
  const enabled = verified.length > 0;

  const startEnroll = useMutation({
    mutationFn: async () => {
      // Clean up any half-finished factor so re-enrolling never hits a name clash.
      for (const f of (factors ?? []).filter((x) => x.status !== "verified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `authenticator-${Date.now()}`,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) =>
      setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }),
    onError: (e: Error) => toast.error(e.message),
  });

  const confirmEnroll = useMutation({
    mutationFn: async () => {
      if (!enrolling) throw new Error("no_enrollment");
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({
        factorId: enrolling.id,
      });
      if (cErr) throw cErr;
      const { error } = await supabase.auth.mfa.verify({
        factorId: enrolling.id,
        challengeId: challenge.id,
        code: code.replace(/\s/g, ""),
      });
      if (error) throw error;
      await syncMfaState({ data: undefined as never });
      const result = await issueRecoveryCodes({ data: undefined as never });
      return result.codes;
    },
    onSuccess: async (issued) => {
      setEnrolling(null);
      setCode("");
      setCodes(issued);
      toast.success(t("mfa.enabled"));
      await refreshMfaState();
      qc.invalidateQueries({ queryKey: ["mfa-factors"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) => toast.error(e.message || t("mfa.invalidCode")),
  });

  const disable = useMutation({
    mutationFn: async () => {
      for (const f of factors ?? []) {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (error) throw error;
      }
      await syncMfaState({ data: undefined as never });
    },
    onSuccess: async () => {
      setCodes(null);
      toast.success(t("mfa.disabled"));
      await refreshMfaState();
      qc.invalidateQueries({ queryKey: ["mfa-factors"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const regenerate = useMutation({
    mutationFn: async () => (await issueRecoveryCodes({ data: undefined as never })).codes,
    onSuccess: (issued) => {
      setCodes(issued);
      toast.success(t("mfa.codesIssued"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium">
            {enabled ? (
              <ShieldCheck className="h-4 w-4 text-primary" />
            ) : (
              <ShieldOff className="h-4 w-4 text-muted-foreground" />
            )}
            {t("settings.mfa")}
            {enabled ? <Badge variant="default">{t("settings.active")}</Badge> : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("mfa.hint")}</p>
        </div>
        {isLoading ? null : enabled ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => disable.mutate()}
            disabled={disable.isPending}
          >
            {t("mfa.disable")}
          </Button>
        ) : (
          <Button size="sm" onClick={() => startEnroll.mutate()} disabled={startEnroll.isPending}>
            {t("mfa.enable")}
          </Button>
        )}
      </div>

      {enrolling ? (
        <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">{t("mfa.scanHint")}</p>
          <img src={enrolling.qr} alt={t("mfa.qrAlt")} className="h-40 w-40 rounded bg-white p-2" />
          <div className="text-xs">
            <span className="text-muted-foreground">{t("mfa.manualKey")}: </span>
            <code className="break-all font-mono">{enrolling.secret}</code>
          </div>
          <div className="space-y-1">
            <Label htmlFor="totp">{t("mfa.codeLabel")}</Label>
            <Input
              id="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => confirmEnroll.mutate()}
              disabled={code.length < 6 || confirmEnroll.isPending}
            >
              {t("mfa.verify")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEnrolling(null);
                setCode("");
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : null}

      {codes ? (
        <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3">
          <p className="text-xs font-medium">{t("mfa.recoveryTitle")}</p>
          <p className="text-xs text-muted-foreground">{t("mfa.recoveryHint")}</p>
          <div className="grid grid-cols-2 gap-1 font-mono text-xs">
            {codes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(codes.join("\n"));
              toast.success(t("mfa.copied"));
            }}
          >
            <Copy className="me-1 h-3.5 w-3.5" />
            {t("mfa.copy")}
          </Button>
        </div>
      ) : enabled ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => regenerate.mutate()}
          disabled={regenerate.isPending}
        >
          {t("mfa.regenerate")}
        </Button>
      ) : null}
    </div>
  );
}
