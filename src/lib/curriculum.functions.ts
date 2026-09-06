/** Curriculum server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  AddPrereqItemInput,
  CourseIdInput,
  DegreeAuditInput,
  EligibilityInput,
  EnrollInput,
  GroupIdInput,
  ItemIdInput,
  ProgramIdInput,
  RequirementIdInput,
  UpsertPrereqGroupInput,
  UpsertRequirementInput,
} from "@/lib/curriculum.schemas";

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (message === "prerequisites_not_met") {
    const missing = (error as Error & { missing?: string[] }).missing ?? [];
    throw new Error(`prerequisites_not_met:${missing.join(", ")}`);
  }
  if (message.startsWith("PREREQUISITES_NOT_MET")) {
    throw new Error(`prerequisites_not_met:${message.split(":").slice(1).join(":").trim()}`);
  }
  // The database refuses the insert once every section for the term is full.
  if (message.includes("SECTION_FULL")) throw new Error("section_full");

  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

export const getProgramRequirements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ProgramIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.programRequirements(
        { supabase: context.supabase, userId: context.userId },
        data.programId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveProgramRequirement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertRequirementInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.upsertRequirement(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const removeProgramRequirement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RequirementIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.deleteRequirement(
        { supabase: context.supabase, userId: context.userId },
        data.requirementId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getCoursePrerequisites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CourseIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.coursePrereqGroups(
        { supabase: context.supabase, userId: context.userId },
        data.courseId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const savePrerequisiteGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertPrereqGroupInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.upsertPrereqGroup(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const removePrerequisiteGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(GroupIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.deletePrereqGroup(
        { supabase: context.supabase, userId: context.userId },
        data.groupId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const addPrerequisiteItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AddPrereqItemInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.addPrereqItem({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const removePrerequisiteItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ItemIdInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.deletePrereqItem(
        { supabase: context.supabase, userId: context.userId },
        data.itemId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getDegreeAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DegreeAuditInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.degreeAudit(
        { supabase: context.supabase, userId: context.userId },
        data.studentId ?? null,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getEnrollmentEligibility = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(EligibilityInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.checkEligibility(
        { supabase: context.supabase, userId: context.userId },
        data.studentId,
        data.courseId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const enrollWithPrerequisiteCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(EnrollInput))
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/curriculum.server");
    try {
      return await mod.enrollStudent({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });
