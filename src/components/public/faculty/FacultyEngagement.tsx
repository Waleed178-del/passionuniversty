import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Newspaper, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { RichText } from "@/components/common/RichText";
import { Reveal } from "@/components/common/Reveal";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { useCmsPage } from "@/lib/cms";
import type { CollegeSlug } from "@/lib/program-filters";

/**
 * Teaching staff. Personal data is never invented: the section renders an
 * authored CMS page (`faculty-<slug>-staff`) when one is published, and
 * otherwise a clear "not published yet" state with a contact route.
 */
export function FacultyStaff({ slug }: { slug: CollegeSlug }) {
  const { t } = useTranslation();
  const cms = useCmsPage(`faculty-${slug}-staff`);

  return (
    <section id="staff" className="scroll-mt-20 bg-surface py-16 md:py-24">
      <div className="site-container">
        <h2 className="site-h2 text-brand-ink">{t("piu.faculty.staff.title")}</h2>
        {cms.isLoading ? (
          <Skeleton className="mt-6 h-24 w-full max-w-2xl rounded-xl" />
        ) : cms.body ? (
          <RichText className="mt-6 max-w-3xl text-sm leading-8 text-ink" value={cms.body} />
        ) : (
          <div className="mt-6 max-w-2xl rounded-2xl border border-line bg-paper p-6">
            <DualToneIcon icon={UsersRound} />
            <p className="mt-4 text-sm font-semibold text-brand-ink">
              {t("piu.faculty.staff.empty")}
            </p>
            <p className="mt-2 text-sm leading-7 text-ink">{t("piu.faculty.staff.emptyHint")}</p>
            <Button asChild variant="brandOutline" className="mt-5 min-h-[44px]">
              <Link to="/contact">{t("piu.faculty.staff.cta")}</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Faculty news: published CMS news items scoped to this faculty. */
export function FacultyNews({ slug }: { slug: CollegeSlug }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");

  const { data, isPending } = useQuery({
    queryKey: ["public-faculty-news", slug],
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select("id, slug, title_ar, title_en, excerpt_ar, excerpt_en, published_at")
        .eq("is_published", true)
        .like("slug", `news-${slug}-%`)
        .order("published_at", { ascending: false })
        .limit(3);
      if (error) throw error;
      return data ?? [];
    },
  });

  const items = data ?? [];

  return (
    <section id="news" className="scroll-mt-20 bg-paper py-16 md:py-24">
      <div className="site-container">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="site-h2 text-brand-ink">{t("piu.faculty.news.title")}</h2>
          <Link
            to="/news"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
          >
            {t("piu.faculty.news.all")}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>

        {isPending ? (
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="mt-6 text-sm text-ink">{t("piu.faculty.news.empty")}</p>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {items.map((n, i) => (
              <Reveal as="li" key={n.id} delay={i * 70}>
                <article className="h-full rounded-2xl border border-line bg-surface p-6">
                  <DualToneIcon icon={Newspaper} />
                  <h3 className="site-h3 mt-4 text-brand-ink">
                    {isAr ? n.title_ar || n.title_en : n.title_en || n.title_ar}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-ink">
                    {isAr ? n.excerpt_ar || n.excerpt_en : n.excerpt_en || n.excerpt_ar}
                  </p>
                </article>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

type Faq = { q: string; a: string };

/** Faculty FAQs. */
export function FacultyFaqs() {
  const { t } = useTranslation();
  const raw = t("piu.faculty.faqs.items", { returnObjects: true }) as unknown;
  const items = Array.isArray(raw) ? (raw as Faq[]) : [];

  return (
    <section id="faqs" className="scroll-mt-20 bg-surface py-16 md:py-24">
      <div className="site-container max-w-3xl">
        <h2 className="site-h2 text-brand-ink">{t("piu.faculty.faqs.title")}</h2>
        <Accordion type="single" collapsible className="mt-6">
          {items.map((f, i) => (
            <AccordionItem key={f.q} value={`faq-${i}`}>
              <AccordionTrigger className="text-start text-base font-semibold text-brand-ink">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-7 text-ink">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
