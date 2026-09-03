import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { decideAccount, listAccounts } from "@/lib/accounts.functions";
import { STAFF_DEPARTMENTS } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DataState } from "@/components/common/DataState";

type Status = "guest" | "approved" | "rejected";
type ApprovableRole = "student" | "teacher" | "trainer" | "staff";
type Department = (typeof STAFF_DEPARTMENTS)[number];

const APPROVABLE_ROLES: ApprovableRole[] = ["student", "teacher", "trainer", "staff"];

/**
 * Account approvals. New sign-ups arrive as guests with a requested role; the
 * decision here is what grants that role. Role *management* stays founder-only
 * elsewhere — this screen only performs the grant implied by an approval.
 */
export function AccountApprovalQueue() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("guest");
  const [drafts, setDrafts] = useState<
    Record<string, { role?: ApprovableRole; department?: Department; reason?: string }>
  >({});

  const query = useQuery({
    queryKey: ["account-approvals", status],
    queryFn: () => listAccounts({ data: { status } }),
  });

  const decide = useMutation({
    mutationFn: (vars: {
      userId: string;
      approve: boolean;
      role?: ApprovableRole;
      department?: Department;
      reason?: string;
    }) =>
      decideAccount({
        data: {
          userId: vars.userId,
          approve: vars.approve,
          role: vars.role ?? null,
          department: vars.department ?? null,
          reason: vars.reason ?? null,
        },
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.approve
          ? t("account.approved", { defaultValue: "Account approved" })
          : t("account.rejected", { defaultValue: "Account rejected" }),
      );
      void queryClient.invalidateQueries({ queryKey: ["account-approvals"] });
    },
    onError: (error: Error) => {
      toast.error(
        error.message === "max_two_roles"
          ? t("admin.maxTwoRoles", { defaultValue: "A user can hold at most two roles." })
          : t("common.error"),
      );
    },
  });

  const rows = query.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist">
        {(["guest", "rejected", "approved"] as Status[]).map((s) => (
          <Button
            key={s}
            size="sm"
            role="tab"
            aria-selected={status === s}
            variant={status === s ? "default" : "outline"}
            onClick={() => setStatus(s)}
          >
            {t(`account.status.${s}`, { defaultValue: s })}
          </Button>
        ))}
      </div>

      <DataState
        isLoading={query.isPending}
        error={query.error}
        isEmpty={rows.length === 0}
        emptyTitle={t("account.noPending", { defaultValue: "Nothing to review." })}
      >
        <div className="space-y-3">
          {rows.map((row) => {
            const draft = drafts[row.id] ?? {};
            const role = draft.role ?? (row.requestedRole as ApprovableRole) ?? "student";
            const department = draft.department ?? (row.department as Department) ?? "general";
            const set = (patch: Partial<(typeof drafts)[string]>) =>
              setDrafts((d) => ({ ...d, [row.id]: { ...d[row.id], ...patch } }));

            return (
              <Card key={row.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {row.fullNameEn || row.fullNameAr || row.email}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">{row.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {row.requestedRole ? (
                      <Badge variant="secondary">
                        {t(`roles.${row.requestedRole}`, { defaultValue: row.requestedRole })}
                      </Badge>
                    ) : null}
                    <Badge variant="outline">
                      {t(`account.status.${row.status}`, { defaultValue: row.status })}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <dl className="grid gap-2 sm:grid-cols-3">
                    {row.employeeId ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {t("account.employeeId", { defaultValue: "Employee ID" })}
                        </dt>
                        <dd>{row.employeeId}</dd>
                      </div>
                    ) : null}
                    {row.jobTitle ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {t("account.jobTitle", { defaultValue: "Job title" })}
                        </dt>
                        <dd>{row.jobTitle}</dd>
                      </div>
                    ) : null}
                    {row.reason ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {t("account.note", { defaultValue: "Note" })}
                        </dt>
                        <dd>{row.reason}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {row.status !== "approved" ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor={`role-${row.id}`}>
                          {t("account.grantRole", { defaultValue: "Grant role" })}
                        </Label>
                        <select
                          id={`role-${row.id}`}
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={role}
                          onChange={(e) => set({ role: e.target.value as ApprovableRole })}
                        >
                          {APPROVABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t(`roles.${r}`, { defaultValue: r })}
                            </option>
                          ))}
                        </select>
                      </div>
                      {role === "staff" ? (
                        <div className="space-y-1">
                          <Label htmlFor={`dept-${row.id}`}>
                            {t("account.department", { defaultValue: "Department" })}
                          </Label>
                          <select
                            id={`dept-${row.id}`}
                            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={department}
                            onChange={(e) => set({ department: e.target.value as Department })}
                          >
                            {STAFF_DEPARTMENTS.map((d) => (
                              <option key={d} value={d}>
                                {t(`account.departments.${d}`, { defaultValue: d })}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                      <div className="space-y-1">
                        <Label htmlFor={`reason-${row.id}`}>
                          {t("account.reason", { defaultValue: "Decision note" })}
                        </Label>
                        <Input
                          id={`reason-${row.id}`}
                          value={draft.reason ?? ""}
                          maxLength={500}
                          onChange={(e) => set({ reason: e.target.value })}
                        />
                      </div>
                    </div>
                  ) : null}

                  {row.status !== "approved" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={decide.isPending}
                        onClick={() =>
                          decide.mutate({
                            userId: row.id,
                            approve: true,
                            role,
                            department: role === "staff" ? department : undefined,
                            reason: draft.reason,
                          })
                        }
                      >
                        {t("account.approve", { defaultValue: "Approve" })}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={decide.isPending}
                        onClick={() =>
                          decide.mutate({
                            userId: row.id,
                            approve: false,
                            reason: draft.reason,
                          })
                        }
                      >
                        {t("account.reject", { defaultValue: "Reject" })}
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </DataState>
    </div>
  );
}
