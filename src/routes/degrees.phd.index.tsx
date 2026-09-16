import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/phd/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: PhdPage,
  head: () => ({
    meta: [
      { title: "Doctoral Programmes — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Doctoral programme structure, supervision, and admission requirements at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Doctoral Programmes — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Doctoral programmes at PIU: structure, supervision, and admission requirements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function PhdPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.academicPrograms")}
        title={t("publicNav.phd")}
        subtitle={t("degreePages.phd.subtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl">
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.phd.comingSoonTitle")}
              body={t("degreePages.phd.comingSoonBody")}
            />
          </Reveal>
        </div>
      </section>

      <DegreeColleges level="doctorate" />
    </PublicShell>
  );
}
