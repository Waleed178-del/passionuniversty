/** Announcement server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  AnnouncementIdInput,
  ListAnnouncementsInput,
  ReplyAnnouncementInput,
  SaveAnnouncementInput,
} from "@/lib/announcements.schemas";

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

type Mod = typeof import("@/lib/announcements.server");

export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListAnnouncementsInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["listAnnouncements"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.listAnnouncements(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const announcementCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["authorableCourses"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.authorableCourses({ supabase: context.supabase, userId: context.userId });
    } catch (error) {
      mapError(error, context);
    }
  });

export const saveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveAnnouncementInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveAnnouncement"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.saveAnnouncement(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AnnouncementIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["deleteAnnouncement"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.deleteAnnouncement(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data.id,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const replyToAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ReplyAnnouncementInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["replyToAnnouncement"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.replyToAnnouncement(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data.id,
        data.body,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const announcementThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AnnouncementIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["announcementThreads"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.announcementThreads(
        { supabase: context.supabase, userId: context.userId },
        data.id,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const myAnnouncementThread = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AnnouncementIdInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["myAnnouncementThread"]>>> => {
    const mod = await import("@/lib/announcements.server");
    try {
      return await mod.myAnnouncementThread(
        { supabase: context.supabase, userId: context.userId },
        data.id,
      );
    } catch (error) {
      mapError(error, context);
    }
  });
