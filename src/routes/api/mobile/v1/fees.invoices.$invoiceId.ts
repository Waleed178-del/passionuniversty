import { createFileRoute } from "@tanstack/react-router";
import { MobileError, withMobileRoute } from "@/lib/mobile-response.server";
import { mapInvoice, mapPayment } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/fees/invoices/$invoiceId")({
  server: {
    handlers: {
      // Row visibility is enforced by the invoice policies via the caller's client.
      GET: withMobileRoute<{ invoiceId: string }>(async ({ ctx, params }) => {
        const { data: invoice, error } = await ctx.supabase
          .from("invoices")
          .select(
            "id, invoice_number, status, currency, subtotal_amount, discount_amount, total_amount, paid_amount, issued_at, due_at, invoice_lines(id, description, quantity, unit_amount, line_total)",
          )
          .eq("id", params.invoiceId)
          .maybeSingle();
        if (error) throw error;
        if (!invoice) throw new MobileError("not_found", "invoice not found");
        const { data: payments } = await ctx.supabase
          .from("payment_records")
          .select(
            "id, invoice_id, amount, currency, payment_method, payment_date, status, receipts(id, receipt_number, balance_after, generated_at)",
          )
          .eq("invoice_id", params.invoiceId)
          .order("payment_date", { ascending: false });
        return {
          invoice: mapInvoice(invoice),
          payments: (payments ?? []).map(mapPayment),
        };
      }),
    },
  },
});
