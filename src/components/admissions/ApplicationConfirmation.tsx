import { ListSkeleton } from "@/components/common/DataState";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, FileText, LayoutDashboard, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLocaleName } from "@/lib/sis";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ApplicationRow = {
  id: string;
  student_number: string;
  admission_status: string;
  created_at: string;
  nationality: string | null;
  programs: { name_en: string; name_ar: string } | null;
};

type InvoiceRow = {
  id: string;
  invoice_number: string;
  status: string;
  currency: string | null;
  total_amount: number | null;
  paid_amount: number | null;
  due_at: string | null;
  payment_records: { id: string; amount: number; status: string }[] | null;
};

const STATUS_ORDER = ["submitted", "under_review", "conditional_accept", "final_accept"] as const;

function statusIndex(status: string): number {
  const i = STATUS_ORDER.indexOf(status as (typeof STATUS_ORDER)[number]);
  return i === -1 ? 0 : i;
}

/** Post-submission confirmation + status tracker (QA v1.2 items 1 & 2).
 *  Shown on /apply after submit and on every revisit while the application
 *  is active, so a refresh never returns the user to a blank form. */
export function ApplicationConfirmation({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const pick = useLocaleName();
  const locale = i18n.language === "ar" ? "ar-SY" : "en-GB";

  const { data: application, isLoading } = useQuery({
    queryKey: ["my-application", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select(
          "id, student_number, admission_status, created_at, nationality, programs(name_en, name_ar)",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as ApplicationRow | null) ?? null;
    },
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["my-application-invoices", application?.id],
    enabled: !!application?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select(
          "id, invoice_number, status, currency, total_amount, paid_amount, due_at, payment_records(id, amount, status)",
        )
        .eq("student_id", application!.id)
        .order("issued_at", { ascending: false });
      if (error) throw error;
      return (data as unknown as InvoiceRow[]) ?? [];
    },
  });

  if (isLoading) {
    return <ListSkeleton rows={3} />;
  }
  if (!application) return null;

  const current = statusIndex(application.admission_status);
  const money = (amount: number | null, currency: string | null) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency || "SYP",
      maximumFractionDigits: 0,
    }).format(Number(amount ?? 0));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="h-6 w-6 text-primary" aria-hidden />
            {t("confirmation.title", { defaultValue: "Application received" })}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("confirmation.intro", {
              defaultValue:
                "Your application has been submitted successfully. Save your reference number — you will need it for any inquiries.",
            })}
          </p>
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("confirmation.reference", { defaultValue: "Application reference" })}
            </p>
            <p className="font-mono text-xl font-semibold">{application.student_number}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(application.created_at).toLocaleDateString(locale, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
              {application.programs ? ` · ${pick(application.programs)}` : ""}
            </p>
          </div>

          <ol
            className="space-y-2"
            aria-label={t("confirmation.progress", { defaultValue: "Application progress" })}
          >
            {STATUS_ORDER.map((s, i) => {
              const done = i < current;
              const active = i === current;
              return (
                <li key={s} className="flex items-center gap-2 text-sm">
                  {done || active ? (
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`}
                      aria-hidden
                    />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground/40" aria-hidden />
                  )}
                  <span
                    className={
                      active
                        ? "font-medium text-foreground"
                        : done
                          ? "text-muted-foreground"
                          : "text-muted-foreground/60"
                    }
                  >
                    {t(`confirmation.step.${s}`, { defaultValue: s })}
                  </span>
                  {active ? (
                    <Badge variant="secondary" className="ms-auto">
                      {t("confirmation.current", { defaultValue: "Current" })}
                    </Badge>
                  ) : null}
                </li>
              );
            })}
          </ol>

          <div className="rounded-lg border border-border p-4 text-sm">
            <p className="font-medium">
              {t("confirmation.nextTitle", { defaultValue: "What happens next" })}
            </p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-muted-foreground">
              <li>
                {t("confirmation.next1", {
                  defaultValue: "Admissions reviews your application and documents.",
                })}
              </li>
              <li>
                {t("confirmation.next2", {
                  defaultValue: "You may be invited to book an interview slot.",
                })}
              </li>
              <li>
                {t("confirmation.next3", {
                  defaultValue: "Once accepted, an invoice is issued and appears under Fees.",
                })}
              </li>
              <li>
                {t("confirmation.next4", {
                  defaultValue: "Pay on site and the finance office confirms your payment.",
                })}
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link to="/admissions">
                <FileText className="me-1.5 h-4 w-4" aria-hidden />
                {t("confirmation.trackCta", { defaultValue: "Track my application" })}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/fees">
                <Wallet className="me-1.5 h-4 w-4" aria-hidden />
                {t("confirmation.feesCta", { defaultValue: "View fees & payments" })}
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link to="/dashboard">
                <LayoutDashboard className="me-1.5 h-4 w-4" aria-hidden />
                {t("confirmation.dashboardCta", { defaultValue: "Go to dashboard" })}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("confirmation.finances", { defaultValue: "Financial status" })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("confirmation.noInvoices", {
                defaultValue:
                  "No invoices yet. An invoice is issued once your application is accepted, and your on-site payment confirmations will appear here.",
              })}
            </p>
          ) : (
            <ul className="space-y-2">
              {invoices.map((inv) => {
                const outstanding = Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0);
                const pendingClaim = (inv.payment_records ?? []).some(
                  (r) => r.status === "pending",
                );
                return (
                  <li
                    key={inv.id}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"
                  >
                    <span className="font-mono font-medium">{inv.invoice_number}</span>
                    <Badge variant="outline">
                      {t(`fees.status.${inv.status}`, { defaultValue: inv.status })}
                    </Badge>
                    {pendingClaim ? (
                      <Badge variant="secondary">
                        {t("confirmation.paymentPending", {
                          defaultValue: "Payment awaiting finance confirmation",
                        })}
                      </Badge>
                    ) : null}
                    <span className="ms-auto text-muted-foreground">
                      {t("confirmation.outstanding", {
                        defaultValue: "Outstanding: {{amount}}",
                        amount: money(outstanding, inv.currency),
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
