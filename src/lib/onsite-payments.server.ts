/**
 * On-site payment declarations (cash / bank transfer at the finance office).
 *
 * Trust model: this is an attestation system, not an automated payment check.
 * A student's declaration is only a claim — the platform never independently
 * verifies that money changed hands. The single thing that turns a claim into
 * a real, invoice-affecting payment is an authorized finance staff member
 * personally verifying the funds and confirming; `confirmed_by`/`confirmed_at`
 * record exactly who made that judgment call and when.
 *
 * Everything downstream of confirmation — invoice totals, the numbered
 * receipt, the student notification, the audit trail — is produced by the
 * existing `recompute_invoice_payment_state` trigger, so this module only has
 * to move the row to `confirmed` with the verified amount.
 *
 * Defense layers:
 * - RLS: students insert only their own pending rows, bounded by the invoice's
 *   current outstanding; they can only ever update their own row and only to
 *   `withdrawn` (see migration policies + `protect_payment_record_fields`).
 * - One pending claim per invoice: the `payment_records_one_pending_per_invoice`
 *   partial unique index is the real guarantee; the pre-check here is only a
 *   fast path and a lost race is mapped from the 23505 violation.
 * - Confirm re-validates against the invoice's *current* state: real time
 *   passes between a student's declaration and the staff member physically
 *   verifying the funds, so declare-time figures are never trusted.
 */
import { enforceRateLimit, RATE_RULES } from "@/lib/rate-limit.server";
import { rolesOf } from "@/lib/fees.server";
import type {
  OnsiteConfirmInputValue,
  OnsiteDeclareInputValue,
  OnsiteQueueInputValue,
  OnsiteRejectInputValue,
} from "@/lib/fees.schemas";

type Ctx = { supabase: any; userId: string };

/** Injectable side effects so unit tests stay fully in-memory. */
export interface OnsiteDeps {
  audit: (
    action: string,
    entityId: string | null,
    metadata: Record<string, unknown>,
  ) => Promise<void>;
  notify: (userId: string, title: string, message: string, link: string) => Promise<void>;
  rateLimit: (subject: string) => Promise<void>;
}

/** Production side effects: audit log and notifications are service-role writes. */
function realDeps(ctx: Ctx): OnsiteDeps {
  return {
    audit: async (action, entityId, metadata) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("audit_log").insert({
        actor_id: ctx.userId,
        action,
        entity: "payment_records",
        entity_id: entityId,
        metadata: metadata as never,
      });
    },
    notify: async (userId, title, message, link) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("notifications").insert({
        user_id: userId,
        source_system: "system",
        title,
        message,
        link,
      });
    },
    rateLimit: async (subject) => {
      await enforceRateLimit(RATE_RULES.onsiteDeclare, subject, { userId: ctx.userId });
    },
  };
}

const FINANCE_ROLES = ["staff", "super_admin", "registrar", "finance_staff"];

export async function isFinance(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return roles.some((r) => FINANCE_ROLES.includes(r));
}

async function ownStudentId(ctx: Ctx): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("students")
    .select("id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

const INVOICE_COLUMNS = "id, student_id, currency, status, total_amount, paid_amount";

function outstandingOf(invoice: any): number {
  return Number(invoice?.total_amount ?? 0) - Number(invoice?.paid_amount ?? 0);
}

/**
 * Student declares an on-site payment for their own payable invoice. The row
 * starts as `pending`; only a finance confirmation moves money.
 */
export async function declareOnsitePayment(
  ctx: Ctx,
  input: OnsiteDeclareInputValue,
  deps: OnsiteDeps = realDeps(ctx),
) {
  await deps.rateLimit(ctx.userId);

  const studentId = await ownStudentId(ctx);
  if (!studentId) return { ok: false as const, reason: "not_a_student" as const };

  const { data: invoice, error } = await ctx.supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (error) throw error;
  // Non-owner and missing look identical: never leak another student's invoice.
  if (!invoice || invoice.student_id !== studentId) {
    return { ok: false as const, reason: "not_found" as const };
  }
  if (invoice.status === "draft" || invoice.status === "cancelled") {
    return { ok: false as const, reason: "invoice_not_payable" as const };
  }

  const outstanding = outstandingOf(invoice);
  if (outstanding <= 0) return { ok: false as const, reason: "nothing_due" as const };
  if (input.amount > outstanding + 0.005) {
    return { ok: false as const, reason: "exceeds_outstanding" as const, outstanding };
  }

  // Fast path only: the partial unique index is the race-safe guarantee.
  const { data: existing } = await ctx.supabase
    .from("payment_records")
    .select("id")
    .eq("invoice_id", invoice.id)
    .eq("status", "pending")
    .limit(1);
  if ((existing ?? []).length > 0) {
    return { ok: false as const, reason: "claim_already_pending" as const };
  }

  const { data: created, error: insertError } = await ctx.supabase
    .from("payment_records")
    .insert({
      invoice_id: invoice.id,
      student_id: studentId,
      amount: input.amount,
      currency: invoice.currency ?? "SYP",
      payment_method: input.method,
      payment_date: new Date().toISOString(),
      status: "pending",
      provider_metadata: {
        channel: "on_site",
        ...(input.reference ? { reference: input.reference } : {}),
      } as never,
    })
    .select("id")
    .single();

  if (insertError) {
    // Lost the race against a concurrent identical declaration.
    if ((insertError as { code?: string }).code === "23505") {
      return { ok: false as const, reason: "claim_already_pending" as const };
    }
    throw insertError;
  }

  await deps.audit("payment_records.declare_on_site", created.id, {
    invoice_id: invoice.id,
    amount: input.amount,
    method: input.method,
    reference: input.reference ?? null,
  });
  return { ok: true as const, paymentId: created.id as string };
}

/** Student withdraws their own still-pending claim; frees the invoice again. */
export async function withdrawOnsitePayment(
  ctx: Ctx,
  paymentId: string,
  deps: OnsiteDeps = realDeps(ctx),
) {
  // RLS restricts this to the caller's own pending row; nothing else matches.
  const { data, error } = await ctx.supabase
    .from("payment_records")
    .update({ status: "withdrawn" })
    .eq("id", paymentId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false as const, reason: "not_pending" as const };

  await deps.audit("payment_records.withdraw_on_site", paymentId, {});
  return { ok: true as const };
}

export interface OnsiteQueueItem {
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

/** Finance queue: pending claims, oldest first, paginated for semester-start volume. */
export async function listPendingOnsitePayments(ctx: Ctx, input: OnsiteQueueInputValue) {
  if (!(await isFinance(ctx))) return { ok: false as const, reason: "forbidden" as const };

  const {
    data: claims,
    error,
    count,
  } = await ctx.supabase
    .from("payment_records")
    .select(
      "id, invoice_id, student_id, amount, currency, payment_method, payment_date, provider_metadata, created_at",
      { count: "exact" },
    )
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .range(input.offset, input.offset + input.limit - 1);
  if (error) throw error;

  const rows = claims ?? [];
  const studentIds = [...new Set(rows.map((r: any) => r.student_id))];
  const invoiceIds = [...new Set(rows.map((r: any) => r.invoice_id).filter(Boolean))];

  const students: Record<string, any> = {};
  if (studentIds.length > 0) {
    const { data: s } = await ctx.supabase
      .from("students")
      .select("id, student_number, user_id")
      .in("id", studentIds);
    for (const row of s ?? []) students[row.id] = row;
  }
  const userIds = Object.values(students)
    .map((s: any) => s.user_id)
    .filter(Boolean);
  const names: Record<string, string> = {};
  if (userIds.length > 0) {
    const { data: p } = await ctx.supabase
      .from("profiles")
      .select("id, full_name_en, full_name_ar")
      .in("id", userIds);
    for (const row of p ?? []) {
      names[row.id] = row.full_name_en || row.full_name_ar || "";
    }
  }
  const invoices: Record<string, any> = {};
  if (invoiceIds.length > 0) {
    const { data: i } = await ctx.supabase
      .from("invoices")
      .select("id, invoice_number")
      .in("id", invoiceIds);
    for (const row of i ?? []) invoices[row.id] = row;
  }

  const items: OnsiteQueueItem[] = rows.map((r: any) => {
    const student = students[r.student_id];
    return {
      id: r.id,
      invoiceId: r.invoice_id,
      invoiceNumber: invoices[r.invoice_id]?.invoice_number ?? null,
      studentId: r.student_id,
      studentNumber: student?.student_number ?? null,
      studentName: student?.user_id ? (names[student.user_id] ?? null) : null,
      amount: Number(r.amount),
      currency: r.currency,
      method: r.payment_method,
      reference: (r.provider_metadata as any)?.reference ?? null,
      declaredAt: r.created_at,
    };
  });

  return { ok: true as const, items, total: count ?? items.length };
}

/**
 * Finance attestation: confirms a pending claim against the invoice's CURRENT
 * state. `confirmedAmount` is what the staff member actually verified
 * receiving — it replaces the student's declared figure.
 */
export async function confirmOnsitePayment(
  ctx: Ctx,
  input: OnsiteConfirmInputValue,
  deps: OnsiteDeps = realDeps(ctx),
) {
  if (!(await isFinance(ctx))) return { ok: false as const, reason: "forbidden" as const };

  const { data: claim, error } = await ctx.supabase
    .from("payment_records")
    .select("id, invoice_id, student_id, amount, currency, status")
    .eq("id", input.paymentId)
    .maybeSingle();
  if (error) throw error;
  if (!claim) return { ok: false as const, reason: "not_found" as const };
  if (claim.status !== "pending") return { ok: false as const, reason: "not_pending" as const };

  // Fresh invoice state — never trust declare-time figures.
  const { data: invoice, error: invError } = await ctx.supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .eq("id", claim.invoice_id)
    .maybeSingle();
  if (invError) throw invError;
  if (!invoice || invoice.status === "draft" || invoice.status === "cancelled") {
    return { ok: false as const, reason: "invoice_no_longer_payable" as const };
  }
  const outstanding = outstandingOf(invoice);
  if (input.confirmedAmount > outstanding + 0.005) {
    return {
      ok: false as const,
      reason: "amount_exceeds_current_outstanding" as const,
      outstanding,
    };
  }

  // Snapshot before the update — some backends return shared row references.
  const declaredAmount = Number(claim.amount);

  const { data: updated, error: updError } = await ctx.supabase
    .from("payment_records")
    .update({
      amount: input.confirmedAmount,
      status: "confirmed",
      confirmed_by: ctx.userId,
      confirmed_at: new Date().toISOString(),
      failure_reason: null,
    })
    .eq("id", claim.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (updError) throw updError;
  // Another staff member resolved it first.
  if (!updated) return { ok: false as const, reason: "not_pending" as const };

  await deps.audit("payment_records.confirm_on_site", claim.id, {
    invoice_id: claim.invoice_id,
    declared_amount: declaredAmount,
    confirmed_amount: input.confirmedAmount,
    adjusted: declaredAmount !== input.confirmedAmount,
    note: input.note ?? null,
  });
  return { ok: true as const, paymentId: claim.id as string };
}

/** Finance rejects a pending claim with a reason; the student is notified. */
export async function rejectOnsitePayment(
  ctx: Ctx,
  input: OnsiteRejectInputValue,
  deps: OnsiteDeps = realDeps(ctx),
) {
  if (!(await isFinance(ctx))) return { ok: false as const, reason: "forbidden" as const };

  const { data: claim, error } = await ctx.supabase
    .from("payment_records")
    .select("id, invoice_id, student_id, amount, currency, status")
    .eq("id", input.paymentId)
    .maybeSingle();
  if (error) throw error;
  if (!claim) return { ok: false as const, reason: "not_found" as const };
  if (claim.status !== "pending") return { ok: false as const, reason: "not_pending" as const };

  const { data: updated, error: updError } = await ctx.supabase
    .from("payment_records")
    .update({ status: "cancelled", failure_reason: input.reason })
    .eq("id", claim.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (updError) throw updError;
  if (!updated) return { ok: false as const, reason: "not_pending" as const };

  await deps.audit("payment_records.reject_on_site", claim.id, {
    invoice_id: claim.invoice_id,
    amount: claim.amount,
    reason: input.reason,
  });

  const { data: student } = await ctx.supabase
    .from("students")
    .select("user_id")
    .eq("id", claim.student_id)
    .maybeSingle();
  if (student?.user_id) {
    await deps.notify(
      student.user_id,
      "On-site payment not confirmed",
      `Your on-site payment declaration of ${claim.amount} ${claim.currency} was not confirmed. Reason: ${input.reason}`,
      "/fees",
    );
  }
  return { ok: true as const };
}
