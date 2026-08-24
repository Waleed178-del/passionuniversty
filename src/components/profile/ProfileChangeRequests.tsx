import { ListSkeleton } from "@/components/common/DataState";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  cancelProfileChangeRequest,
  createProfileChangeRequest,
  listProfileChangeRequests,
} from "@/lib/profile-changes.functions";
import type { LockedProfileField } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "secondary",
  approved: "default",
  rejected: "destructive",
  cancelled: "outline",
};

/** "Request change" button for a locked identity field. */
export function RequestFieldChangeDialog({
  field,
  currentValue,
}: {
  field: LockedProfileField;
  currentValue: string;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(currentValue);
  const [reason, setReason] = useState("");
  const create = useServerFn(createProfileChangeRequest);

  const submit = useMutation({
    mutationFn: () => create({ data: { field, requestedValue: value.trim(), reason } }),
    onSuccess: () => {
      toast.success(t("dcr.submitted"));
      setOpen(false);
      setReason("");
      qc.invalidateQueries({ queryKey: ["profile-change-requests"] });
    },
    onError: (e: Error) => {
      const key = ["already_pending", "no_change"].includes(e.message) ? e.message : "generic";
      toast.error(t(`dcr.error.${key}`));
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="mt-2">
          {t("dcr.request")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dcr.requestTitle")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <p className="text-sm text-muted-foreground">{t("dcr.requestHint")}</p>
          <div>
            <Label>{t("dcr.currentValue")}</Label>
            <Input value={currentValue} disabled />
          </div>
          <div>
            <Label>{t("dcr.requestedValue")}</Label>
            <Input value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <div>
            <Label>{t("dcr.reason")}</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={() => submit.mutate()}
            disabled={submit.isPending || value.trim().length < 2}
          >
            {t("dcr.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The account holder's own request history. */
export function MyChangeRequests() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const list = useServerFn(listProfileChangeRequests);
  const cancelFn = useServerFn(cancelProfileChangeRequest);

  const { data, isLoading } = useQuery({
    queryKey: ["profile-change-requests", "mine"],
    queryFn: () => list({ data: { scope: "mine" as const, status: "all" as const } }),
  });

  const cancel = useMutation({
    mutationFn: (requestId: string) => cancelFn({ data: { requestId } }),
    onSuccess: () => {
      toast.success(t("dcr.cancelled"));
      qc.invalidateQueries({ queryKey: ["profile-change-requests"] });
    },
    onError: () => toast.error(t("dcr.error.generic")),
  });

  if (isLoading) return <ListSkeleton rows={3} />;
  if (!data || data.length === 0)
    return <p className="text-sm text-muted-foreground">{t("dcr.none")}</p>;

  return (
    <ul className="grid gap-3">
      {data.map((r) => (
        <li key={r.id} className="rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{t(`dcr.field.${r.field}`)}</span>
            <Badge variant={STATUS_VARIANT[r.status] ?? "outline"}>
              {t(`dcr.status.${r.status}`)}
            </Badge>
          </div>
          <p className="mt-1 text-muted-foreground">
            {r.current_value || "—"} → {r.requested_value}
          </p>
          {r.review_note && <p className="mt-1 text-muted-foreground">{r.review_note}</p>}
          {r.status === "pending" && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => cancel.mutate(r.id)}
              disabled={cancel.isPending}
            >
              {t("dcr.cancel")}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
