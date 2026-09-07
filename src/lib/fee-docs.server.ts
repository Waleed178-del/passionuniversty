/**
 * Emailing billing documents.
 *
 * Renders the invoice or receipt PDF with the caller's own Supabase client (so
 * RLS decides what may be rendered), then hands the bytes to the transactional
 * email seam as an attachment. Sending is best effort: a provider failure is
 * reported back to the caller, never thrown as a business failure.
 */
import { dispatchEmail } from "@/lib/email.server";
import { invoicePdf, receiptPdf } from "@/lib/pdf-docs.server";

type Ctx = { supabase: any; userId: string };

export type EmailFeeDocumentResult = {
  status: "sent" | "skipped" | "failed";
  reason?: string;
  to?: string | null;
};

function money(value: unknown): string {
  return Number(value ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 });
}

async function studentUserId(ctx: Ctx, studentId: string): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("students")
    .select("user_id")
    .eq("id", studentId)
    .maybeSingle();
  return (data?.user_id as string | null) ?? null;
}

/** Emails the invoice PDF to the invoice's student. */
async function mailInvoice(ctx: Ctx, invoiceId: string): Promise<EmailFeeDocumentResult> {
  const { data: invoice, error } = await ctx.supabase
    .from("invoices")
    .select("id, invoice_number, status, currency, total_amount, student_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!invoice) throw new Error("not_found");

  const userId = await studentUserId(ctx, invoice.student_id);
  if (!userId) return { status: "skipped", reason: "no_address" };

  const pdf = await invoicePdf(ctx, { invoiceId });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await dispatchEmail(supabaseAdmin as never, {
    to: { userId },
    template: "invoice_document",
    vars: {
      invoiceNumber: String(invoice.invoice_number),
      amount: money(invoice.total_amount),
      currency: String(invoice.currency ?? ""),
      status: String(invoice.status ?? ""),
    },
    link: "/fees",
    attachments: [{ filename: pdf.filename, base64: pdf.base64 }],
  });

  await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    source_system: "sis",
    title: `Invoice ${invoice.invoice_number}`,
    message: `A copy of invoice ${invoice.invoice_number} was emailed to you; the PDF is available for download from your fees page.`,
    link: "/fees",
  });

  return result;
}

/** Emails the receipt PDF to the paying student. */
async function mailReceipt(ctx: Ctx, receiptId: string): Promise<EmailFeeDocumentResult> {
  const { data: receipt, error } = await ctx.supabase
    .from("receipts")
    .select("id, receipt_number, amount, currency, balance_after, student_id")
    .eq("id", receiptId)
    .maybeSingle();
  if (error) throw error;
  if (!receipt) throw new Error("not_found");

  const userId = await studentUserId(ctx, receipt.student_id);
  if (!userId) return { status: "skipped", reason: "no_address" };

  const pdf = await receiptPdf(ctx, { receiptId });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await dispatchEmail(supabaseAdmin as never, {
    to: { userId },
    template: "receipt_document",
    vars: {
      receiptNumber: String(receipt.receipt_number),
      amount: money(receipt.amount),
      currency: String(receipt.currency ?? ""),
      balance: money(receipt.balance_after),
    },
    link: "/fees",
    attachments: [{ filename: pdf.filename, base64: pdf.base64 }],
  });

  await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    source_system: "sis",
    title: `Receipt ${receipt.receipt_number}`,
    message: `Receipt ${receipt.receipt_number} was emailed to you; the PDF is available for download from your fees page.`,
    link: "/fees",
  });

  return result;
}

export async function emailFeeDocument(
  ctx: Ctx,
  input: { kind: "invoice" | "receipt"; id: string },
): Promise<EmailFeeDocumentResult> {
  return input.kind === "invoice"
    ? await mailInvoice(ctx, input.id)
    : await mailReceipt(ctx, input.id);
}
