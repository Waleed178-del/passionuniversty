import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { HelpCircle } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/faqs")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: FaqsPage,
  head: () => ({
    meta: [
      { title: "FAQs — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Frequently asked questions about admissions, fees, and registration at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "FAQs — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Answers to common questions about admission and study.",
      },
    ],
  }),
});

function FaqsPage() {
  const { t } = useTranslation();
  const cms = useCmsPage("faqs");
  const others = t("piu.faqs.others", { returnObjects: true }) as string[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.nav.faqs")}
        title={cms.title ?? t("piu.faqs.title")}
        subtitle={cms.excerpt ?? t("piu.faqs.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-4xl px-6">
          {cms.body ? (
            <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
              <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
            </div>
          ) : (
            <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
              <div className="flex items-start gap-4">
                <div className="mt-1 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[#003366] text-white">
                  <HelpCircle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">{t("piu.faqs.expandedQuestion")}</h2>
                  <p className="mt-3 leading-relaxed text-[#0b1226]/80">
                    {t("piu.faqs.expandedAnswer")}
                  </p>
                </div>
              </div>
            </div>
          )}

          <h3 className="mt-12 text-lg font-bold">{t("piu.faqs.othersTitle")}</h3>
          <ul className="mt-4 space-y-2">
            {others.map((q) => (
              <li
                key={q}
                className="flex items-center gap-3 rounded-xl bg-[#f6f4ef] px-5 py-4 text-sm text-[#0b1226]/85 ring-1 ring-black/5"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#CC0000]" />
                {q}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </PublicShell>
  );
}
