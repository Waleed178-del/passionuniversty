/**
 * ShamCash payment server functions. Thin wrappers only.
 *
 * Every handler starts with `assertEnabled()`: while the `onlinePayments` flag
 * is off these endpoints are published but inert, so a stale client bundle or a
 * hand-crafted request cannot open a checkout against an unconfigured gateway.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import {
  AttemptIdInput,
  InvoiceAttemptsInput,
  SimulateCallbackInput,
  StartCheckoutInput,
} from "@/lib/payments.schemas";

/** Refuses every payment RPC while the integration is frozen. */
function assertEnabled(context: unknown): void {
  if (!onlinePaymentsEnabled) deny(ErrorCode.FORBIDDEN, context);
}

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = StartCheckoutInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.startCheckout({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const listInvoiceAttempts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = InvoiceAttemptsInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.listAttempts(
        { supabase: context.supabase, userId: context.userId },
        data.invoiceId,
      );
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const cancelCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = AttemptIdInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.cancelAttempt(
        { supabase: context.supabase, userId: context.userId },
        data.attemptId,
      );
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const reconcilePayments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.reconcilePending({
        supabase: context.supabase,
        userId: context.userId,
      });
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const simulateGatewayCallback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = SimulateCallbackInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.simulateCallback(
        { supabase: context.supabase, userId: context.userId },
        data.attemptId,
        data.outcome,
      );
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const listWebhookEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.recentWebhookEvents({
        supabase: context.supabase,
        userId: context.userId,
      });
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });
