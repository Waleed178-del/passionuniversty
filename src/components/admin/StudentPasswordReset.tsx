import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { STUDENT_PASSWORD_RESET_ROLES } from "@/lib/roles";
import { resetStudentPasswordFn } from "@/lib/student-password.functions";
import { resetStudentPasswordSchema } from "@/lib/student-password.schemas";

function strongPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  const body = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `Piu-${body}7`;
}

type Step = "form" | "confirm" | "done";

/** UI gate only; the server re-checks every condition. */
export function canResetStudentPassword(roles: string[], department: string | null) {
  return (
    roles.some((r) => STUDENT_PASSWORD_RESET_ROLES.includes(r as never)) ||
    (roles.includes("staff") && department === "student_affairs")
  );
}

export function StudentPasswordReset({
  studentId,
  name,
  email,
}: {
  studentId: string;
  name: string;
  email: string | null;
}) {
  const { t } = useTranslation();
  const { roles, department } = useAuth();
  const reset = useServerFn(resetStudentPasswordFn);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const mutation = useMutation({
    mutationFn: () => reset({ data: { studentId, newPassword: password, reason } }),
    onSuccess: (res) => {
      if (res.ok) setStep("done");
      else {
        setServerError(t(`studentPassword.err.${res.reason}`));
        setStep("form");
      }
    },
    onError: () => {
      setServerError(t("studentPassword.err.generic"));
      setStep("form");
    },
  });

  if (!canResetStudentPassword(roles, department)) return null;

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setStep("form");
      setPassword("");
      setConfirm("");
      setReason("");
      setErrors({});
      setServerError(null);
      setCopied(false);
    }
  };

  const validate = () => {
    const parsed = resetStudentPasswordSchema.safeParse({
      studentId,
      newPassword: password,
      reason,
    });
    const next: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[key] ??= t(issue.message);
      }
    }
    if (password !== confirm) next.confirm = t("studentPassword.mismatch");
    setErrors(next);
    if (Object.keys(next).length === 0) {
      setServerError(null);
      setStep("confirm");
    }
  };

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base">{t("studentPassword.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <p className="text-sm text-muted-foreground">{t("studentPassword.description")}</p>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <KeyRound className="me-1 h-4 w-4" />
          {t("studentPassword.open")}
        </Button>
      </CardContent>

      <Dialog open={open} onOpenChange={close}>
        <DialogContent>
          {step === "form" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("studentPassword.title")}</DialogTitle>
                <DialogDescription>{t("studentPassword.description")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="spr-new">{t("studentPassword.newPassword")}</Label>
                  <Input
                    id="spr-new"
                    type="text"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  {errors.newPassword && (
                    <p className="text-xs text-destructive">{errors.newPassword}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="spr-confirm">{t("studentPassword.confirm")}</Label>
                  <Input
                    id="spr-confirm"
                    type="text"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                  {errors.confirm && <p className="text-xs text-destructive">{errors.confirm}</p>}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const p = strongPassword();
                    setPassword(p);
                    setConfirm(p);
                  }}
                >
                  {t("studentPassword.generate")}
                </Button>
                <div className="space-y-1">
                  <Label htmlFor="spr-reason">{t("studentPassword.reason")}</Label>
                  <Textarea
                    id="spr-reason"
                    value={reason}
                    maxLength={500}
                    placeholder={t("studentPassword.reasonPlaceholder")}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  {errors.reason && <p className="text-xs text-destructive">{errors.reason}</p>}
                </div>
                {serverError && (
                  <p role="alert" className="text-sm text-destructive">
                    {serverError}
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button onClick={validate}>{t("studentPassword.continue")}</Button>
              </DialogFooter>
            </>
          )}

          {step === "confirm" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("studentPassword.confirmTitle")}</DialogTitle>
                <DialogDescription>
                  {t("studentPassword.confirmBody", { name, email: email ?? "—" })}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Button
                  variant="outline"
                  onClick={() => setStep("form")}
                  disabled={mutation.isPending}
                >
                  {t("studentPassword.back")}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => mutation.mutate()}
                  disabled={mutation.isPending}
                >
                  {t("studentPassword.submit")}
                </Button>
              </DialogFooter>
            </>
          )}

          {step === "done" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("studentPassword.success")}</DialogTitle>
                <DialogDescription>{t("studentPassword.successBody")}</DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded border border-border bg-muted px-3 py-2 font-mono text-sm">
                  {password}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(password);
                    setCopied(true);
                  }}
                >
                  {copied ? t("studentPassword.copied") : t("studentPassword.copy")}
                </Button>
              </div>
              <DialogFooter>
                <Button onClick={() => close(false)}>{t("studentPassword.close")}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
