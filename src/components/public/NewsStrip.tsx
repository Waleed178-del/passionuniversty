import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Newspaper } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFormatDate } from "@/lib/format-date";

/**
 * Homepage "latest news" strip — shows the three most recent published
 * cms_pages news posts (slug `news-*`). Renders nothing when there are no
 * posts so the landing page never shows an empty shell.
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
          "id, slug, title_ar, title_en, excerpt_ar, excerpt_en, body_ar, body_en, published_at",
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

  return (
    <section
      aria-labelledby="home-news-heading"
      className="bg-white py-20 text-[#0b1226] md:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#003366]">
              {t("landing.newsEyebrow")}
            </div>
            <h2 id="home-news-heading" className="text-3xl font-bold md:text-4xl">
              {t("landing.newsTitle")}
            </h2>
            <p className="mt-3 text-base text-[#0b1226]/70">{t("landing.newsSub")}</p>
          </div>
          <Link
            to="/news"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#003366] underline-offset-4 hover:text-[#0b1226] hover:underline"
          >
            {t("landing.newsAll")} <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {data.map((post) => {
            const title = isAr ? post.title_ar : post.title_en;
            const excerptSource =
              (isAr ? post.excerpt_ar : post.excerpt_en) ??
              (isAr ? post.body_ar : post.body_en) ??
              "";
            const excerpt = toSnippet(excerptSource);
            return (
              <Link
                key={post.id}
                to="/news"
                className="group flex flex-col rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5 transition hover:shadow-lg"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#003366] text-white">
                    <Newspaper className="h-5 w-5" />
                  </div>
                  {post.published_at ? (
                    <time className="text-xs text-[#0b1226]/50" dateTime={post.published_at}>
                      {formatDate(post.published_at)}
                    </time>
                  ) : null}
                </div>
                <h3 className="text-lg font-bold leading-snug">{title}</h3>
                {excerpt ? (
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-[#0b1226]/70">
                    {excerpt}
                  </p>
                ) : null}
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#003366] group-hover:text-[#0b1226] group-hover:underline">
                  {t("landing.newsReadMore")} <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
