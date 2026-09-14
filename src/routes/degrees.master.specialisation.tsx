import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/degrees/master/specialisation")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: SpecialisationMasterPage,
  head: () => ({
    meta: [
      { title: "Specialisation Master — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Specialisation master programme details at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Specialisation Master — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Specialisation master programme at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SpecialisationMasterPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.master")}
        title={t("degreePages.master.specialisation")}
        subtitle={t("degreePages.master.specialisationSubtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl">
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.master.specialisationComingSoonTitle")}
              body={t("degreePages.master.specialisationComingSoonBody")}
            />
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
