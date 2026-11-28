import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createAdminAccountFn } from "@/lib/admin-accounts.functions";
import { ADMIN_ACCOUNT_ROLES, createAdminAccountSchema } from "@/lib/admin-accounts.schemas";

type Created = { email: string; password: string; role: string };

/** Founder-only. The server re-checks founder status and sign-in freshness. */
export function AdminAccountCreator() {
  const { t } = useTranslation();
  const create = useServerFn(createAdminAccountFn);
  const [form, setForm] = useState({ email: "", fullName: "", role: "admin", reason: "" });
  const [created, setCreated] = useState<Created | null>(null);
  const valid = createAdminAccountSchema.safeParse(form).success;

  const mutation = useMutation({
    mutationFn: () => create({ data: createAdminAccountSchema.parse(form) }),
    onSuccess: (r) => {
      if (r.ok) setCreated({ email: r.email, password: r.password, role: r.role });
      else toast.error(t(`adminAccounts.err_${r.reason}`));
    },
    onError: () => toast.error(t("adminAccounts.err_failed")),
  });

  const signInUrl = typeof window !== "undefined" ? `${window.location.origin}/auth` : "/auth";

  if (created) {
    const text = `${t("adminAccounts.email")}: ${created.email}\n${t("adminAccounts.password")}: ${created.password}\n${t("adminAccounts.signin")}: ${signInUrl}`;
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>{t("adminAccounts.done")}</CardTitle>
          <CardDescription>{t("adminAccounts.once")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <pre dir="ltr" className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">
            {text}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                navigator.clipboard
                  .writeText(text)
                  .then(() => toast.success(t("adminAccounts.copied")))
              }
            >
              {t("adminAccounts.copy")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCreated(null);
                setForm({ email: "", fullName: "", role: "admin", reason: "" });
              }}
            >
              {t("adminAccounts.another")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t("adminAccounts.title")}</CardTitle>
        <CardDescription>{t("adminAccounts.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) mutation.mutate();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="aa-email">{t("adminAccounts.email")}</Label>
            <Input
              id="aa-email"
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="aa-name">{t("adminAccounts.name")}</Label>
            <Input
              id="aa-name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="aa-role">{t("adminAccounts.role")}</Label>
            <select
              id="aa-role"
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {ADMIN_ACCOUNT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r === "admin" ? "Admin" : "Super admin"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="aa-reason">{t("adminAccounts.reason")}</Label>
            <Input
              id="aa-reason"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={!valid || mutation.isPending}>
            {t("adminAccounts.create")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
