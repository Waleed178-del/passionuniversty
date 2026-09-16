import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { DegreeFacts } from "@/components/public/DegreeFacts";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { DegreeColleges } from "@/components/public/DegreeColleges";

export const Route = createFileRoute("/degrees/master/academic")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AcademicMasterPage,
  head: () => ({
    meta: [
      { title: "Academic Master — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Academic master programme details at Passion International University Syria and Gulf.",
      },
      { property: "og:title", content: "Academic Master — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Academic master programme at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AcademicMasterPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.master")}
        title={t("degreePages.master.academic")}
        subtitle={t("degreePages.master.academicSubtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl space-y-8">
          <DegreeFacts slug="master-academic" />
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.master.academicComingSoonTitle")}
              body={t("degreePages.master.academicComingSoonBody")}
            />
          </Reveal>
        </div>
      </section>

      <DegreeColleges level="masters" />
    </PublicShell>
  );
}
