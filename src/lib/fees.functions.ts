/** Fees and billing server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireBoundSession } from "@/lib/session-binding.functions";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  CreateInvoiceInput,
  InvoiceIdInput,
  RecordPaymentInput,
  StudentFeesInput,
} from "@/lib/fees.schemas";

export const createInvoice = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = CreateInvoiceInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/fees.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    if (!(await mod.isFinanceStaff(ctx))) deny(ErrorCode.FORBIDDEN, context);
    try {
      return await mod.createInvoice(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const issueInvoice = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = InvoiceIdInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/fees.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    if (!(await mod.isFinanceStaff(ctx))) deny(ErrorCode.FORBIDDEN, context);
    try {
      return await mod.setInvoiceStatus(ctx, data.invoiceId, "issued");
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const cancelInvoice = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = InvoiceIdInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/fees.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    if (!(await mod.isFinanceStaff(ctx))) deny(ErrorCode.FORBIDDEN, context);
    try {
      return await mod.setInvoiceStatus(ctx, data.invoiceId, "cancelled");
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const recordPayment = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = RecordPaymentInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/fees.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    if (!(await mod.isFinanceStaff(ctx))) deny(ErrorCode.FORBIDDEN, context);
    try {
      return await mod.recordPayment(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

export const getStudentFees = createServerFn({ method: "GET" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => {
    const parsed = StudentFeesInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/fees.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    if (!(await mod.isFinanceStaff(ctx))) {
      const { data: own } = await context.supabase
        .from("students")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!own || own.id !== data.studentId) deny(ErrorCode.FORBIDDEN, context);
    }
    try {
      return await mod.studentFees(ctx, data.studentId);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });
