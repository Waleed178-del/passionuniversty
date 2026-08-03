import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Newspaper } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { supabase } from "@/integrations/supabase/client";
import i18n from "@/i18n/config";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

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
        .select("id, slug, title_ar, title_en, body_ar, body_en")
        .eq("is_published", true)
        .like("slug", "news-%")
        .order("slug", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.nav.news")}
        title={t("piu.news.title")}
        subtitle={t("piu.news.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-4xl space-y-6 px-6">
          {isLoading && <p className="text-center text-[#0b1226]/60">{t("common.loading")}</p>}
          {!isLoading && data && data.length === 0 && (
            <p className="text-center text-[#0b1226]/60">—</p>
          )}
          {data?.map((post) => (
            <article key={post.id} className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#003366] text-white">
                  <Newspaper className="h-5 w-5" />
                </div>
              </div>
              <h2 className="text-xl font-bold leading-tight md:text-2xl">
                {isAr ? post.title_ar : post.title_en}
              </h2>
              <RichText
                className="mt-4 leading-relaxed text-[#0b1226]/80"
                value={isAr ? post.body_ar : post.body_en}
              />
            </article>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
