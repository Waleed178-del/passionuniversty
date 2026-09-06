/** Library server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import {
  CancelReservationInput,
  LendInput,
  RenewInput,
  ReportIncidentInput,
  ReserveInput,
  ReturnInput,
  SaveCopyInput,
  SaveTitleInput,
  SearchCatalogueInput,
} from "@/lib/library.schemas";

type Mod = typeof import("@/lib/library.server");

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

function ctxOf(context: any) {
  return {
    supabase: context.supabase,
    userId: context.userId,
    correlationId: correlationIdOf(context),
  };
}

export const searchCatalogue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SearchCatalogueInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["searchCatalogue"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.searchCatalogue(ctxOf(context), data);
  });

export const saveTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveTitleInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveTitle"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.saveTitle(ctxOf(context), data);
  });

export const saveCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveCopyInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveCopy"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.saveCopy(ctxOf(context), data);
  });

export const lendCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(LendInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["lendCopy"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.lendCopy(ctxOf(context), data);
  });

export const returnCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ReturnInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["returnCopy"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.returnCopy(ctxOf(context), data);
  });

export const renewLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RenewInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["renewLoan"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.renewLoan(ctxOf(context), data);
  });

export const reportIncident = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ReportIncidentInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["reportIncident"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.reportIncident(ctxOf(context), data);
  });

export const reserveTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ReserveInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["reserveTitle"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.reserveTitle(ctxOf(context), data);
  });

export const cancelReservation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CancelReservationInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["cancelReservation"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.cancelReservation(ctxOf(context), data);
  });

export const myLibrary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myLibrary"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.myLibrary(ctxOf(context));
  });

export const deskOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["deskOverview"]>>> => {
    const mod = await import("@/lib/library.server");
    return mod.deskOverview(ctxOf(context));
  });
