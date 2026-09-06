/** Profile data-change server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  CancelChangeRequestInput,
  CreateChangeRequestInput,
  DecideChangeRequestInput,
  ListChangeRequestsInput,
} from "@/lib/profile-changes.schemas";

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (message === "already_pending") throw new Error("already_pending");
  if (message === "already_decided") throw new Error("already_decided");
  if (message === "no_change") throw new Error("no_change");
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

type Mod = typeof import("@/lib/profile-changes.server");

export const listProfileChangeRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListChangeRequestsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listRequests"]>>> => {
    const mod = await import("@/lib/profile-changes.server");
    try {
      return await mod.listRequests({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const createProfileChangeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CreateChangeRequestInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["createRequest"]>>> => {
    const mod = await import("@/lib/profile-changes.server");
    try {
      return await mod.createRequest({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const cancelProfileChangeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(CancelChangeRequestInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["cancelRequest"]>>> => {
    const mod = await import("@/lib/profile-changes.server");
    try {
      return await mod.cancelRequest(
        { supabase: context.supabase, userId: context.userId },
        data.requestId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const decideProfileChangeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideChangeRequestInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["decideRequest"]>>> => {
    const mod = await import("@/lib/profile-changes.server");
    try {
      return await mod.decideRequest({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });
