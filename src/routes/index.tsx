import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell } from "@/components/public/PublicShell";
import { NewsStrip } from "@/components/public/NewsStrip";
import { HeroSection } from "@/components/public/home/HeroSection";
import { MetricsStrip } from "@/components/public/home/MetricsStrip";
import { PathwayNavigator } from "@/components/public/home/PathwayNavigator";
import { PathwayWizard } from "@/components/public/home/PathwayWizard";
import { ScholarshipExplainer } from "@/components/public/home/ScholarshipExplainer";
import { FacultyGrid } from "@/components/public/home/FacultyGrid";
import DepthCarouselSection from "@/components/public/DepthCarouselSection";
import patternCommunity from "@/assets/pattern-community.jpg";
import patternCampus from "@/assets/pattern-campus.jpg";
import patternLeadership from "@/assets/pattern-leadership.jpg";
import patternResearch from "@/assets/pattern-research.jpg";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Reveal } from "@/components/common/Reveal";

export const Route = createFileRoute("/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Landing,
  head: () => ({
    meta: [
      { title: "PIU Syria & Gulf — Undergraduate, Master's & Doctoral Programs" },
      {
        name: "description",
        content:
          "Passion International University Syria & Gulf — hybrid undergraduate, master's and doctoral programs across seven colleges, with entrance-exam admissions and merit scholarships.",
      },
      { property: "og:title", content: "PIU Syria & Gulf — Programs & Admissions" },
      {
        property: "og:description",
        content:
          "Explore colleges, degree levels and admissions requirements at Passion International University Syria & Gulf.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://www.piu-syr.education/og-piu.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://www.piu-syr.education/og-piu.png" },
    ],
  }),
});

function Landing() {
  const { t } = useTranslation();
  // CMS ("home" slug) overrides the hero sub-headline and can inject blocks
  // or a prose section below the hero; the bundled copy is the fallback. The
  // hero headline itself always rotates through the 4 built-in slides and no
  // longer reads the CMS title.
  const cms = useCmsPage("home");

  return (
    <PublicShell>
      <HeroSection subtitle={cms.excerpt ?? t("landing.sub")} />

      <Reveal>
        <MetricsStrip />
      </Reveal>

      <CmsBlocks value={cms.blocks} />

      {/* The PIU difference — 3D depth carousel */}
      <Reveal>
        <DepthCarouselSection
          title={t("landing.diffTitle")}
          items={[
            {
              image: patternCommunity,
              alt: t("landing.communityTitle"),
              title: t("landing.communityTitle"),
              body: t("landing.communityBody"),
              cta: t("landing.communityCta"),
              to: "/about",
            },
            {
              image: patternCommunity,
              alt: t("landing.admissionCardTitle"),
              title: t("landing.admissionCardTitle"),
              body: t("landing.campusBody"),
              cta: t("landing.campusCta"),
              to: "/admission-policy",
            },
            {
              image: patternCampus,
              alt: t("landing.diversityTitle"),
              title: t("landing.diversityTitle"),
              body: t("landing.diversityBody"),
              cta: t("landing.diversityCta"),
              to: "/programs-info",
            },
            {
              image: patternLeadership,
              alt: t("landing.leadershipTitle"),
              title: t("landing.leadershipTitle"),
              body: t("landing.leadershipBody"),
              cta: t("landing.leadershipCta"),
              to: "/degrees/bachelor",
            },
            {
              image: patternResearch,
              alt: t("landing.researchTitle"),
              title: t("landing.researchTitle"),
              body: t("landing.researchBody"),
              cta: t("landing.researchCta"),
              to: "/degrees/master",
            },
          ]}
        />
      </Reveal>

      <Reveal>
        <PathwayNavigator />
      </Reveal>
      <Reveal>
        <PathwayWizard />
      </Reveal>
      <Reveal>
        <ScholarshipExplainer />
      </Reveal>
      <Reveal>
        <FacultyGrid />
      </Reveal>

      {/* Latest news (renders nothing when no posts are published) */}
      <Reveal>
        <NewsStrip />
      </Reveal>
    </PublicShell>
  );
}
