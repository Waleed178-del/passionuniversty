/**
 * CMS block + media server logic.
 *
 * Authority lives here: the caller's editor role is re-checked against
 * `user_roles`, the block document is re-parsed with the shared Zod schema, and
 * rich text is sanitized before it is persisted. Media rows are inserted with
 * `uploaded_by` taken from the session, never from the client payload.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { cmsBlockDocumentSchema, type CmsBlockDocument } from "@/lib/cms-blocks";
import { sanitizeRichText } from "@/lib/sanitize";
import type { Database } from "@/integrations/supabase/types";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

const EDITOR_ROLES = ["staff", "super_admin"];

async function requireEditor(ctx: Ctx) {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  const roles = (data ?? []).map((r) => r.role as string);
  if (!EDITOR_ROLES.some((r) => roles.includes(r))) throw new Error("forbidden");
}

/** Sanitizes every body field so stored blocks can never carry markup. */
function sanitizeDocument(doc: CmsBlockDocument): CmsBlockDocument {
  return {
    version: doc.version,
    blocks: doc.blocks.map((b) =>
      b.type === "rich_text"
        ? { ...b, body_ar: sanitizeRichText(b.body_ar), body_en: sanitizeRichText(b.body_en) }
        : b,
    ),
  };
}

export async function saveBlocks(ctx: Ctx, pageId: string, document: unknown) {
  await requireEditor(ctx);

  const parsed = cmsBlockDocumentSchema.safeParse(document);
  if (!parsed.success) throw new Error("invalid_document");

  const blocks = sanitizeDocument(parsed.data);

  const { data, error } = await ctx.supabase
    .from("cms_pages")
    .update({ blocks: blocks as never })
    .eq("id", pageId)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.message?.includes("MEDIA_ASSET_NOT_FOUND")) throw new Error("media_not_found");
    if (error.message?.includes("MEDIA_ASSET_MISSING_ALT")) throw new Error("media_missing_alt");
    throw error;
  }
  if (!data) throw new Error("not_found");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: ctx.userId,
    action: "cms.blocks.save",
    entity: "cms_pages",
    entity_id: pageId,
    metadata: { count: blocks.blocks.length } as never,
  });

  return { id: pageId, blocks };
}

export async function readBlocks(ctx: Ctx, pageId: string) {
  const { data, error } = await ctx.supabase
    .from("cms_pages")
    .select("id,blocks")
    .eq("id", pageId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

export type MediaAssetInput = {
  bucket_path: string;
  mime_type?: string | null;
  bytes?: number | null;
  alt_ar: string;
  alt_en: string;
  caption_ar?: string | null;
  caption_en?: string | null;
};

/** Registers an uploaded object as a media asset. Alt text is mandatory. */
export async function registerMedia(ctx: Ctx, input: MediaAssetInput) {
  await requireEditor(ctx);

  const { data, error } = await ctx.supabase
    .from("media_assets")
    .insert({
      bucket_path: input.bucket_path,
      mime_type: input.mime_type ?? null,
      bytes: input.bytes ?? null,
      alt_ar: input.alt_ar,
      alt_en: input.alt_en,
      caption_ar: input.caption_ar || null,
      caption_en: input.caption_en || null,
      uploaded_by: ctx.userId,
    })
    .select("id,bucket_path,alt_ar,alt_en,caption_ar,caption_en,mime_type,bytes,created_at")
    .single();

  if (error) throw error;
  return data;
}

export async function updateMedia(
  ctx: Ctx,
  id: string,
  patch: Partial<Pick<MediaAssetInput, "alt_ar" | "alt_en" | "caption_ar" | "caption_en">>,
) {
  await requireEditor(ctx);
  const { data, error } = await ctx.supabase
    .from("media_assets")
    .update(patch)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

export async function listMedia(ctx: Ctx, limit = 60) {
  const { data, error } = await ctx.supabase
    .from("media_assets")
    .select("id,bucket_path,alt_ar,alt_en,caption_ar,caption_en,mime_type,bytes,created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
