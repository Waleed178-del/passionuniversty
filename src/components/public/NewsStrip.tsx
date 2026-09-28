import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Newspaper } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFormatDate } from "@/lib/format-date";
import { DualToneIcon } from "@/components/public/DualToneIcon";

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
          "id, slug, title_ar, title_en, excerpt_ar, excerpt_en, body_ar, body_en, featured_image_url, published_at",
        )
        .eq("is_published", true)
        .like("slug", "news-%")
        .order("slug", { ascending: false })
        .limit(3);
      if (error) throw error;
      return (data ?? []) as NewsPost[];
    },
  });

  if (!data || data.length === 0) return null;

  const [featured, ...rest] = data;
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

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Link
            to="/news"
            className="group relative flex min-h-[420px] flex-col justify-between overflow-hidden rounded-2xl bg-brand p-8 text-white shadow-[var(--shadow-brand-md)] transition hover:bg-brand-deep lg:col-span-3"
          >
            {featured.featured_image_url ? (
              <>
                <img
                  src={featured.featured_image_url}
                  alt={f.title}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-brand via-brand/80 to-brand/20" aria-hidden />
              </>
            ) : null}
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full border border-white/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]">
                  {t("newsGrid.featured")}
                </span>
                {featured.published_at ? (
                  <time className="text-xs text-white/80" dateTime={featured.published_at}>
                    {formatDate(featured.published_at)}
                  </time>
                ) : null}
              </div>
              <h3 className="mt-6 text-2xl font-bold leading-snug md:text-3xl">{f.title}</h3>
              {f.excerpt ? <p className="mt-4 text-base leading-7 text-white/85">{f.excerpt}</p> : null}
            </div>
            <span className="relative mt-6 inline-flex items-center gap-1 text-sm font-semibold text-crimson-soft group-hover:underline">
              {t("landing.newsReadMore")}
              <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
            </span>
          </Link>

          <div className="flex flex-col gap-6 lg:col-span-2">
            {rest.map((post) => {
              const p = localize(post);
              return (
                <Link
                  key={post.id}
                  to="/news"
                  className="card-lift group flex flex-1 items-start gap-4 rounded-2xl border border-line bg-paper p-6"
                >
                  <DualToneIcon icon={Newspaper} />
                  <div className="min-w-0">
                    {post.published_at ? (
                      <time className="text-xs text-ink/80" dateTime={post.published_at}>
                        {formatDate(post.published_at)}
                      </time>
                    ) : null}
                    <h3 className="mt-1 text-lg font-bold leading-snug text-brand-ink">{p.title}</h3>
                    {p.excerpt ? (
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink">{p.excerpt}</p>
                    ) : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
