import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { normalizeSearchText, searchMatches } from "@/lib/site-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

type Faq = { category: string; q: string; a: string };

const CATEGORY_ORDER = ["admissions", "academics", "fees", "support"] as const;

export const Route = createFileRoute("/faqs")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: FaqsPage,
  head: () => ({
    meta: [
      { title: "FAQs — Admissions, Fees & Study at PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Answers about applying online, admission conditions, study duration, examinations, fees, installments, and scholarships at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "FAQs — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Answers to common questions about admission, study, fees, and support.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function FaqsPage() {
  const { t } = useTranslation();
  const cms = useCmsPage("faqs");
  const [query, setQuery] = useState("");

  const items = (t("piu.faqs.items", { returnObjects: true }) as Faq[]) ?? [];

  const groups = useMemo(() => {
    const q = normalizeSearchText(query);
    const matched = q
      ? items.filter((i) => normalizeSearchText(`${i.q} ${i.a}`).includes(q))
      : items;
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: matched.filter((i) => i.category === category),
    })).filter((g) => g.items.length > 0);
  }, [items, query]);

  const jsonLd = useMemo(
    () =>
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: items.map((i) => ({
          "@type": "Question",
          name: i.q,
          acceptedAnswer: { "@type": "Answer", text: i.a },
        })),
      }),
    [items],
  );

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.nav.faqs")}
        title={cms.title ?? t("piu.faqs.title")}
        subtitle={cms.excerpt ?? t("piu.faqs.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      <section className="bg-white py-16 text-[#0b1226] md:py-24">
        <div className="mx-auto max-w-4xl px-6">
          {cms.body ? (
            <div className="mb-10 rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
              <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
            </div>
          ) : null}

          <div className="relative">
            <Search className="pointer-events-none absolute inset-inline-start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0b1226]/40" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("piu.faqs.searchPlaceholder")}
              aria-label={t("piu.faqs.searchPlaceholder")}
              className="min-h-[44px] bg-white ps-10 text-[#0b1226]"
            />
          </div>

          {groups.length === 0 ? (
            <p className="mt-10 rounded-xl bg-[#f6f4ef] px-5 py-6 text-sm text-[#0b1226]/70 ring-1 ring-black/5">
              {t("piu.faqs.noResults")}
            </p>
          ) : (
            groups.map((g) => (
              <div key={g.category} className="mt-10">
                <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#003366]">
                  {t(`piu.faqs.categories.${g.category}`)}
                </h2>
                <Accordion type="single" collapsible className="mt-3">
                  {g.items.map((i) => (
                    <AccordionItem
                      key={i.q}
                      value={i.q}
                      className="border-b border-black/10 last:border-b-0"
                    >
                      <AccordionTrigger className="min-h-[44px] text-start text-base font-semibold text-[#0b1226] hover:no-underline">
                        {i.q}
                      </AccordionTrigger>
                      <AccordionContent className="text-sm leading-relaxed text-[#0b1226]/75">
                        {i.a}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="bg-[#0b1226] py-16 text-white">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">{t("piu.faqs.stillNeedHelpTitle")}</h2>
          <p className="mt-3 text-white/75">{t("piu.faqs.stillNeedHelpBody")}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button asChild className="min-h-[44px] bg-[#c9a84c] text-[#0b1226] hover:bg-[#d8b95f]">
              <Link to="/apply">{t("piu.faqs.applyCta")}</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link to="/contact">{t("piu.faqs.contactCta")}</Link>
            </Button>
          </div>
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
    </PublicShell>
  );
}
