import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/master/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MasterPage,
  head: () => ({
    meta: [
      { title: "Master Programmes — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Master degree tracks at Passion International University Syria and Gulf: qualifying-and-specialisation master, and academic master.",
      },
      { property: "og:title", content: "Master Programmes — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Qualifying-and-specialisation master and academic master tracks at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function MasterPage() {
  const { t } = useTranslation();

  const tracks = [
    { to: "/degrees/master/qualifying", labelKey: "degreePages.master.qualifying" },
    { to: "/degrees/master/academic", labelKey: "degreePages.master.academic" },
  ];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.academicPrograms")}
        title={t("publicNav.master")}
        subtitle={t("degreePages.master.subtitle")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="site-container max-w-5xl">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tracks.map((track, i) => (
              <Reveal key={track.to} delay={i * 100}>
                <Link
                  to={track.to}
                  className="group flex h-full flex-col justify-between rounded-2xl bg-surface p-6 ring-1 ring-black/5 transition-shadow hover:shadow-[var(--shadow-brand-md)]"
                >
                  <h2 className="text-lg font-bold">{t(track.labelKey)}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink">
                    {t(`${track.labelKey}Subtitle`)}
                  </p>
                  <span className="mt-4 inline-flex items-center text-sm font-semibold text-brand group-hover:underline">
                    {t("degreePages.master.learnMore")}
                    <ArrowRight className="ms-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>

          <Reveal delay={300}>
            <div className="mt-10 rounded-2xl bg-brand p-8 text-center text-white">
              <p className="mx-auto max-w-2xl text-sm leading-relaxed">
                {t("degreePages.master.disclaimer")}
              </p>
              <Button asChild variant="secondary" size="lg" className="mt-6">
                <Link to="/apply">{t("degreePages.master.ctaApply")}</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      <DegreeColleges level="masters" />
    </PublicShell>
  );
}
