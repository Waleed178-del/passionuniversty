import { CardSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Newspaper } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { supabase } from "@/integrations/supabase/client";
import i18n from "@/i18n/config";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { useMediaByIds } from "@/lib/media";

export const Route = createFileRoute("/news")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: NewsPage,
  head: () => ({
    meta: [
      { title: "News — PIU Syria & Gulf" },
      {
        name: "description",
        content: "Latest announcements and activities from PIU Syria & Gulf.",
      },
      { property: "og:title", content: "News — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "University announcements, ministerial meetings, and admission cycles.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function NewsPage() {
  const { t } = useTranslation();
  const isAr = i18n.language.startsWith("ar");

  const { data, isLoading } = useQuery({
    queryKey: ["public-news"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select(
          "id, slug, title_ar, title_en, body_ar, body_en, featured_image_url, featured_media_id, published_at",
        )
        .eq("is_published", true)
        .like("slug", "news-%")
        .order("slug", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const mediaIds =
    data?.flatMap((post) => (post.featured_media_id ? [post.featured_media_id] : [])) ?? [];
  const { data: coverMedia = {} } = useMediaByIds(mediaIds);

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.nav.news")}
        title={t("piu.news.title")}
        subtitle={t("piu.news.sub")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-4xl space-y-6 px-6">
          {isLoading && <CardSkeleton count={3} />}
          {!isLoading && data && data.length === 0 && <p className="text-center text-ink/80">—</p>}
          {data?.map((post) => {
            const cover = post.featured_media_id
              ? coverMedia[post.featured_media_id]?.url
              : post.featured_image_url;
            const asset = post.featured_media_id ? coverMedia[post.featured_media_id] : undefined;
            return (
              <article
                key={post.id}
                className="overflow-hidden rounded-2xl bg-surface ring-1 ring-black/5"
              >
                {cover ? (
                  <img
                    src={cover}
                    alt={
                      asset
                        ? isAr
                          ? asset.alt_ar || asset.alt_en
                          : asset.alt_en || asset.alt_ar
                        : isAr
                          ? post.title_ar
                          : post.title_en
                    }
                    className="max-h-[640px] w-full bg-paper object-contain"
                    loading="lazy"
                  />
                ) : null}
                <div className="p-8">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand text-white">
                      <Newspaper className="h-5 w-5" />
                    </div>
                    {post.published_at ? (
                      <time className="text-sm text-ink/80" dateTime={post.published_at}>
                        {new Intl.DateTimeFormat(isAr ? "ar-SY" : "en-GB", {
                          dateStyle: "long",
                        }).format(new Date(post.published_at))}
                      </time>
                    ) : null}
                  </div>
                  <h2 className="text-xl font-bold leading-tight md:text-2xl">
                    {isAr ? post.title_ar : post.title_en}
                  </h2>
                  <RichText
                    className="mt-4 leading-relaxed text-ink"
                    value={isAr ? post.body_ar : post.body_en}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </PublicShell>
  );
}
