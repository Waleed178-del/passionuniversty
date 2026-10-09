import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

type Ctx = { supabase: any; userId: string };

const STAFF = ["staff", "registrar", "super_admin", "dean", "department_head"];

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

async function assertStudentAccess(ctx: Ctx, studentId: string) {
  const roles = await rolesOf(ctx);
  if (roles.some((r) => STAFF.includes(r))) return;
  const { data: own } = await ctx.supabase
    .from("students")
    .select("id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (!own || own.id !== studentId) deny(ErrorCode.FORBIDDEN, ctx);
}

const TranscriptInput = z.object({
  studentId: z.string().uuid(),
  transcriptId: z.string().uuid().optional(),
});

/** Transcript PDF. Students may download their own; staff any student's. */
export const transcriptPdfDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = TranscriptInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await assertStudentAccess(ctx, data.studentId);
    const mod = await import("@/lib/pdf-docs.server");
    try {
      return await mod.transcriptPdf(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

const InvoiceInput = z.object({ invoiceId: z.string().uuid() });

/** Invoice PDF. Row visibility is enforced by the invoice policies via RLS. */
export const invoicePdfDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = InvoiceInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const mod = await import("@/lib/pdf-docs.server");
    try {
      return await mod.invoicePdf(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

const ReceiptInput = z.object({ receiptId: z.string().uuid() });

/** Receipt PDF. Row visibility is enforced by the receipt policies via RLS. */
export const receiptPdfDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ReceiptInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const mod = await import("@/lib/pdf-docs.server");
    try {
      return await mod.receiptPdf(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });

const RosterInput = z.object({ sessionId: z.string().uuid() });

/** Class roster PDF for the session's instructor or academic staff. */
export const rosterPdfDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = RosterInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const mod = await import("@/lib/pdf-docs.server");
    try {
      return await mod.rosterPdf(ctx, data);
    } catch (error) {
      if (error instanceof Error && error.message === "forbidden")
        deny(ErrorCode.FORBIDDEN, context);
      fail(ErrorCode.INTERNAL, error);
    }
  });

const EmailDocInput = z.object({
  kind: z.enum(["invoice", "receipt"]),
  id: z.string().uuid(),
});

/**
 * Emails the invoice or receipt PDF to the student. Finance staff only: sending
 * a document is an outbound action on the student's behalf, not a self-service read.
 */
export const emailFeeDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = EmailDocInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const roles = await rolesOf(ctx);
    if (!roles.some((r) => STAFF.includes(r))) deny(ErrorCode.FORBIDDEN, context);
    const mod = await import("@/lib/fee-docs.server");
    try {
      return await mod.emailFeeDocument(ctx, data);
    } catch (error) {
      fail(ErrorCode.INTERNAL, error);
    }
  });
