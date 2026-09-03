/** Office-hours server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  BookSlotInput,
  CancelBookingInput,
  IdInput,
  ListSlotsInput,
  SaveSlotInput,
  SaveTemplateInput,
} from "@/lib/office-hours.schemas";

/** Booking refusals are user-facing states, not internal errors: keep the code. */
const PASSTHROUGH = new Set([
  "slot_taken",
  "slot_unavailable",
  "cancel_window_closed",
  "forbidden",
  "not_found",
]);

function mapError(error: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (PASSTHROUGH.has(message)) throw new Error(message);
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

type Mod = typeof import("@/lib/office-hours.server");

export const listOfficeHourSlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListSlotsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listSlots"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.listSlots({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error);
    }
  });

export const listOfficeHourTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["listTemplates"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.listTemplates({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error);
    }
  });

export const listMyOfficeHourBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myBookings"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.myBookings({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error);
    }
  });

export const listOfficeHourHosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["bookableHosts"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.bookableHosts({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error);
    }
  });

export const saveOfficeHourTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveTemplateInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveTemplate"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.saveTemplate(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      mapError(error);
    }
  });

export const deleteOfficeHourTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(IdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["deleteTemplate"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.deleteTemplate(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data.id,
      );
    } catch (error) {
      mapError(error);
    }
  });

export const saveOfficeHourSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveSlotInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveSlot"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.saveSlot(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      mapError(error);
    }
  });

export const deleteOfficeHourSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(IdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["deleteSlot"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.deleteSlot(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data.id,
      );
    } catch (error) {
      mapError(error);
    }
  });

export const bookOfficeHourSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(BookSlotInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["bookSlot"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.bookSlot(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      mapError(error);
    }
  });

export const cancelOfficeHourBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CancelBookingInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["cancelBooking"]>>> => {
    const mod = await import("@/lib/office-hours.server");
    try {
      return await mod.cancelBooking(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      mapError(error);
    }
  });
