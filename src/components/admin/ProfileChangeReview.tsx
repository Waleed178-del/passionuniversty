import { ListSkeleton } from "@/components/common/DataState";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  decideProfileChangeRequest,
  listProfileChangeRequests,
} from "@/lib/profile-changes.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Status = "pending" | "approved" | "rejected" | "cancelled" | "all";

/** Student-affairs queue for identity data changes. */
export function ProfileChangeReview() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const list = useServerFn(listProfileChangeRequests);
  const decideFn = useServerFn(decideProfileChangeRequest);

  const { data, isLoading, error } = useQuery({
    queryKey: ["profile-change-requests", "review", status],
    queryFn: () => list({ data: { scope: "review" as const, status } }),
  });

  const decide = useMutation({
    mutationFn: (input: { requestId: string; approve: boolean }) =>
      decideFn({ data: { ...input, note: notes[input.requestId] ?? "" } }),
    onSuccess: () => {
      toast.success(t("dcr.decided"));
      qc.invalidateQueries({ queryKey: ["profile-change-requests"] });
    },
    onError: (e: Error) => {
      const key = ["forbidden", "already_decided"].includes(e.message) ? e.message : "generic";
      toast.error(t(`dcr.error.${key}`));
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle>{t("dcr.queue")}</CardTitle>
        <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["pending", "approved", "rejected", "cancelled", "all"] as Status[]).map((s) => (
              <SelectItem key={s} value={s}>
                {s === "all" ? t("common.all") : t(`dcr.status.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="grid gap-3">
        {isLoading && <ListSkeleton rows={3} />}
        {error && <p className="text-sm text-destructive">{t("dcr.error.generic")}</p>}
        {data?.length === 0 && <p className="text-sm text-muted-foreground">{t("dcr.none")}</p>}
        {data?.map((r) => (
          <div key={r.id} className="rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">
                {r.holder?.full_name_en || r.holder?.full_name_ar || r.holder?.email || r.user_id}
              </span>
              <Badge variant="outline">{t(`dcr.field.${r.field}`)}</Badge>
              <Badge variant={r.status === "pending" ? "secondary" : "default"}>
                {t(`dcr.status.${r.status}`)}
              </Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              {r.current_value || "—"} → {r.requested_value}
            </p>
            {r.reason && <p className="mt-1 text-muted-foreground">{r.reason}</p>}
            {r.status === "pending" && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Input
                  className="max-w-xs"
                  placeholder={t("dcr.notePlaceholder")}
                  value={notes[r.id] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                />
                <Button
                  size="sm"
                  onClick={() => decide.mutate({ requestId: r.id, approve: true })}
                  disabled={decide.isPending}
                >
                  {t("dcr.approve")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => decide.mutate({ requestId: r.id, approve: false })}
                  disabled={decide.isPending}
                >
                  {t("dcr.reject")}
                </Button>
              </div>
            )}
            {r.review_note && r.status !== "pending" && (
              <p className="mt-1 text-muted-foreground">{r.review_note}</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
