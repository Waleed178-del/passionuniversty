import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ClipboardCheck, Globe2, Laptop, Layers3, Users } from "lucide-react";
import { PublicShell } from "@/components/public/PublicShell";
import { NewsStrip } from "@/components/public/NewsStrip";
import { HeroSection } from "@/components/public/home/HeroSection";
import { MetricsStrip } from "@/components/public/home/MetricsStrip";
import { PathwayNavigator } from "@/components/public/home/PathwayNavigator";
import { PathwayWizard } from "@/components/public/home/PathwayWizard";
import { ScholarshipExplainer } from "@/components/public/home/ScholarshipExplainer";
import { FacultyGrid } from "@/components/public/home/FacultyGrid";
import { AccreditationBand } from "@/components/public/home/AccreditationBand";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { RichText } from "@/components/common/RichText";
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
      { name: "twitter:card", content: "summary_large_image" },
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
      <HeroSection title={cms.title ?? t("landing.hero")} subtitle={cms.excerpt ?? t("landing.sub")} />

      <Reveal>
        <MetricsStrip />
      </Reveal>

      {/* Section 3 — trust teaser, promoted from the page foot. Links to the
          accreditations section; deliberately not a second copy of it. */}
      <Reveal>
        <AccreditationBand />
      </Reveal>

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-paper py-16 md:py-20">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="site-body text-ink" value={cms.body} />
          </div>
        </section>
      ) : null}

      {/* The PIU difference — four dual-tone pillars */}
      <section aria-labelledby="difference-heading" className="bg-paper">
        <div className="site-container py-20 md:py-28">
          <Reveal>
            <h2 id="difference-heading" className="site-h2 text-center text-brand-ink">
              {t("landing.diffTitle")}
            </h2>
          </Reveal>
          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {[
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
            ].map((p, i) => (
              <Reveal key={p.title} delay={i * 90} className="h-full">
                <Pillar {...p} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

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

function Pillar({
  icon,
  title,
  body,
  cta,
  to,
}: {
  icon: typeof Laptop;
  title: string;
  body: string;
  cta: string;
  to:
    | "/about"
    | "/programs-info"
    | "/admission-policy"
    | "/degrees/bachelor"
    | "/degrees/master";
}) {
  return (
    <Link
      to={to}
      className="card-lift group flex h-full flex-col rounded-xl border border-line bg-paper p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
    >
      <DualToneIcon icon={icon} size="lg" />
      <h3 className="site-h3 mt-5 text-brand-ink">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-7 text-ink">{body}</p>
      <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-crimson group-hover:underline">
        {cta}
        <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
      </span>
    </Link>
  );
}
