/** Student record server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

const Input = z.object({ studentId: z.string().uuid() });

export const getStudentRecord = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = Input.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { resolveAccess, buildStudentRecord } = await import("@/lib/student-record.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    const access = await resolveAccess(ctx, data.studentId);
    if (!access.allowed) deny(ErrorCode.FORBIDDEN, context);
    const record = await buildStudentRecord(ctx, data.studentId, access.canEdit);
    if (!record) throw new Error(ErrorCode.NOT_FOUND);
    return record;
  });

export const getMyStudentId = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ studentId: string | null }> => {
    const { data } = await context.supabase
      .from("students")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { studentId: data?.id ?? null };
  });
