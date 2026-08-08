/**
 * Online payment (ShamCash) UI: a checkout dialog for students and the
 * attempts ledger. The idempotency key is minted once per dialog session, so a
 * double click or a retry after a dropped connection re-uses the same checkout
 * instead of creating a second one.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import { useMoney } from "@/lib/fees";
import { attemptStatusVariant } from "@/lib/payments";
import {
  cancelCheckout,
  listInvoiceAttempts,
  simulateGatewayCallback,
  startCheckout,
} from "@/lib/payments.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Attempt = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  provider_ref: string | null;
  checkout_url: string | null;
  created_at: string;
  failure_reason: string | null;
};

function newIdempotencyKey() {
  return crypto.randomUUID();
}

export function PayInvoiceDialog({
  invoiceId,
  outstanding,
  currency,
}: {
  invoiceId: string;
  outstanding: number;
  currency: string;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(outstanding));
  // One key per dialog session: retries resolve to the same checkout.
  const idempotencyKey = useMemo(() => newIdempotencyKey(), [open]);

  const pay = useMutation({
    mutationFn: () =>
      startCheckout({
        data: { invoiceId, amount: Number(amount), idempotencyKey },
      }) as Promise<any>,
    onSuccess: (result) => {
      if (!result?.ok) {
        toast.error(
          t(`pay.errors.${result?.reason ?? "internal_error"}`, {
            defaultValue: t("common.error"),
          }),
        );
        return;
      }
      toast.success(result.reused ? t("pay.resumed") : t("pay.started"));
      queryClient.invalidateQueries({ queryKey: ["payment-attempts", invoiceId] });
      const url = result.attempt?.checkout_url as string | undefined;
      if (url && /^https?:\/\//.test(url)) window.open(url, "_blank", "noopener,noreferrer");
      setOpen(false);
    },
    onError: () => toast.error(t("common.error")),
  });

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0 && value <= outstanding + 0.005;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={outstanding <= 0}>
          {t("pay.payOnline")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("pay.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("pay.description")}</p>
          <div>
            <Label htmlFor="pay-amount">{t("fees.amount")}</Label>
            <Input
              id="pay-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("fees.outstanding")}: {money(outstanding, currency)}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => pay.mutate()} disabled={!valid || pay.isPending}>
            {t("pay.continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentAttempts({ invoiceId }: { invoiceId: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { hasAnyRole } = useAuth();
  const isFinance = hasAnyRole(["staff", "super_admin"]);
  const queryClient = useQueryClient();

  const { data: attempts = [] } = useQuery({
    queryKey: ["payment-attempts", invoiceId],
    queryFn: () => listInvoiceAttempts({ data: { invoiceId } }) as Promise<Attempt[]>,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["payment-attempts", invoiceId] });
    queryClient.invalidateQueries({ queryKey: ["student-fees"] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
  };

  const cancel = useMutation({
    mutationFn: (attemptId: string) =>
      cancelCheckout({ data: { attemptId } }) as Promise<unknown>,
    onSuccess: () => {
      toast.success(t("pay.cancelled"));
      invalidate();
    },
    onError: () => toast.error(t("common.error")),
  });

  const simulate = useMutation({
    mutationFn: (attemptId: string) =>
      simulateGatewayCallback({
        data: { attemptId, outcome: "succeeded" },
      }) as Promise<unknown>,
    onSuccess: () => {
      toast.success(t("pay.simulated"));
      invalidate();
    },
    onError: () => toast.error(t("common.error")),
  });

  if (attempts.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("pay.attempts")}</p>
      <ul className="space-y-1 text-sm">
        {attempts.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
          >
            <span className="flex items-center gap-2">
              <Badge variant={attemptStatusVariant(a.status)}>
                {t(`pay.statuses.${a.status}`, { defaultValue: a.status })}
              </Badge>
              <span className="tabular-nums">{money(a.amount, a.currency)}</span>
              <span className="text-xs text-muted-foreground">{a.provider_ref ?? "—"}</span>
            </span>
            <span className="flex items-center gap-2">
              {a.status === "pending" && a.checkout_url?.startsWith("http") ? (
                <a
                  className="inline-flex items-center gap-1 text-xs underline"
                  href={a.checkout_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("pay.resume")} <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {a.status === "pending" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => cancel.mutate(a.id)}
                  disabled={cancel.isPending}
                >
                  {t("common.cancel")}
                </Button>
              ) : null}
              {isFinance && a.status === "pending" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => simulate.mutate(a.id)}
                  disabled={simulate.isPending}
                >
                  {t("pay.markPaid")}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
