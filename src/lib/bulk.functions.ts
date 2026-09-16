/**
 * Bulk import/export server functions — thin wrappers over
 * `@/lib/bulk.server`. Validation of the envelope happens here; every row is
 * re-validated server-side inside the commit functions.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import {
  commitApplications,
  commitCourses,
  commitEnrollments,
  commitStudents,
  courseGradebook,
  courseRoster,
  exportTargets,
} from "@/lib/bulk.server";

type Ctx = { supabase: any; userId: string };

const RowsInput = z.object({ rows: z.array(z.unknown()).min(1).max(500) });

export const bulkImportStudents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = RowsInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return commitStudents(context as unknown as Ctx, data.rows);
  });

export const bulkImportCourses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = RowsInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return commitCourses(context as unknown as Ctx, data.rows);
  });

export const bulkImportEnrollments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = RowsInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return commitEnrollments(context as unknown as Ctx, data.rows);
  });

export const bulkImportApplications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = RowsInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return commitApplications(context as unknown as Ctx, data.rows);
  });

const ExportInput = z.object({ courseId: z.string().uuid(), termId: z.string().uuid() });

export const bulkCourseRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ExportInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return courseRoster(context as unknown as Ctx, data.courseId, data.termId);
  });

export const bulkCourseGradebook = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ExportInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    return courseGradebook(context as unknown as Ctx, data.courseId, data.termId);
  });

export const bulkExportTargets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return exportTargets(context as unknown as Ctx);
  });
