/**
 * CMS-backed public content.
 *
 * Public pages keep their hand-built layout and pull only their prose from
 * `cms_pages`, falling back to the bundled translations when a page has not
 * been authored yet. That way editors can change wording without a deploy and
 * an empty CMS never leaves a blank page.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useMediaByIds } from "@/lib/media";

export type CmsPage = {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  body_ar: string | null;
  body_en: string | null;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  featured_image_url: string | null;
  featured_media_id: string | null;
  published_at: string | null;
  sort_order: number;
  /** Versioned block document; validated by `@/lib/cms-blocks`. */
  blocks: unknown;
};

const COLUMNS =
  "id,slug,title_ar,title_en,body_ar,body_en,excerpt_ar,excerpt_en,featured_image_url,featured_media_id,published_at,sort_order,blocks";

/**
 * A CMS body counts as authored only when it contains at least one letter or
 * digit. Placeholder bodies such as "..." must not replace the bundled copy.
 */
function meaningful(value: string | null | undefined): string | null {
  if (!value) return null;
  return /[\p{L}\p{N}]/u.test(value) ? value : null;
}

/** One published page by slug (null when unpublished or absent). */
export function useCmsPage(slug: string) {
  const { i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");

  const query = useQuery({
    queryKey: ["cms-page", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select(COLUMNS)
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();
      if (error) throw error;
      return (data as CmsPage | null) ?? null;
    },
    staleTime: 60_000,
  });

  const page = query.data ?? null;
  return {
    page,
    isLoading: query.isLoading,
    /** Localised title with fallback to the other language. */
    title: page ? (isAr ? page.title_ar || page.title_en : page.title_en || page.title_ar) : null,
    body: page
      ? (meaningful(isAr ? page.body_ar : page.body_en) ??
        meaningful(isAr ? page.body_en : page.body_ar))
      : null,
    excerpt: page
      ? isAr
        ? page.excerpt_ar || page.excerpt_en
        : page.excerpt_en || page.excerpt_ar
      : null,
    blocks: page?.blocks ?? null,
    featuredMediaId: page?.featured_media_id ?? null,
    legacyCoverUrl: page?.featured_image_url ?? null,
  };
}

/** All published pages of a section, ordered for display. */
export function useCmsSection(prefix: string) {
  const { i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");

  const query = useQuery({
    queryKey: ["cms-section", prefix],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select(COLUMNS)
        .eq("is_published", true)
        .like("slug", `${prefix}%`)
        .order("sort_order")
        .order("published_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CmsPage[];
    },
    staleTime: 60_000,
  });

  return {
    pages: query.data ?? [],
    isLoading: query.isLoading,
    localise: (p: CmsPage) => ({
      title: isAr ? p.title_ar || p.title_en : p.title_en || p.title_ar,
      body: isAr ? p.body_ar || p.body_en : p.body_en || p.body_ar,
      excerpt: isAr ? p.excerpt_ar || p.excerpt_en : p.excerpt_en || p.excerpt_ar,
    }),
  };
}

/** Resolves a CMS cover without ever persisting its expiring signed URL. */
export function useCmsCover(
  page: Pick<CmsPage, "featured_media_id" | "featured_image_url"> | null | undefined,
) {
  const id = page?.featured_media_id ?? null;
  const { data = {} } = useMediaByIds(id ? [id] : []);
  const asset = id ? data[id] : undefined;
  return {
    url: asset?.url ?? page?.featured_image_url ?? null,
    altAr: asset?.alt_ar ?? "",
    altEn: asset?.alt_en ?? "",
  };
}
