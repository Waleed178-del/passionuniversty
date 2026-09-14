import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GraduationCap, ArrowRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/degrees/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: DegreesIndexPage,
  head: () => ({
    meta: [
      { title: "Degrees — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Explore preparatory diploma, bachelor, master, and doctoral degree programmes at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Degrees — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Preparatory diploma, bachelor, master, and doctoral programmes at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function DegreesIndexPage() {
  const { t } = useTranslation();

  const degrees = [
    { to: "/degrees/preparatory-diploma", labelKey: "publicNav.preparatoryDiploma" },
    { to: "/degrees/bachelor", labelKey: "publicNav.bachelor" },
    { to: "/degrees/master", labelKey: "publicNav.master" },
    { to: "/degrees/phd", labelKey: "publicNav.phd" },
  ];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.degrees")}
        title={t("degreesIndex.title")}
        subtitle={t("degreesIndex.subtitle")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="site-container max-w-5xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {degrees.map((d, i) => (
              <Reveal key={d.to} delay={i * 100}>
                <Link
                  to={d.to}
                  className="group flex h-full flex-col justify-between rounded-2xl bg-surface p-6 ring-1 ring-black/5 transition-shadow hover:shadow-[var(--shadow-brand-md)] md:p-8"
                >
                  <div>
                    <GraduationCap className="h-8 w-8 text-brand" />
                    <h2 className="mt-4 text-lg font-bold">{t(d.labelKey)}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink">
                      {t(`degreesIndex.${d.to.split("/").pop()}Body`)}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center text-sm font-semibold text-brand group-hover:underline">
                    {t("degreesIndex.learnMore")}
                    <ArrowRight className="ms-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
