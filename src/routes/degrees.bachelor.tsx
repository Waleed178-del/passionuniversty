import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { DegreeFacts } from "@/components/public/DegreeFacts";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/bachelor")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: BachelorPage,
  head: () => ({
    meta: [
      { title: "Bachelor Programmes — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Bachelor degree programmes, specialisations, and admission requirements at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Bachelor Programmes — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Bachelor programmes at PIU: specialisations, structure, and admission requirements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function BachelorPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.academicPrograms")}
        title={t("publicNav.bachelor")}
        subtitle={t("degreePages.bachelor.subtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl space-y-8">
          <DegreeFacts slug="bachelor" />
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.bachelor.comingSoonTitle")}
              body={t("degreePages.bachelor.comingSoonBody")}
            />
          </Reveal>
        </div>
      </section>

      <DegreeColleges level="undergraduate" />
    </PublicShell>
  );
}
