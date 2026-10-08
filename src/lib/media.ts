/**
 * Media asset access for the browser.
 *
 * `media` is a private bucket, so display URLs are signed. Anonymous visitors
 * can sign a `cms/` object only when the asset is referenced by a published
 * CMS page (block media or featured image) — the path prefix alone is not
 * enough.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MEDIA_BUCKET, parseStorageRef, resolveFileUrl } from "@/lib/storage";

export type MediaAsset = {
  id: string;
  bucket_path: string;
  alt_ar: string;
  alt_en: string;
  caption_ar: string | null;
  caption_en: string | null;
  mime_type: string | null;
  bytes: number | null;
  created_at: string;
};

export const CMS_MEDIA_FOLDER = "cms";

const COLUMNS = "id,bucket_path,alt_ar,alt_en,caption_ar,caption_en,mime_type,bytes,created_at";

async function signAsset(asset: MediaAsset): Promise<MediaAsset & { url: string | null }> {
  const ref = parseStorageRef(asset.bucket_path);
  if (ref) return { ...asset, url: await resolveFileUrl(asset.bucket_path) };
  const { data } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(asset.bucket_path, 60 * 60);
  return { ...asset, url: data?.signedUrl ?? null };
}

/** The whole library, newest first. Used by the block editor's media picker. */
export function useMediaLibrary(enabled = true) {
  return useQuery({
    queryKey: ["media-assets"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("media_assets")
        .select(COLUMNS)
        .order("created_at", { ascending: false })
        .limit(120);
      if (error) throw error;
      return Promise.all(((data ?? []) as MediaAsset[]).map(signAsset));
    },
    staleTime: 30_000,
  });
}

/** Only the assets a block document references, keyed by id. */
export function useMediaByIds(ids: string[]) {
  const uniqueIds = Array.from(new Set(ids));
  const key = [...uniqueIds].sort().join(",");
  return useQuery({
    queryKey: ["media-assets", "by-ids", key],
    enabled: uniqueIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("media_assets")
        .select(COLUMNS)
        .in("id", uniqueIds);
      if (error) throw error;
      const signed = await Promise.all(((data ?? []) as MediaAsset[]).map(signAsset));
      return Object.fromEntries(signed.map((a) => [a.id, a]));
    },
    staleTime: 5 * 60_000,
  });
}
