import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FileText, ArrowRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/admission-policy")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdmissionPolicyPage,
  head: () => ({
    meta: [
      { title: "Admission Policy — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Admission policy, entry requirements, and application cycle for Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Admission Policy — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Entry requirements, application cycle, and admission policy at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AdmissionPolicyPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.admissions")}
        title={t("admissionPolicy.title")}
        subtitle={t("admissionPolicy.subtitle")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="site-container max-w-4xl">
          <Reveal>
            <div className="rounded-2xl bg-surface p-8 ring-1 ring-black/5 md:p-12">
              <div className="flex items-start gap-4">
                <FileText className="mt-1 h-6 w-6 shrink-0 text-brand" />
                <div>
                  <h2 className="text-lg font-bold">{t("admissionPolicy.comingSoonTitle")}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink">
                    {t("admissionPolicy.comingSoonBody")}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brandRed" size="lg">
                  <Link to="/apply">
                    {t("admissionPolicy.ctaApply")}
                    <ArrowRight className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/contact">{t("admissionPolicy.ctaContact")}</Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
