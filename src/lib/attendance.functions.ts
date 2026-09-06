/** Attendance server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  CourseAttendanceReportInput,
  CreateSessionInput,
  OfferingSessionsInput,
  SaveRollCallInput,
  SessionIdInput,
  StudentAttendanceInput,
} from "@/lib/attendance.schemas";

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

export const listMarkableOfferings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.markableOfferings({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });

export const getOfferingSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(OfferingSessionsInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.offeringSessions(
        { supabase: context.supabase, userId: context.userId },
        data.offeringId,
        data.page,
        data.limit,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const createClassSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CreateSessionInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.createSession({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const toggleSessionCancelled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SessionIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.cancelSession(
        { supabase: context.supabase, userId: context.userId },
        data.sessionId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getRollCallSheet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SessionIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.rollCallSheet(
        { supabase: context.supabase, userId: context.userId },
        data.sessionId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveRollCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveRollCallInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.saveRollCall({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const getOfferingAttendanceReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CourseAttendanceReportInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    try {
      return await mod.offeringReport(
        { supabase: context.supabase, userId: context.userId },
        data.offeringId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getStudentAttendance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(StudentAttendanceInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/attendance.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    let studentId = data.studentId ?? null;
    if (studentId) {
      if (!(await mod.isStaff(ctx))) {
        const { data: own } = await context.supabase
          .from("students")
          .select("id")
          .eq("user_id", context.userId)
          .maybeSingle();
        if (!own || own.id !== studentId) deny(ErrorCode.FORBIDDEN, context);
      }
    } else {
      const { data: own } = await context.supabase
        .from("students")
        .select("id")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!own) throw new Error(ErrorCode.NOT_FOUND);
      studentId = own.id;
    }
    try {
      return await mod.studentAttendance(ctx, studentId);
    } catch (error) {
      mapError(error, context);
    }
  });
