/** Course overview server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

const Input = z.object({ courseId: z.string().uuid() });

export const getCourseOverview = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = Input.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { resolveCourseAccess, buildCourseOverview } = await import("@/lib/courses.server");
    const ctx = { supabase: context.supabase, userId: context.userId };
    const access = await resolveCourseAccess(ctx, data.courseId);
    if (!access.allowed) deny(ErrorCode.FORBIDDEN, context);
    const overview = await buildCourseOverview(ctx, data.courseId, access);
    if (!overview) throw new Error(ErrorCode.NOT_FOUND);
    return overview;
  });
