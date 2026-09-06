/** Student ID card server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  BulkCardsInput,
  CardPdfInput,
  IssueCardInput,
  ListCardsInput,
  RevokeCardInput,
} from "@/lib/id-cards.schemas";

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

type Mod = typeof import("@/lib/id-cards.server");

export const listStudentIdCards = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListCardsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listCards"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.listCards({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const getMyIdCard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myCard"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.myCard({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });

export const issueStudentIdCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(IssueCardInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["issueCard"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.issueCard({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const revokeStudentIdCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RevokeCardInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["revokeCard"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.revokeCard({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const studentIdCardPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CardPdfInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["cardPdf"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.cardPdf({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const bulkStudentIdCardsPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(BulkCardsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["bulkCardsPdf"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.bulkCardsPdf({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const listIdCardPrintJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["listPrintJobs"]>>> => {
    const mod = await import("@/lib/id-cards.server");
    try {
      return await mod.listPrintJobs({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });
