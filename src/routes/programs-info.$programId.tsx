import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { PublicShell } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { useDirection } from "@/hooks/useDirection";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { useMediaByIds } from "@/lib/media";
import { FacultyHero } from "@/components/public/faculty/FacultyHero";
import {
  FacultyAbout,
  FacultyAdmission,
  FacultyHighlights,
  FacultyPrograms,
  type FacultyCopy,
} from "@/components/public/faculty/FacultyAcademics";
import {
  FacultyFaqs,
  FacultyNews,
  FacultyStaff,
} from "@/components/public/faculty/FacultyEngagement";
import { FACULTY_PROFILES, isFacultySlug } from "@/lib/faculty-profile";
import {
  COLLEGE_NAMES_EN,
  COLLEGE_SLUGS,
  RETIRED_COLLEGE_SLUGS,
  type CollegeSlug,
} from "@/lib/program-filters";

type College = { name: string; count: number };

export const Route = createFileRoute("/programs-info/$programId")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  beforeLoad: ({ params }) => {
    // Colleges retired from the FA25 catalogue keep their old links working.
    if ((RETIRED_COLLEGE_SLUGS as readonly string[]).includes(params.programId)) {
      throw redirect({ to: "/programs-info" });
    }
    if (!isFacultySlug(params.programId)) throw notFound();
  },
  head: ({ params }) => {
    // head() runs outside the i18n tree, so the stable English names map is used.
    const name = isFacultySlug(params.programId)
      ? COLLEGE_NAMES_EN[params.programId]
      : "Faculty";
    return {
      meta: [
        { title: `College of ${name} — PIU Syria & Gulf` },
        {
          name: "description",
          content: `Vision, degrees, specializations, admission conditions, and news of the College of ${name} at PIU Syria & Gulf.`,
        },
        { property: "og:title", content: `College of ${name} — PIU Syria & Gulf` },
        {
          property: "og:description",
          content: `Explore the College of ${name}: available degrees, specializations, graduation projects, research focus, and how to apply.`,
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: FacultyPage,
});

/**
 * Public faculty page, laid out in the agreed faculty information structure:
 * home/header, about (vision, goals, audiences), available degrees,
 * specializations, faculty highlights, admission conditions, teaching staff,
 * news, and FAQs. Live catalogue rows drive degrees and specializations; the
 * `program-<slug>` CMS page can still override the header copy and prepend
 * authored prose.
 */
function FacultyPage() {
  const { programId } = Route.useParams();
  const { t } = useTranslation();
  const { BackIcon } = useDirection();
  const slug = programId as CollegeSlug;
  const profile = FACULTY_PROFILES[slug];
  const cms = useCmsPage(`program-${slug}`);
  const { data: coverMedia = {} } = useMediaByIds(cms.featuredMediaId ? [cms.featuredMediaId] : []);
  const coverUrl = cms.featuredMediaId ? coverMedia[cms.featuredMediaId]?.url : cms.legacyCoverUrl;

  const colleges = t("piu.programs.colleges", { returnObjects: true }) as College[];
  const college = Array.isArray(colleges) ? colleges[COLLEGE_SLUGS.indexOf(slug)] : undefined;
  const copy = t(`piu.programs.details.${slug}`, { returnObjects: true }) as FacultyCopy;

  return (
    <PublicShell>
      <FacultyHero
        slug={slug}
        profile={profile}
        name={cms.title ?? college?.name ?? COLLEGE_NAMES_EN[slug]}
        tagline={cms.excerpt ?? copy.tagline}
        intro={copy.overview}
        coverUrl={coverUrl}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-paper py-12 md:py-16">
          <div className="site-container max-w-4xl">
            <RichText className="text-base leading-8 text-ink" value={cms.body} />
          </div>
        </section>
      ) : null}

      <FacultyAbout copy={copy} />
      <FacultyPrograms slug={slug} copy={copy} />
      <FacultyHighlights slug={slug} copy={copy} />
      <FacultyAdmission slug={slug} />
      <FacultyStaff slug={slug} />
      <FacultyNews slug={slug} />
      <FacultyFaqs />

      <section className="border-t border-line bg-surface py-16 md:py-20">
        <div className="site-container flex max-w-5xl flex-col items-center gap-6 text-center">
          <h2 className="site-h2 text-brand-ink">{t("programsInfo.ctaTitle")}</h2>
          <p className="site-body max-w-2xl text-ink">{t("programsInfo.ctaBody")}</p>
          <Button asChild size="lg" variant="brand" className="px-8">
            <Link to="/apply" search={{ college: slug }}>
              {t("landing.applyNow")}
              <ArrowUpRight className="ms-1 h-4 w-4 rtl:-scale-x-100" aria-hidden />
            </Link>
          </Button>
          <Link
            to="/programs-info"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
          >
            <BackIcon className="h-4 w-4" aria-hidden />
            {t("piu.programs.detail.backToPrograms")}
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
