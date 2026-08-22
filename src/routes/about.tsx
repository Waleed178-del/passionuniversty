import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Award, CheckCircle2, Compass, Target } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/about")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AboutPage,
  head: () => ({
    meta: [
      { title: "About PIU Syria & Gulf — Vision, Accreditations & FAQs" },
      {
        name: "description",
        content:
          "Vision, mission, and strategic goals of PIU Syria & Gulf, plus ASIC, CHEA, INQAAHE, and AAU accreditations and answers to common admission, fees, and study questions.",
      },
      { property: "og:title", content: "About PIU Syria & Gulf — Vision, Accreditations & FAQs" },
      {
        property: "og:description",
        content:
          "Vision, mission, strategic goals, international accreditations, and frequently asked questions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type AccredItem = { name: string; date: string; body: string };
type Faq = { category: string; q: string; a: string };

const FAQ_CATEGORY_ORDER = ["admissions", "academics", "fees", "support"] as const;

function AboutPage() {
  const { t } = useTranslation();
  // CMS wins when an editor has published the page; the bundled copy is the fallback.
  const cms = useCmsPage("about");
  const missionList = t("piu.about.missionList", { returnObjects: true }) as string[];
  const goalsList = t("piu.about.goalsList", { returnObjects: true }) as string[];
  const accredItems = t("piu.accreditations.items", { returnObjects: true }) as AccredItem[];
  const faqItems = (t("piu.faqs.items", { returnObjects: true }) as Faq[]) ?? [];

  const faqGroups = useMemo(
    () =>
      FAQ_CATEGORY_ORDER.map((category) => ({
        category,
        items: faqItems.filter((i) => i.category === category),
      })).filter((g) => g.items.length > 0),
    [faqItems],
  );

  // FAQ structured data lives here now that /faqs redirects to this anchor.
  const faqJsonLd = useMemo(
    () =>
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqItems.map((i) => ({
          "@type": "Question",
          name: i.q,
          acceptedAnswer: { "@type": "Answer", text: i.a },
        })),
      }),
    [faqItems],
  );

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.about.eyebrow")}
        title={cms.title ?? t("piu.about.title")}
        subtitle={cms.excerpt ?? t("piu.about.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-white py-20 text-[#0b1226] md:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
          </div>
        </section>
      ) : (
        <>
          <section className="bg-white py-20 text-[#0b1226] md:py-28">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 lg:grid-cols-2">
              <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003366] text-white">
                  <Compass className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">{t("piu.about.visionTitle")}</h2>
                <p className="mt-3 leading-relaxed text-[#0b1226]/75">
                  {t("piu.about.visionBody")}
                </p>
              </div>
              <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#c9a84c] text-[#0b1226]">
                  <Target className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">{t("piu.about.missionTitle")}</h2>
                <p className="mt-3 text-[#0b1226]/75">{t("piu.about.missionIntro")}</p>
                <ul className="mt-4 space-y-2">
                  {missionList.map((m) => (
                    <li key={m} className="flex items-start gap-3 text-sm text-[#0b1226]/80">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#003366]" />
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
            <div className="mx-auto max-w-6xl px-6">
              <h2 className="text-3xl font-bold md:text-4xl">{t("piu.about.goalsTitle")}</h2>
              <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
                {goalsList.map((g, i) => (
                  <div
                    key={g}
                    className="flex items-start gap-4 rounded-xl bg-white p-5 ring-1 ring-black/5"
                  >
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#003366] font-bold text-white">
                      {i + 1}
                    </div>
                    <p className="text-sm leading-relaxed text-[#0b1226]/80">{g}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Merged from the retired /accreditations page (redirects here). */}
      <section id="accreditations" className="scroll-mt-8 bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-4 inline-flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#003366]">
              {t("piu.nav.accreditations")}
            </span>
            <span className="h-px w-10 bg-[#c9a84c]" />
          </div>
          <h2 className="text-3xl font-bold md:text-4xl">{t("piu.accreditations.title")}</h2>
          <p className="mt-4 max-w-3xl leading-relaxed text-[#0b1226]/70">
            {t("piu.accreditations.sub")}
          </p>
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {accredItems.map((i) => (
              <div key={i.name} className="rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#c9a84c] text-[#0b1226]">
                    <Award className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-[#003366] px-3 py-1 text-xs font-semibold text-white">
                    {i.date}
                  </span>
                </div>
                <h3 className="text-lg font-bold">{i.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#0b1226]/75">{i.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 rounded-2xl bg-[#0b1226] p-8 text-white">
            <h3 className="text-xl font-bold md:text-2xl">{t("piu.accreditations.valueTitle")}</h3>
            <p className="mt-3 leading-relaxed text-white/80">
              {t("piu.accreditations.valueBody")}
            </p>
          </div>
        </div>
      </section>

      {/* Merged from the retired /faqs page (redirects here). */}
      <section id="faqs" className="scroll-mt-8 bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-4xl px-6">
          <div className="mb-4 inline-flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#003366]">
              {t("piu.nav.faqs")}
            </span>
            <span className="h-px w-10 bg-[#c9a84c]" />
          </div>
          <h2 className="text-3xl font-bold md:text-4xl">{t("piu.faqs.title")}</h2>
          <p className="mt-4 leading-relaxed text-[#0b1226]/70">{t("piu.faqs.sub")}</p>

          {faqGroups.map((g) => (
            <div key={g.category} className="mt-10">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#003366]">
                {t(`piu.faqs.categories.${g.category}`)}
              </h3>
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
          ))}

          <div className="mt-12 rounded-2xl bg-[#0b1226] p-8 text-center text-white">
            <h3 className="text-xl font-bold md:text-2xl">{t("piu.faqs.stillNeedHelpTitle")}</h3>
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
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      </section>
    </PublicShell>
  );
}
