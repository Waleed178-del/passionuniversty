import { ListSkeleton } from "@/components/common/DataState";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { cancelApproval, decideApproval, listApprovals } from "@/lib/mpa.functions";
import { describeAction, isActionable, type ApprovalRequestRow } from "@/lib/mpa.schemas";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/common/EmptyState";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "secondary",
  approved: "default",
  rejected: "destructive",
  cancelled: "outline",
  expired: "outline",
};

/** Two-person approval queue for high-risk actions. */
export function ApprovalQueue() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const list = useServerFn(listApprovals);
  const decideFn = useServerFn(decideApproval);
  const cancelFn = useServerFn(cancelApproval);

  const { data, isLoading, error } = useQuery({
    queryKey: ["approval-requests"],
    queryFn: () => list(),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["approval-requests"] });
  const onError = (e: Error) => {
    const key = ["forbidden", "invalid_input", "not_found"].includes(e.message)
      ? e.message
      : "generic";
    toast.error(t(`mpa.error.${key}`));
  };

  const decide = useMutation({
    mutationFn: (input: { requestId: string; approve: boolean }) =>
      decideFn({ data: { ...input, note: notes[input.requestId] ?? undefined } }),
    onSuccess: () => {
      toast.success(t("mpa.decided"));
      invalidate();
    },
    onError,
  });

  const cancel = useMutation({
    mutationFn: (requestId: string) => cancelFn({ data: { requestId } }),
    onSuccess: () => {
      toast.success(t("mpa.cancelled"));
      invalidate();
    },
    onError,
  });

  const rows = (data ?? []) as ApprovalRequestRow[];
  const busy = decide.isPending || cancel.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("mpa.queue")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <ListSkeleton rows={3} />}
        {error && <p className="text-sm text-destructive">{t("mpa.error.generic")}</p>}
        {!isLoading && !error && rows.length === 0 && (
          <EmptyState title={t("mpa.empty")} description={t("mpa.emptyHint")} />
        )}

        {rows.map((row) => {
          const mine = row.initiator_id === user?.id;
          const actionable = isActionable(row);
          return (
            <div key={row.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{describeAction(row.action_key)}</span>
                <Badge variant={STATUS_VARIANT[row.status] ?? "outline"}>
                  {t(`mpa.status.${row.status}`)}
                </Badge>
                {mine && <Badge variant="outline">{t("mpa.yours")}</Badge>}
                <span className="ms-auto text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleString()}
                </span>
              </div>

              {row.reason && <p className="mt-2 text-sm">{row.reason}</p>}
              <pre className="mt-2 max-h-40 overflow-auto rounded bg-muted p-2 text-xs">
                {JSON.stringify(row.mutation_payload, null, 2)}
              </pre>

              {actionable && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {mine ? (
                    <>
                      <p className="text-sm text-muted-foreground">{t("mpa.awaitingOther")}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => cancel.mutate(row.id)}
                      >
                        {t("mpa.cancel")}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Input
                        className="w-64"
                        placeholder={t("mpa.notePlaceholder")}
                        value={notes[row.id] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))}
                      />
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => decide.mutate({ requestId: row.id, approve: true })}
                      >
                        {t("mpa.approve")}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => decide.mutate({ requestId: row.id, approve: false })}
                      >
                        {t("mpa.reject")}
                      </Button>
                    </>
                  )}
                </div>
              )}

              {row.decision_note && (
                <p className="mt-2 text-xs text-muted-foreground">{row.decision_note}</p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
