
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, GraduationCap, BookOpen, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicShell } from "@/components/public/PublicShell";
import { NewsStrip } from "@/components/public/NewsStrip";
import { supabase } from "@/integrations/supabase/client";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import piusadLogoHero from "@/assets/piusad-logo-hero.png.asset.json";
import heroBuilding from "@/assets/hero-building.jpg?format=webp&w=1600&quality=72&as=url";
import researchImg from "@/assets/research.jpg?format=webp&w=900&quality=70&as=url";
import patternCommunity from "@/assets/pattern-community.jpg?format=webp&w=1200&quality=70&as=url";
import patternCampus from "@/assets/pattern-campus.jpg?format=webp&w=400&quality=70&as=url";
import patternLeadership from "@/assets/pattern-leadership.jpg?format=webp&w=400&quality=70&as=url";
import patternResearch from "@/assets/pattern-research.jpg?format=webp&w=400&quality=70&as=url";
import businessImg from "@/assets/business.jpg?format=webp&w=900&quality=70&as=url";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import type { CollegeSlug, ProgramLevel } from "@/lib/program-filters";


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
          "Passion International University Syria & Gulf — accredited-track undergraduate, master's and doctoral programs with flexible study and merit scholarships.",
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
  const { t, i18n } = useTranslation();
  // CMS ("home" slug) overrides the hero headline/sub and can inject blocks or
  // a prose section below the hero; the bundled copy is the fallback.
  const cms = useCmsPage("home");
  // Real metrics for the stats band: live counts from the public academic
  // catalog (faculties/programs are anon-readable), i18n copy as fallback.
  const isAr = i18n.language.startsWith("ar");
  const catalogStats = useCatalogStats();
  const fmtNum = new Intl.NumberFormat(isAr ? "ar-SY" : "en-US");
  const stat1Value = catalogStats.data
    ? fmtNum.format(catalogStats.data.colleges)
    : t("landing.stat1Value");
  const stat2Value = catalogStats.data
    ? `${fmtNum.format(catalogStats.data.programs)}+`
    : t("landing.stat2Value");

  return (
    <PublicShell>
      {/* Hero: content-first on mobile, split panel on large screens */}
      <section className="relative grid grid-cols-1 lg:min-h-[min(620px,calc(100dvh-4.5rem))] lg:grid-cols-[1.05fr_1fr]">
        {/* Left dark panel with seal watermark */}
        <div className="relative order-2 flex items-center overflow-hidden bg-navy px-5 py-12 sm:px-8 md:px-14 md:py-20 lg:order-1">
          <img
            src={piusadLogoHero.url}
            alt=""
            aria-hidden
            className="pointer-events-none absolute -start-24 top-1/2 hidden h-[520px] w-[520px] -translate-y-1/2 rounded-full object-contain opacity-[0.06] md:block"
          />
          <div className="relative w-full min-w-0 max-w-xl">
            <div className="mb-5 inline-flex items-center gap-3">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-white/70 sm:text-sm">
                {t("landing.welcome")}
              </span>
              <span className="h-px w-8 bg-gold" />
            </div>
            <div className="mb-7 flex items-center gap-3 sm:gap-4">
              <img
                src={piusadLogoHero.url}
                alt="PIUSAD"
                className="h-12 w-12 shrink-0 rounded-full bg-white object-contain sm:h-16 sm:w-16"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xl font-bold tracking-tight sm:text-2xl md:text-3xl">
                  {t("app.shortName")}
                </div>
                <div className="text-xs text-white/60">{t("app.name")}</div>
              </div>
            </div>
            <h1 className="text-balance text-2xl font-bold leading-tight sm:text-4xl md:text-5xl">
              {cms.title ?? t("landing.hero")}
            </h1>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-white/70 sm:text-base md:text-lg">
              {cms.excerpt ?? t("landing.sub")}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                asChild
                size="lg"
                className="w-full rounded-lg bg-gold px-8 text-navy hover:bg-gold-bright sm:w-auto"
              >
                <Link to="/apply">{t("landing.applyNow")}</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="w-full rounded-lg border-white/30 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <Link to="/programs-info">{t("landing.cta")}</Link>
              </Button>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-gold underline-offset-4 hover:underline"
              >
                {t("landing.scheduleConsult")} <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right image */}
        {/* Perf: the only above-the-fold photo — every other image on the page is lazy. */}
        <div className="relative order-1 aspect-[16/10] w-full overflow-hidden sm:aspect-[16/8] lg:order-2 lg:aspect-auto lg:h-full">
          <img
            src={heroBuilding}
            alt=""
            aria-hidden="true"
            width={1280}
            height={1600}
            loading="eager"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy/70 via-navy/10 to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-transparent lg:to-navy/60" />
        </div>
      </section>

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-white py-16 text-navy md:py-20">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-navy/85" value={cms.body} />
          </div>
        </section>
      ) : null}

      {/* The PIU Difference */}
      <section className="bg-white py-20 text-navy md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="mb-14 text-center text-3xl font-bold md:text-4xl">
            {t("landing.diffTitle")}
          </h2>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <DifferenceCard
              lead
              img={patternCommunity}
              title={t("landing.communityTitle")}
              body={t("landing.communityBody")}
              cta={t("landing.communityCta")}
              to="/about"
            />
            <div className="flex flex-col gap-6 lg:col-span-2">
              <DifferenceCard
                img={patternCampus}
                title={t("landing.diversityTitle")}
                body={t("landing.diversityBody")}
                cta={t("landing.diversityCta")}
                to="/programs-info"
              />
              <DifferenceCard
                img={patternLeadership}
                title={t("landing.leadershipTitle")}
                body={t("landing.leadershipBody")}
                cta={t("landing.leadershipCta")}
                to="/admissions-info"
              />
              <DifferenceCard
                img={patternResearch}
                title={t("landing.researchTitle")}
                body={t("landing.researchBody")}
                cta={t("landing.researchCta")}
                to="/programs-info"
                search={{ level: "masters" }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Discover your path */}
      <section className="bg-cream py-20 text-navy md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-14 max-w-3xl">
            <h2 className="text-3xl font-bold md:text-4xl">{t("landing.pathsTitle")}</h2>
            <p className="mt-4 text-base text-navy/70 md:text-lg">{t("landing.pathsSub")}</p>
          </div>
          <ol className="grid grid-cols-1 gap-px overflow-hidden rounded-xl bg-navy/10 ring-1 ring-navy/10 sm:grid-cols-2 lg:grid-cols-4">
            <PathwayStep
              num={fmtNum.format(1)}
              title={t("landing.undergrad")}
              body={t("landing.undergradBody")}
              cta={t("landing.seePrograms")}
              level="undergraduate"
            />
            <PathwayStep
              num={fmtNum.format(2)}
              title={t("landing.master")}
              body={t("landing.masterBody")}
              cta={t("landing.seePrograms")}
              level="masters"
            />
            <PathwayStep
              num={fmtNum.format(3)}
              title={t("landing.doctorate")}
              body={t("landing.doctorateBody")}
              cta={t("landing.seePrograms")}
              level="doctorate"
            />
            <PathwayStep
              num={fmtNum.format(4)}
              title={t("landing.certificates")}
              body={t("landing.certificatesBody")}
              cta={t("landing.seePrograms")}
              level="certificates"
            />
          </ol>
        </div>
      </section>

      {/* Stats band — live catalog counts, i18n fallback while loading */}
      <section className="bg-navy py-20 text-white md:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 md:grid-cols-3">
          <Stat
            value={stat1Value}
            label={t("landing.stat1Label")}
            body={t("landing.stat1Body")}
          />
          <Stat
            value={stat2Value}
            label={t("landing.stat2Label")}
            body={t("landing.stat2Body")}
          />
          <Stat
            value={t("landing.stat3Value")}
            label={t("landing.stat3Label")}
            body={t("landing.stat3Body")}
          />
        </div>
      </section>

      {/* Admissions cycle — no stock imagery: nothing here should imply a
          physical campus the branch does not operate. */}
      <section className="relative overflow-hidden bg-white py-20 text-navy md:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-2">
          <div>
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
              {t("landing.campusEyebrow")}
            </div>
            <h2 className="text-3xl font-bold leading-tight md:text-4xl">
              {t("landing.campusTitle")}
            </h2>
            <p className="mt-6 text-base text-navy/70 md:text-lg">{t("landing.campusBody")}</p>
            <Button
              asChild
              variant="outline"
              className="mt-6 rounded-lg border-navy/20 bg-transparent text-navy hover:bg-navy hover:text-white"
            >
              <Link to="/admissions-info">{t("landing.campusCta")}</Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-navy/10 bg-cream p-8">
            <ul className="space-y-4 text-sm text-navy/80">
              <li className="flex items-start gap-3">
                <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <span>{t("landing.undergradBody")}</span>
              </li>
              <li className="flex items-start gap-3">
                <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <span>{t("landing.masterBody")}</span>
              </li>
              <li className="flex items-start gap-3">
                <Award className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <span>{t("landing.doctorateBody")}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Schools */}
      <section className="bg-cream py-20 text-navy md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="mb-12 text-3xl font-bold md:text-4xl">{t("landing.schoolsTitle")}</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SchoolCard
              img={businessImg}
              eyebrow={t("landing.schoolBusinessEyebrow")}
              title={t("landing.schoolBusiness")}
              body={t("landing.schoolBusinessBody")}
              cta={t("landing.viewSchool")}
              college="business-administration"
            />
            <SchoolCard
              img={researchImg}
              eyebrow={t("landing.schoolLawEyebrow")}
              title={t("landing.schoolLaw")}
              body={t("landing.schoolLawBody")}
              cta={t("landing.viewSchool")}
              college="computing-ai"
            />

          </div>
        </div>
      </section>

      {/* Latest news strip (renders nothing when no posts are published) */}
      <NewsStrip />

      {/* Accreditation */}
      <section className="bg-navy py-20 text-white md:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="text-6xl font-bold text-gold">ASIC</div>
            <div className="mt-2 text-sm text-white/60">UK · June 2021</div>
          </div>
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-bold md:text-3xl">{t("landing.accredTitle")}</h2>
            <p className="mt-4 text-white/70">{t("landing.accredBody")}</p>
            <Button
              asChild
              variant="outline"
              className="mt-6 rounded-lg border-white/30 bg-transparent text-white hover:bg-white hover:text-navy"
            >
              <Link to="/about" hash="accreditations">
                {t("landing.accredCta")}
              </Link>
            </Button>
          </div>
        </div>
      </section>

    </PublicShell>
  );
}

/* ---------------- sub-components ---------------- */

/**
 * Live counts of public catalog entities. Both tables carry an anon-readable
 * SELECT policy, so this is safe (and cheap — head-only count queries) on the
 * public landing page.
 */
function useCatalogStats() {
  return useQuery({
    queryKey: ["public-catalog-stats"],
    staleTime: 300_000,
    queryFn: async () => {
      const [faculties, programs] = await Promise.all([
        supabase.from("faculties").select("id", { count: "exact", head: true }),
        supabase.from("programs").select("id", { count: "exact", head: true }),
      ]);
      if (faculties.error) throw faculties.error;
      if (programs.error) throw programs.error;
      return { colleges: faculties.count ?? 0, programs: programs.count ?? 0 };
    },
  });
}

function DifferenceCard({
  img,
  title,
  body,
  cta,
  to,
  search,
  lead = false,
}: {
  img: string;
  title: string;
  body: string;
  cta: string;
  to: "/about" | "/programs-info" | "/admissions-info";
  search?: { level?: ProgramLevel; college?: CollegeSlug };
  lead?: boolean;
}) {
  if (lead) {
    return (
      <Link
        to={to}
        search={search as never}
        className="group flex flex-col overflow-hidden rounded-xl bg-cream ring-1 ring-navy/10 transition hover:ring-navy/30 lg:col-span-3"
      >
        <div className="aspect-[16/9] overflow-hidden">
          <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />
        </div>
        <div className="flex flex-1 flex-col p-8">
          <h3 className="text-xl font-bold">{title}</h3>
          <p className="mt-3 flex-1 text-base leading-relaxed text-navy/70">{body}</p>
          <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-brand group-hover:underline">
            {cta} <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
      </Link>
    );
  }
  return (
    <Link
      to={to}
      search={search as never}
      className="group flex flex-1 items-center gap-4 rounded-xl bg-cream p-4 ring-1 ring-navy/10 transition hover:ring-navy/30"
    >
      <img
        src={img}
        alt=""
        loading="lazy"
        className="h-20 w-20 shrink-0 rounded-lg object-cover"
      />
      <div className="min-w-0">
        <h3 className="text-base font-bold">{title}</h3>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-navy/70">{body}</p>
        <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand group-hover:underline">
          {cta} <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

function PathwayStep({
  num,
  title,
  body,
  cta,
  level,
}: {
  num: string;
  title: string;
  body: string;
  cta: string;
  level: ProgramLevel;
}) {
  return (
    <li className="bg-cream">
      <Link
        to="/programs-info"
        search={{ level }}
        className="group flex h-full flex-col p-6 transition hover:bg-white"
      >
        <span className="text-3xl font-bold tabular-nums text-brand">{num}</span>
        <h3 className="mt-3 text-base font-bold">{title}</h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-navy/70">{body}</p>
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand group-hover:underline">
          {cta} <ArrowUpRight className="h-4 w-4" />
        </span>
      </Link>
    </li>
  );
}

function Stat({ value, label, body }: { value: string; label: string; body: string }) {
  return (
    <div>
      <div className="text-6xl font-bold text-gold">{value}</div>
      <div className="mt-2 text-sm font-semibold uppercase tracking-wide text-white">{label}</div>
      <p className="mt-3 text-sm text-white/60">{body}</p>
    </div>
  );
}

function SchoolCard({
  img,
  eyebrow,
  title,
  body,
  cta,
  college,
}: {
  img: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  college: CollegeSlug;
}) {
  return (
    <Link
      to="/programs-info/$programId"
      params={{ programId: college }}
      className="group relative block overflow-hidden rounded-xl bg-navy text-start text-white ring-1 ring-navy/20 transition hover:ring-navy/40"
    >
      <img
        src={img}
        alt=""
        loading="lazy"
        className="h-72 w-full object-cover opacity-70 transition duration-300 group-hover:opacity-90"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-6">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          {eyebrow}
        </div>
        <h3 className="mt-2 text-xl font-bold">{title}</h3>
        <p className="mt-2 text-sm text-white/70">{body}</p>
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold group-hover:text-gold">
          {cta} <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

