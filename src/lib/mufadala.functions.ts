/** Course selection ("Mufadala") server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  DecideSubmissionInput,
  ListSubmissionsInput,
  RoundIdInput,
  SavePreferencesInput,
  SetRoundStatusInput,
  UpsertRoundInput,
} from "@/lib/mufadala.schemas";
import { z } from "zod";

const PASS_THROUGH = new Set([
  "already_submitted",
  "round_closed",
  "round_busy",
  "round_not_closed",
  "illegal_transition",
  "too_few",
  "too_many",
  "duplicate",
  "invalid_bounds",
]);

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (PASS_THROUGH.has(message)) throw new Error(message);
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

const MyRoundInput = z.object({ roundId: z.string().uuid().optional() });

type Mod = typeof import("@/lib/mufadala.server");

export const listPreferenceRounds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["listRounds"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.listRounds({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });

export const upsertPreferenceRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpsertRoundInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["upsertRound"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.upsertRound({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const setPreferenceRoundStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SetRoundStatusInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["setRoundStatus"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.setRoundStatus({ supabase: context.supabase, userId: context.userId }, data);
    } catch (error) {
      mapError(error, context);
    }
  });

export const myPreferenceRound = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(MyRoundInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["myRoundView"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.myRoundView(
        { supabase: context.supabase, userId: context.userId },
        data.roundId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const savePreferenceList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SavePreferencesInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["savePreferences"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.savePreferences(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const submitPreferenceList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RoundIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["submitPreferences"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.submitPreferences(
        { supabase: context.supabase, userId: context.userId },
        data.roundId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const withdrawPreferenceList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RoundIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["withdrawPreferences"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.withdrawPreferences(
        { supabase: context.supabase, userId: context.userId },
        data.roundId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const listPreferenceSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListSubmissionsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listSubmissions"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.listSubmissions(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const decidePreferenceSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideSubmissionInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["decideSubmission"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.decideSubmission(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const allocatePreferenceRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RoundIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["allocateRound"]>>> => {
    const mod = await import("@/lib/mufadala.server");
    try {
      return await mod.allocateRound(
        { supabase: context.supabase, userId: context.userId },
        data.roundId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });
