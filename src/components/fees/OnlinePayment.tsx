/**
 * Online payment (ShamCash) UI: a checkout dialog for students and the
 * attempts ledger. The idempotency key is minted once per dialog session, so a
 * double click or a retry after a dropped connection re-uses the same checkout
 * instead of creating a second one.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { useMoney } from "@/lib/fees";
import { attemptStatusVariant, isSafeCheckoutUrl } from "@/lib/payments";
import {
  cancelCheckout,
  listInvoiceAttempts,
  refreshPaymentAttempt,
  refreshPaymentByReference,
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
  needs_review?: boolean;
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
  // A failed start mints a fresh key so the retry can open a new attempt.
  const [keyVersion, setKeyVersion] = useState(0);
  const idempotencyKey = useMemo(() => newIdempotencyKey(), [open, keyVersion]);

  const pay = useMutation({
    mutationFn: () =>
      startCheckout({
        data: { invoiceId, amount: Number(amount), idempotencyKey, provider: "shamcash" },
      }) as Promise<any>,
    onSuccess: (result) => {
      if (!result?.ok) {
        queryClient.invalidateQueries({ queryKey: ["payment-attempts", invoiceId] });
        toast.error(
          t(`pay.errors.${result?.reason ?? "internal_error"}`, {
            defaultValue: t("common.error"),
          }),
        );
        // Fresh key for the next click so a failed start can be retried.
        setKeyVersion((v) => v + 1);
        return;
      }
      toast.success(result.reused ? t("pay.resumed") : t("pay.started"));
      queryClient.invalidateQueries({ queryKey: ["payment-attempts", invoiceId] });
      const url = result.attempt?.checkout_url as string | undefined;
      // Same tab: ShamCash redirects back here (or deep-links into its app).
      if (isSafeCheckoutUrl(url)) window.location.assign(url as string);
      setOpen(false);
    },
    onError: () => {
      toast.error(t("common.error"));
      setKeyVersion((v) => v + 1);
    },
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

function invalidateFees(queryClient: ReturnType<typeof useQueryClient>, invoiceId?: string) {
  if (invoiceId) queryClient.invalidateQueries({ queryKey: ["payment-attempts", invoiceId] });
  else queryClient.invalidateQueries({ queryKey: ["payment-attempts"] });
  queryClient.invalidateQueries({ queryKey: ["student-fees"] });
  queryClient.invalidateQueries({ queryKey: ["invoices"] });
}

/**
 * Shown after ShamCash sends the student back with `?payment=<ref>`: asks the
 * server to confirm the bill with ShamCash once (no polling loop).
 */
export function PaymentReturnNotice() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    const ref = new URLSearchParams(window.location.search).get("payment");
    if (!ref) return;
    ran.current = true;
    setMessage(t("pay.returned"));
    (refreshPaymentByReference({ data: { reference: ref } }) as Promise<any>)
      .then((r) => {
        const status = r?.attempt?.status;
        setMessage(
          status === "succeeded"
            ? t("pay.returnedPaid")
            : status === "pending"
              ? t("pay.returnedPending")
              : t("pay.returnedOther"),
        );
        invalidateFees(queryClient);
      })
      .catch(() => setMessage(t("common.error")))
      .finally(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("payment");
        window.history.replaceState(null, "", url.toString());
      });
  }, [t, queryClient]);

  if (!message) return null;
  return (
    <p role="status" className="rounded border border-border bg-muted px-3 py-2 text-sm">
      {message}
    </p>
  );
}

export function PaymentAttempts({ invoiceId }: { invoiceId: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const queryClient = useQueryClient();

  const { data: attempts = [] } = useQuery({
    queryKey: ["payment-attempts", invoiceId],
    queryFn: () => listInvoiceAttempts({ data: { invoiceId } }) as Promise<Attempt[]>,
  });

  const cancel = useMutation({
    mutationFn: (attemptId: string) => cancelCheckout({ data: { attemptId } }) as Promise<any>,
    onSuccess: (r) => {
      if (r?.ok) toast.success(t("pay.cancelled"));
      else
        toast.info(
          t(`pay.errors.${r?.reason ?? "internal_error"}`, { defaultValue: t("common.error") }),
        );
      invalidateFees(queryClient, invoiceId);
    },
    onError: () => toast.error(t("common.error")),
  });

  const refresh = useMutation({
    mutationFn: (attemptId: string) =>
      refreshPaymentAttempt({ data: { attemptId } }) as Promise<any>,
    onSuccess: (r) => {
      const status = r?.attempt?.status;
      toast.info(t(`pay.statuses.${status}`, { defaultValue: status ?? "" }));
      invalidateFees(queryClient, invoiceId);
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
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant={attemptStatusVariant(a.status)}>
                {t(`pay.statuses.${a.status}`, { defaultValue: a.status })}
              </Badge>
              {a.needs_review ? <Badge variant="outline">{t("pay.needsReview")}</Badge> : null}
              <span className="tabular-nums">{money(a.amount, a.currency)}</span>
              <span className="text-xs text-muted-foreground">{a.provider_ref ?? "—"}</span>
            </span>
            <span className="flex items-center gap-2">
              {a.status === "pending" && isSafeCheckoutUrl(a.checkout_url) ? (
                <a
                  className="inline-flex items-center gap-1 text-xs underline"
                  href={a.checkout_url as string}
                  rel="noopener noreferrer"
                >
                  {t("pay.resume")} <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {a.status === "pending" ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => refresh.mutate(a.id)}
                    disabled={refresh.isPending}
                  >
                    {t("pay.checkStatus")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => cancel.mutate(a.id)}
                    disabled={cancel.isPending}
                  >
                    {t("common.cancel")}
                  </Button>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
