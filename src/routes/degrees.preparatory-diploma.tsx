import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { DegreeFacts } from "@/components/public/DegreeFacts";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/preparatory-diploma")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: PreparatoryDiplomaPage,
  head: () => ({
    meta: [
      { title: "Preparatory Diploma — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Preparatory diploma programme details, admission requirements, and duration at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Preparatory Diploma — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Preparatory diploma programme at PIU: requirements, structure, and next steps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function PreparatoryDiplomaPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.academicPrograms")}
        title={t("publicNav.preparatoryDiploma")}
        subtitle={t("degreePages.preparatoryDiploma.subtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl space-y-8">
          <DegreeFacts slug="preparatory-diploma" />
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.preparatoryDiploma.comingSoonTitle")}
              body={t("degreePages.preparatoryDiploma.comingSoonBody")}
            />
          </Reveal>
        </div>
      </section>

      <DegreeColleges level="certificates" />
    </PublicShell>
  );
}
