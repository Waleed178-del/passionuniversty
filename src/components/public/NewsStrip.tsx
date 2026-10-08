import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFormatDate } from "@/lib/format-date";
import { useAutoCycle } from "@/hooks/useAutoCycle";
import { useMediaByIds } from "@/lib/media";

/**
 * Homepage editorial news grid — the newest published `news-*` CMS page is
 * featured large, the next two stack beside it. Renders nothing when there
 * are no posts so the landing page never shows an empty shell.
 */

type NewsPost = {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  body_ar: string | null;
  body_en: string | null;
  featured_image_url: string | null;
  featured_media_id: string | null;
  published_at: string | null;
};

function toSnippet(value: string, max = 160): string {
  const plain = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}

export function NewsStrip() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const formatDate = useFormatDate();

  const { data } = useQuery({
    queryKey: ["public-news-strip"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select(
          "id, slug, title_ar, title_en, excerpt_ar, excerpt_en, body_ar, body_en, featured_image_url, featured_media_id, published_at",
        )
        .eq("is_published", true)
        .like("slug", "news-%")
        .order("slug", { ascending: false })
        .limit(3);
      if (error) throw error;
      return (data ?? []) as NewsPost[];
    },
  });

  const posts = data ?? [];
  const mediaIds = posts.flatMap((post) =>
    post.featured_media_id ? [post.featured_media_id] : [],
  );
  const { data: coverMedia = {} } = useMediaByIds(mediaIds);
  const { index, go, pauseProps } = useAutoCycle(posts.length, 8000);
  if (posts.length === 0) return null;

  // Clockwise: each step the next post becomes featured, the old one joins the queue.
  const order = posts.map((_, i) => posts[(i + index) % posts.length]);
  const [featured, ...rest] = order;
  const localize = (post: NewsPost) => {
    const title = isAr ? post.title_ar : post.title_en;
    const excerptSource =
      (isAr ? post.excerpt_ar : post.excerpt_en) ?? (isAr ? post.body_ar : post.body_en) ?? "";
    return { title, excerpt: toSnippet(excerptSource, post === featured ? 220 : 120) };
  };
  const f = localize(featured);

  return (
    <section aria-labelledby="home-news-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
              {t("landing.newsEyebrow")}
            </div>
            <h2 id="home-news-heading" className="site-h2 text-brand-ink">
              {t("landing.newsTitle")}
            </h2>
            <p className="site-body-lg mt-3 text-ink">{t("landing.newsSub")}</p>
          </div>
          <Link
            to="/news"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink underline-offset-4 hover:underline"
          >
            {t("landing.newsAll")}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>

        <div {...pauseProps} className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <NewsCard
            post={featured}
            imageUrl={
              featured.featured_media_id
                ? (coverMedia[featured.featured_media_id]?.url ?? featured.featured_image_url)
                : featured.featured_image_url
            }
            big
            title={f.title}
            excerpt={f.excerpt}
            date={featured.published_at ? formatDate(featured.published_at) : null}
            label={t("newsGrid.featured")}
            more={t("landing.newsReadMore")}
          />
          <div className="flex flex-col gap-6 lg:col-span-2">
            {rest.map((post) => {
              const p = localize(post);
              const postIndex = posts.findIndex((candidate) => candidate.id === post.id);
              return (
                <NewsCard
                  key={post.id}
                  post={post}
                  imageUrl={
                    post.featured_media_id
                      ? (coverMedia[post.featured_media_id]?.url ?? post.featured_image_url)
                      : post.featured_image_url
                  }
                  title={p.title}
                  excerpt={p.excerpt}
                  date={post.published_at ? formatDate(post.published_at) : null}
                  more={t("landing.newsReadMore")}
                  onFeature={() => go(postIndex)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function NewsCard({
  post,
  big,
  title,
  excerpt,
  date,
  label,
  more,
  imageUrl,
  onFeature,
}: {
  post: NewsPost;
  big?: boolean;
  title: string;
  excerpt: string;
  date: string | null;
  label?: string;
  more: string;
  imageUrl: string | null;
  /** When set, the card promotes this post to the featured slot instead of navigating. */
  onFeature?: () => void;
}) {
  const className =
    "group relative flex flex-col justify-end overflow-hidden rounded-2xl bg-brand text-start text-white shadow-[var(--shadow-brand-md)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 " +
    (big ? "min-h-[440px] p-8 lg:col-span-3" : "min-h-[208px] flex-1 p-6");
  const body = (
    <>
      {imageUrl ? (
        <img
          key={post.id}
          src={imageUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full animate-fade-in object-cover transition-transform duration-700 group-hover:scale-105"
        />
      ) : (
        <span
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,var(--brand-deep),transparent_60%),repeating-linear-gradient(135deg,transparent_0_18px,color-mix(in_oklab,var(--paper)_6%,transparent)_18px_19px)]"
        />
      )}
      <span
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-brand via-brand/75 to-brand/10"
      />
      <div key={post.id} className="relative animate-fade-in">
        <div className="flex min-h-6 items-center justify-between gap-3">
          {label ? (
            <span className="rounded-full border border-white/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]">
              {label}
            </span>
          ) : null}
          {date ? (
            <time className="text-xs text-white/85" dateTime={post.published_at ?? undefined}>
              {date}
            </time>
          ) : null}
        </div>
        <h3
          className={
            big
              ? "mt-5 line-clamp-3 text-2xl font-bold leading-snug md:text-3xl"
              : "mt-3 line-clamp-2 text-lg font-bold leading-snug"
          }
        >
          {title}
        </h3>
        {excerpt && big ? (
          <p className="mt-3 line-clamp-3 text-base leading-7 text-white/85">{excerpt}</p>
        ) : null}
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-crimson-soft group-hover:underline">
          {more}
          <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
        </span>
      </div>
    </>
  );
  return onFeature ? (
    <button type="button" onClick={onFeature} aria-label={title} className={className}>
      {body}
    </button>
  ) : (
    <Link to="/news" className={className}>
      {body}
    </Link>
  );
}
