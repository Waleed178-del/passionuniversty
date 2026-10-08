/**
 * Online payment server functions. Thin wrappers only.
 *
 * Every handler starts with `assertEnabled()`: when the `onlinePayments` flag
 * is off these endpoints are published but inert.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import {
  AttemptIdInput,
  InvoiceAttemptsInput,
  ReferenceInput,
  StartCheckoutInput,
} from "@/lib/payments.schemas";

function assertEnabled(context: unknown): void {
  if (!onlinePaymentsEnabled) deny(ErrorCode.FORBIDDEN, context);
}

function parser<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown): T => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

export const listPaymentProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    if (!onlinePaymentsEnabled) return [];
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.listOnlineProviders({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parser(StartCheckoutInput))
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.startCheckout(
        { supabase: context.supabase, userId: context.userId },
        data,
        "web",
      );
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const listInvoiceAttempts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parser(InvoiceAttemptsInput))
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
  .inputValidator(parser(AttemptIdInput))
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

/** Re-checks one attempt with the gateway (owner or finance; RLS scopes the read). */
export const refreshPaymentAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parser(AttemptIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.refreshAttempt(
        { supabase: context.supabase, userId: context.userId },
        data.attemptId,
      );
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

/** Called when the browser comes back from the gateway with `?payment=<ref>`. */
export const refreshPaymentByReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parser(ReferenceInput))
  .handler(async ({ data, context }): Promise<any> => {
    assertEnabled(context);
    const mod = await import("@/lib/payments.server");
    try {
      return await mod.refreshByReference(
        { supabase: context.supabase, userId: context.userId },
        data.reference,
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
      return await mod.reconcilePending({ supabase: context.supabase, userId: context.userId });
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
      return await mod.recentWebhookEvents({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });
