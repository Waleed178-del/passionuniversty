/**
 * On-site payment UI.
 *
 * Student side: declare a payment made at the finance office (cash / bank
 * transfer) and withdraw a still-pending declaration. Finance side: a queue
 * of pending declarations with confirm (attestation) and reject (reason).
 * A declaration never affects an invoice until finance confirms it.
 */
import { ListSkeleton } from "@/components/common/DataState";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CheckCircle2, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { useMoney } from "@/lib/fees";
import {
  confirmOnsitePayment,
  declareOnsitePayment,
  listPendingOnsitePayments,
  rejectOnsitePayment,
  withdrawOnsitePayment,
} from "@/lib/onsite-payments.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface QueueItem {
  id: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  studentId: string;
  studentNumber: string | null;
  studentName: string | null;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  declaredAt: string;
}

function toastReason(t: (k: string, o?: any) => string, result: any) {
  toast.error(
    t(`onsite.errors.${result?.reason ?? "unknown"}`, {
      defaultValue: result?.reason ?? "error",
    }),
  );
}

/* ------------------------------- Student ------------------------------- */

export function DeclareOnsiteDialog({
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
  const [method, setMethod] = useState<"cash" | "bank_transfer">("cash");
  const [reference, setReference] = useState("");

  const declare = useMutation({
    mutationFn: () =>
      declareOnsitePayment({
        data: {
          invoiceId,
          amount: Number(amount),
          method,
          reference: reference.trim() ? reference.trim() : null,
        },
      }) as Promise<any>,
    onSuccess: (result: any) => {
      if (result?.ok) {
        toast.success(t("onsite.declared"));
        setOpen(false);
        queryClient.invalidateQueries({ queryKey: ["student-fees"] });
      } else {
        toastReason(t, result);
      }
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setAmount(String(outstanding));
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Banknote className="me-1.5 h-4 w-4" />
          {t("onsite.payOnSite")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("onsite.declareTitle")}</DialogTitle>
          <DialogDescription>{t("onsite.declareDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("onsite.amount")}</Label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              max={outstanding}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("fees.outstanding")}: {money(outstanding, currency)}
            </p>
          </div>
          <div>
            <Label>{t("onsite.method")}</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">{t("fees.methods.cash")}</SelectItem>
                <SelectItem value="bank_transfer">{t("fees.methods.bank_transfer")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {method === "bank_transfer" ? (
            <div>
              <Label>{t("onsite.reference")}</Label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={200}
              />
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            onClick={() => declare.mutate()}
            disabled={declare.isPending || !(Number(amount) > 0)}
          >
            {declare.isPending ? t("common.loading") : t("onsite.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Student-facing withdraw action for a still-pending declaration. */
export function WithdrawClaimButton({ paymentId }: { paymentId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const withdraw = useMutation({
    mutationFn: () => withdrawOnsitePayment({ data: { paymentId } }) as Promise<any>,
    onSuccess: (result: any) => {
      if (result?.ok) {
        toast.success(t("onsite.withdrawn"));
        queryClient.invalidateQueries({ queryKey: ["student-fees"] });
      } else {
        toastReason(t, result);
      }
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Undo2 className="me-1 h-3.5 w-3.5" />
          {t("onsite.withdraw")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("onsite.withdrawTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("onsite.withdrawDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => withdraw.mutate()} disabled={withdraw.isPending}>
            {t("onsite.withdraw")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Badge + reason for non-confirmed payment rows in the student's list. */
export function PaymentStatusNote({ payment }: { payment: any }) {
  const { t } = useTranslation();
  if (payment.status === "confirmed") return null;
  return (
    <span className="ms-2 inline-flex items-center gap-2 align-middle">
      <Badge variant={payment.status === "pending" ? "secondary" : "outline"}>
        {t(`fees.paymentStatuses.${payment.status}`, { defaultValue: payment.status })}
      </Badge>
      {payment.failure_reason ? (
        <span className="text-xs text-muted-foreground">{payment.failure_reason}</span>
      ) : null}
    </span>
  );
}

/* ------------------------------- Finance ------------------------------- */

function ConfirmClaimDialog({ claim }: { claim: QueueItem }) {
  const { t } = useTranslation();
  const money = useMoney();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(claim.amount));
  const [note, setNote] = useState("");

  const confirm = useMutation({
    mutationFn: () =>
      confirmOnsitePayment({
        data: {
          paymentId: claim.id,
          confirmedAmount: Number(amount),
          note: note.trim() ? note.trim() : null,
        },
      }) as Promise<any>,
    onSuccess: (result: any) => {
      if (result?.ok) {
        toast.success(t("onsite.confirmedToast"));
        setOpen(false);
        queryClient.invalidateQueries({ queryKey: ["onsite-queue"] });
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
      } else {
        toastReason(t, result);
      }
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setAmount(String(claim.amount));
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <CheckCircle2 className="me-1 h-3.5 w-3.5" />
          {t("onsite.confirm")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("onsite.confirmTitle")}</DialogTitle>
          <DialogDescription>{t("onsite.confirmAttestation")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {claim.studentName ?? claim.studentNumber ?? claim.studentId}
            {" · "}
            {claim.invoiceNumber ?? "—"}
            {" · "}
            {t("onsite.declaredAt")}: {new Date(claim.declaredAt).toLocaleString()}
          </p>
          <div>
            <Label>{t("onsite.confirmedAmount")}</Label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("onsite.amount")}: {money(claim.amount, claim.currency)}
            </p>
          </div>
          <div>
            <Label>{t("onsite.note")}</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={() => confirm.mutate()}
            disabled={confirm.isPending || !(Number(amount) > 0)}
          >
            {confirm.isPending ? t("common.loading") : t("onsite.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectClaimDialog({ claim }: { claim: QueueItem }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  const reject = useMutation({
    mutationFn: () =>
      rejectOnsitePayment({ data: { paymentId: claim.id, reason: reason.trim() } }) as Promise<any>,
    onSuccess: (result: any) => {
      if (result?.ok) {
        toast.success(t("onsite.rejectedToast"));
        setOpen(false);
        setReason("");
        queryClient.invalidateQueries({ queryKey: ["onsite-queue"] });
      } else {
        toastReason(t, result);
      }
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <XCircle className="me-1 h-3.5 w-3.5" />
          {t("onsite.reject")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("onsite.rejectTitle")}</DialogTitle>
          <DialogDescription>
            {claim.studentName ?? claim.studentNumber ?? claim.studentId}
            {" · "}
            {claim.invoiceNumber ?? "—"}
          </DialogDescription>
        </DialogHeader>
        <div>
          <Label>{t("onsite.reason")}</Label>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("onsite.reasonPlaceholder")}
            maxLength={500}
            rows={3}
          />
        </div>
        <DialogFooter>
          <Button
            variant="destructive"
            onClick={() => reject.mutate()}
            disabled={reject.isPending || reason.trim().length < 3}
          >
            {reject.isPending ? t("common.loading") : t("onsite.reject")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Finance queue of pending on-site declarations awaiting verification. */
export function OnsiteConfirmationsQueue() {
  const { t } = useTranslation();
  const money = useMoney();

  const { data, isLoading } = useQuery({
    queryKey: ["onsite-queue"],
    queryFn: () => listPendingOnsitePayments({ data: { limit: 25, offset: 0 } }) as Promise<any>,
  });

  const items: QueueItem[] = data?.ok ? data.items : [];
  if (data && !data.ok) return null; // not finance — nothing to show

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("onsite.queueTitle")}</CardTitle>
        <CardDescription>{t("onsite.queueDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4">
            <ListSkeleton rows={3} />
          </div>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t("onsite.queueEmpty")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("fees.student")}</TableHead>
                <TableHead>{t("fees.invoiceNumber")}</TableHead>
                <TableHead>{t("onsite.amount")}</TableHead>
                <TableHead>{t("onsite.method")}</TableHead>
                <TableHead>{t("onsite.declaredAt")}</TableHead>
                <TableHead className="text-end">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((claim) => (
                <TableRow key={claim.id}>
                  <TableCell className="font-medium">
                    {claim.studentName ?? "—"}
                    {claim.studentNumber ? (
                      <span className="ms-1 text-xs text-muted-foreground">
                        {claim.studentNumber}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>{claim.invoiceNumber ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">
                    {money(claim.amount, claim.currency)}
                  </TableCell>
                  <TableCell>
                    {t(`fees.methods.${claim.method}`, { defaultValue: claim.method })}
                    {claim.reference ? (
                      <span className="ms-1 text-xs text-muted-foreground">{claim.reference}</span>
                    ) : null}
                  </TableCell>
                  <TableCell>{new Date(claim.declaredAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-end">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <ConfirmClaimDialog claim={claim} />
                      <RejectClaimDialog claim={claim} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
