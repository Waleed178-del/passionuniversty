import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Award, ArrowRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/scholarships")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ScholarshipsPage,
  head: () => ({
    meta: [
      { title: "Scholarships — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Scholarship opportunities, eligibility ranges, and application guidance at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Scholarships — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Scholarship opportunities and eligibility guidance at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ScholarshipsPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.studyAtUniversity")}
        title={t("scholarships.title")}
        subtitle={t("scholarships.subtitle")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="site-container max-w-4xl">
          <Reveal>
            <div className="rounded-2xl bg-surface p-8 ring-1 ring-black/5 md:p-12">
              <div className="flex items-start gap-4">
                <Award className="mt-1 h-6 w-6 shrink-0 text-brand" />
                <div>
                  <h2 className="text-lg font-bold">{t("scholarships.rangeTitle")}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink">
                    {t("scholarships.rangeBody")}
                  </p>
                  <p className="mt-4 text-sm leading-relaxed text-ink/80">
                    {t("scholarships.disclaimer")}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brandRed" size="lg">
                  <Link to="/apply">
                    {t("scholarships.ctaApply")}
                    <ArrowRight className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/contact">{t("scholarships.ctaContact")}</Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
