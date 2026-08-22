/** On-site payment server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireBoundSession } from "@/lib/session-binding.functions";
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  OnsiteConfirmInput,
  OnsiteDeclareInput,
  OnsitePaymentIdInput,
  OnsiteQueueInput,
  OnsiteRejectInput,
} from "@/lib/fees.schemas";

export const declareOnsitePayment = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = OnsiteDeclareInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/onsite-payments.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    try {
      return await mod.declareOnsitePayment(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const withdrawOnsitePayment = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = OnsitePaymentIdInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/onsite-payments.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    try {
      return await mod.withdrawOnsitePayment(ctx, data.paymentId);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const listPendingOnsitePayments = createServerFn({ method: "GET" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = OnsiteQueueInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/onsite-payments.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    try {
      return await mod.listPendingOnsitePayments(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const confirmOnsitePayment = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = OnsiteConfirmInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/onsite-payments.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    try {
      return await mod.confirmOnsitePayment(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const rejectOnsitePayment = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = OnsiteRejectInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/onsite-payments.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    try {
      return await mod.rejectOnsitePayment(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });
