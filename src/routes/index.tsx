import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ClipboardCheck, Globe2, Laptop, Layers3, Users } from "lucide-react";
import { PublicShell } from "@/components/public/PublicShell";
import { NewsStrip } from "@/components/public/NewsStrip";
import { HeroSection } from "@/components/public/home/HeroSection";
import { MetricsStrip } from "@/components/public/home/MetricsStrip";
import { PathwayNavigator } from "@/components/public/home/PathwayNavigator";
import { PathwayWizard } from "@/components/public/home/PathwayWizard";
import { ScholarshipExplainer } from "@/components/public/home/ScholarshipExplainer";
import { FacultyGrid } from "@/components/public/home/FacultyGrid";

import { DifferenceDeck } from "@/components/public/home/DifferenceDeck";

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
  // CMS ("home" slug) overrides the hero headline/sub and can inject blocks or
  // a prose section below the hero; the bundled copy is the fallback.
  const cms = useCmsPage("home");

  return (
    <PublicShell>
      <HeroSection
        title={cms.title ?? t("landing.hero")}
        subtitle={cms.excerpt ?? t("landing.sub")}
        blocks={cms.blocks}
      />

      <Reveal>
        <MetricsStrip />
      </Reveal>

      <CmsBlocks value={cms.blocks} />

      {/* The PIU difference — four dual-tone pillars */}
      <section aria-labelledby="difference-heading" className="bg-paper">
        <div className="site-container py-20 md:py-28">
          <Reveal>
            <h2 id="difference-heading" className="site-h2 text-center text-brand-ink">
              {t("landing.diffTitle")}
            </h2>
          </Reveal>
          <DifferenceDeck
            items={[
              {
                icon: Laptop,
                title: t("landing.communityTitle"),
                body: t("landing.communityBody"),
                cta: t("landing.communityCta"),
                to: "/about" as const,
              },
              {
                icon: ClipboardCheck,
                title: t("landing.admissionCardTitle"),
                body: t("landing.campusBody"),
                cta: t("landing.campusCta"),
                to: "/admission-policy" as const,
              },
              {
                icon: Layers3,
                title: t("landing.diversityTitle"),
                body: t("landing.diversityBody"),
                cta: t("landing.diversityCta"),
                to: "/programs-info" as const,
              },
              {
                icon: Users,
                title: t("landing.leadershipTitle"),
                body: t("landing.leadershipBody"),
                cta: t("landing.leadershipCta"),
                to: "/degrees/bachelor" as const,
              },
              {
                icon: Globe2,
                title: t("landing.researchTitle"),
                body: t("landing.researchBody"),
                cta: t("landing.researchCta"),
                to: "/degrees/master" as const,
              },
            ]}
          />
        </div>
      </section>

      <Reveal>
        <PathwayNavigator blocks={cms.blocks} />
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
