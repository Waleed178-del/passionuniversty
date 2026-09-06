/** CMS block + media server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import { cmsBlockDocumentSchema } from "@/lib/cms-blocks";

const SaveBlocksInput = z.object({
  pageId: z.string().uuid(),
  document: cmsBlockDocumentSchema,
});

const PageIdInput = z.object({ pageId: z.string().uuid() });

const RegisterMediaInput = z.object({
  bucket_path: z.string().trim().min(3).max(500),
  mime_type: z.string().trim().max(120).optional().nullable(),
  bytes: z.number().int().nonnegative().optional().nullable(),
  alt_ar: z.string().trim().min(1).max(300),
  alt_en: z.string().trim().min(1).max(300),
  caption_ar: z.string().trim().max(500).optional().nullable(),
  caption_en: z.string().trim().max(500).optional().nullable(),
});

const UpdateMediaInput = z.object({
  id: z.string().uuid(),
  alt_ar: z.string().trim().min(1).max(300).optional(),
  alt_en: z.string().trim().min(1).max(300).optional(),
  caption_ar: z.string().trim().max(500).optional().nullable(),
  caption_en: z.string().trim().max(500).optional().nullable(),
});

const ListMediaInput = z.object({ limit: z.number().int().min(1).max(200).optional() });

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (message === "invalid_document") throw new Error(ErrorCode.INVALID_INPUT);
  if (message === "media_not_found") throw new Error("media_not_found");
  if (message === "media_missing_alt") throw new Error("media_missing_alt");
  fail(ErrorCode.INTERNAL, error);
}

export const saveCmsBlocks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveBlocksInput))
  .handler(
    async ({
      data,
      context,
    }): Promise<Awaited<ReturnType<(typeof import("@/lib/cms-blocks.server"))["saveBlocks"]>>> => {
      const mod = await import("@/lib/cms-blocks.server");
      try {
        return await mod.saveBlocks(
          { supabase: context.supabase, userId: context.userId },
          data.pageId,
          data.document,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const getCmsBlocks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(PageIdInput))
  .handler(
    async ({
      data,
      context,
    }): Promise<Awaited<ReturnType<(typeof import("@/lib/cms-blocks.server"))["readBlocks"]>>> => {
      const mod = await import("@/lib/cms-blocks.server");
      try {
        return await mod.readBlocks(
          { supabase: context.supabase, userId: context.userId },
          data.pageId,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const registerMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(RegisterMediaInput))
  .handler(
    async ({
      data,
      context,
    }): Promise<
      Awaited<ReturnType<(typeof import("@/lib/cms-blocks.server"))["registerMedia"]>>
    > => {
      const mod = await import("@/lib/cms-blocks.server");
      try {
        return await mod.registerMedia(
          { supabase: context.supabase, userId: context.userId },
          data,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const updateMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpdateMediaInput))
  .handler(
    async ({
      data,
      context,
    }): Promise<Awaited<ReturnType<(typeof import("@/lib/cms-blocks.server"))["updateMedia"]>>> => {
      const mod = await import("@/lib/cms-blocks.server");
      const { id, ...patch } = data;
      try {
        return await mod.updateMedia(
          { supabase: context.supabase, userId: context.userId },
          id,
          patch,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const listMediaAssets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListMediaInput))
  .handler(
    async ({
      data,
      context,
    }): Promise<Awaited<ReturnType<(typeof import("@/lib/cms-blocks.server"))["listMedia"]>>> => {
      const mod = await import("@/lib/cms-blocks.server");
      try {
        return await mod.listMedia(
          { supabase: context.supabase, userId: context.userId },
          data.limit ?? 60,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );
