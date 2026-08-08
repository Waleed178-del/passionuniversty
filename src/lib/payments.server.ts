/**
 * ShamCash payment server logic.
 *
 * Two invariants drive this module:
 *
 * 1. **Idempotency.** Every checkout carries a client-generated UUID. A dropped
 *    connection followed by a second "Pay" click resolves to the *same* pending
 *    attempt, so a student can never be billed twice for one intent. The unique
 *    index on `idempotency_key` is the real guarantee — the read below is only a
 *    fast path, and a lost insert race falls back to reading the winner's row.
 * 2. **Single settlement.** Money is only ever moved by
 *    `public.settle_payment_attempt`, which takes a transaction-level advisory
 *    lock on the gateway reference. The webhook and the reconciliation poller
 *    can therefore run in the same millisecond without double-crediting.
 */
import { PROVIDER_CODE, isReusable, outstandingOf, providerRefFor } from "@/lib/payments";
import type { StartCheckoutInputValue } from "@/lib/payments.schemas";

type Ctx = { supabase: any; userId: string };

const ATTEMPT_COLUMNS =
  "id, invoice_id, student_id, provider_code, provider_ref, checkout_url, amount, currency, status, failure_reason, expires_at, settled_at, created_at";

export async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => String(r.role));
}

export async function isFinanceStaff(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return ["staff", "super_admin", "registrar", "finance_staff"].some((r) => roles.includes(r));
}

/** Checkout URL for the attempt. Without a configured gateway we stay in-app. */
function checkoutUrlFor(providerRef: string): string {
  const base = process.env["SHAMCASH_CHECKOUT_URL"];
  if (!base) return `/fees?ref=${encodeURIComponent(providerRef)}`;
  const joiner = base.includes("?") ? "&" : "?";
  return `${base}${joiner}ref=${encodeURIComponent(providerRef)}`;
}

async function attemptByKey(ctx: Ctx, idempotencyKey: string) {
  const { data } = await ctx.supabase
    .from("payment_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  return data ?? null;
}

/**
 * Starts (or re-returns) a ShamCash checkout for one invoice.
 *
 * Returns `{ ok: false, reason }` for every expected refusal so the UI can show
 * a precise message instead of a generic failure.
 */
export async function startCheckout(ctx: Ctx, input: StartCheckoutInputValue) {
  // Fast path: this exact intent was already registered.
  const existing = await attemptByKey(ctx, input.idempotencyKey);
  if (existing) {
    return isReusable(existing)
      ? { ok: true as const, reused: true as const, attempt: existing }
      : { ok: false as const, reason: "attempt_already_settled" as const, attempt: existing };
  }

  const { data: invoice, error } = await ctx.supabase
    .from("invoices")
    .select("id, student_id, currency, status, total_amount, paid_amount")
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!invoice) return { ok: false as const, reason: "not_found" as const };
  if (invoice.status === "draft" || invoice.status === "cancelled") {
    return { ok: false as const, reason: "invoice_not_payable" as const };
  }

  // Only the invoice owner (or finance staff acting on their behalf) may pay it.
  const { data: student } = await ctx.supabase
    .from("students")
    .select("id, user_id")
    .eq("id", invoice.student_id)
    .maybeSingle();
  const isOwner = student?.user_id === ctx.userId;
  if (!isOwner && !(await isFinanceStaff(ctx))) {
    return { ok: false as const, reason: "forbidden" as const };
  }

  const outstanding = outstandingOf(invoice);
  if (outstanding <= 0) return { ok: false as const, reason: "nothing_due" as const };
  if (input.amount > outstanding + 0.005) {
    return { ok: false as const, reason: "exceeds_outstanding" as const, outstanding };
  }

  const providerRef = providerRefFor(input.idempotencyKey);
  const { data: created, error: insertError } = await ctx.supabase
    .from("payment_attempts")
    .insert({
      invoice_id: invoice.id,
      student_id: invoice.student_id,
      provider_code: PROVIDER_CODE,
      idempotency_key: input.idempotencyKey,
      provider_ref: providerRef,
      checkout_url: checkoutUrlFor(providerRef),
      amount: input.amount,
      currency: invoice.currency ?? "SYP",
      created_by: ctx.userId,
    })
    .select(ATTEMPT_COLUMNS)
    .single();

  if (insertError) {
    // Lost the race against a concurrent identical click: read the winner.
    const winner = await attemptByKey(ctx, input.idempotencyKey);
    if (winner) return { ok: true as const, reused: true as const, attempt: winner };
    throw insertError;
  }

  return { ok: true as const, reused: false as const, attempt: created };
}

export async function listAttempts(ctx: Ctx, invoiceId: string) {
  const { data, error } = await ctx.supabase
    .from("payment_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function cancelAttempt(ctx: Ctx, attemptId: string) {
  const { data, error } = await ctx.supabase
    .from("payment_attempts")
    .update({ status: "cancelled", settled_at: new Date().toISOString() })
    .eq("id", attemptId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return data ? { ok: true as const } : { ok: false as const, reason: "not_pending" as const };
}

/**
 * Single writer of money. Delegates to the locking database routine so the
 * webhook, the poller and the sandbox simulator all share one code path.
 */
export async function settle(
  providerRef: string,
  status: "succeeded" | "failed" | "expired" | "cancelled",
  payload: Record<string, unknown> = {},
  failureReason: string | null = null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("settle_payment_attempt", {
    _provider_code: PROVIDER_CODE,
    _provider_ref: providerRef,
    _status: status,
    _payload: payload as never,
    _failure_reason: failureReason ?? undefined,
  });
  if (error) throw error;
  return data as Record<string, unknown>;
}

/**
 * Fallback poller: expires abandoned checkouts. Runs against the same advisory
 * lock as the webhook, so a callback arriving mid-sweep still wins cleanly.
 */
export async function reconcilePending(ctx: Ctx) {
  if (!(await isFinanceStaff(ctx))) return { ok: false as const, reason: "forbidden" as const };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: stale } = await supabaseAdmin
    .from("payment_attempts")
    .select("provider_ref")
    .eq("status", "pending")
    .lt("expires_at", new Date().toISOString())
    .limit(200);

  let expired = 0;
  for (const row of stale ?? []) {
    if (!row.provider_ref) continue;
    const result = await settle(row.provider_ref, "expired", { source: "reconciler" }, "timeout");
    if ((result as { ok?: boolean })?.ok) expired += 1;
  }
  return { ok: true as const, expired };
}

/** Sandbox helper so the full flow is testable before the gateway is live. */
export async function simulateCallback(
  ctx: Ctx,
  attemptId: string,
  outcome: "succeeded" | "failed" | "expired" | "cancelled",
) {
  if (!(await isFinanceStaff(ctx))) return { ok: false as const, reason: "forbidden" as const };
  const { data: attempt } = await ctx.supabase
    .from("payment_attempts")
    .select("provider_ref")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt?.provider_ref) return { ok: false as const, reason: "not_found" as const };
  const result = await settle(
    attempt.provider_ref,
    outcome,
    { source: "sandbox", actor: ctx.userId },
    outcome === "succeeded" ? null : "sandbox_simulation",
  );
  return { ok: true as const, result };
}

/** Recent gateway callbacks, for the finance operations view. */
export async function recentWebhookEvents(ctx: Ctx, limit = 25) {
  const { data, error } = await ctx.supabase
    .from("payment_webhook_events")
    .select("id, event_ref, provider_ref, signature_verified, result, processed_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
