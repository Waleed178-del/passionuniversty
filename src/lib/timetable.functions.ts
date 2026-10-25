/** Rooms & timetable server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  BuildingIdInput,
  RoomIdInput,
  ScheduleIdInput,
  TermIdInput,
  TimetableInput,
  UpsertBuildingInput,
  UpsertRoomInput,
  UpsertScheduleInput,
  CreateOfferingInput,
} from "@/lib/timetable.schemas";

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (message === "room_in_use") throw new Error("ROOM_IN_USE");
  if (message === "duplicate_section") throw new Error("DUPLICATE_SECTION");
  if (message === "invalid_time_range") throw new Error(ErrorCode.INVALID_INPUT);
  if (message === "schedule_conflict") {
    const conflicts = (error as Error & { conflicts?: unknown }).conflicts;
    throw new Error(`SCHEDULE_CONFLICT:${JSON.stringify(conflicts ?? [])}`);
  }
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

export const listBuildings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.listBuildings({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveBuilding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertBuildingInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.upsertBuilding({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const listRooms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = BuildingIdInput.partial().safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.listRooms(
        { supabase: context.supabase, userId: context.userId },
        data?.buildingId ?? null,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertRoomInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.upsertRoom({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const removeRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RoomIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.deleteRoom(
        { supabase: context.supabase, userId: context.userId },
        data.roomId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getTermOfferings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(TermIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.termOfferings(
        { supabase: context.supabase, userId: context.userId },
        data.termId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const createTermOffering = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CreateOfferingInput))
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.createOffering({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const getTimetable = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(TimetableInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.timetable(
        { supabase: context.supabase, userId: context.userId },
        data.termId,
        {
          roomId: data.roomId ?? null,
          buildingId: data.buildingId ?? null,
        },
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getMyTimetable = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(TermIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.myTimetable(
        { supabase: context.supabase, userId: context.userId },
        data.termId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const previewScheduleSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertScheduleInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.previewSchedule(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertScheduleInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.upsertSchedule({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const removeSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ScheduleIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.deleteSchedule(
        { supabase: context.supabase, userId: context.userId },
        data.scheduleId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getRoomUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(TermIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/timetable.server");
    try {
      return await mod.roomUsageReport(
        { supabase: context.supabase, userId: context.userId },
        data.termId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });
