/** Support-ticket server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  CreateTicketInput,
  ListTicketsInput,
  ReplyTicketInput,
  TicketThreadInput,
  UpdateTicketInput,
} from "@/lib/support.schemas";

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

type Mod = typeof import("@/lib/support.server");

export const listSupportTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListTicketsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listTickets"]>>> => {
    const mod = await import("@/lib/support.server");
    try {
      return await mod.listTickets({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const getSupportTicket = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(TicketThreadInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["getTicketThread"]>>> => {
    const mod = await import("@/lib/support.server");
    try {
      return await mod.getTicketThread(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const openSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CreateTicketInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["createTicket"]>>> => {
    const mod = await import("@/lib/support.server");
    try {
      return await mod.createTicket({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const replySupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ReplyTicketInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["replyToTicket"]>>> => {
    const mod = await import("@/lib/support.server");
    try {
      return await mod.replyToTicket({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const triageSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpdateTicketInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["updateTicket"]>>> => {
    const mod = await import("@/lib/support.server");
    try {
      return await mod.updateTicket({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });
