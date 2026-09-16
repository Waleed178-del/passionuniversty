import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { DegreeFacts } from "@/components/public/DegreeFacts";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/phd/qualifying")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: QualifyingDoctoratePage,
  head: () => ({
    meta: [
      { title: "Qualifying & Specialisation Doctorate — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "The qualifying-and-specialisation doctorate track at Passion International University Syria and Gulf.",
      },
      {
        property: "og:title",
        content: "Qualifying & Specialisation Doctorate — PIU Syria & Gulf",
      },
      {
        property: "og:description",
        content: "Qualifying-and-specialisation doctorate track at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function QualifyingDoctoratePage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.phd")}
        title={t("degreePages.phd.qualifying")}
        subtitle={t("degreePages.phd.qualifyingSubtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl space-y-8">
          <DegreeFacts slug="phd-qualifying" />
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.phd.qualifyingComingSoonTitle")}
              body={t("degreePages.phd.qualifyingComingSoonBody")}
            />
          </Reveal>
        </div>
      </section>
      <DegreeColleges level="doctorate" />
    </PublicShell>
  );
}
