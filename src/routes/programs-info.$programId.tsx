import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { useDirection } from "@/hooks/useDirection";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import {
  COLLEGE_NAMES_EN,
  COLLEGE_SLUGS,
  type CollegeSlug,
} from "@/lib/program-filters";

type College = { name: string; count: number };
type MatrixRow = { name: string; credits: string; duration: string; note: string };
type CollegeDetail = { tagline: string; overview: string; highlights: string[]; careers: string };

function isCollegeSlug(value: string): value is CollegeSlug {
  return (COLLEGE_SLUGS as readonly string[]).includes(value);
}

export const Route = createFileRoute("/programs-info/$programId")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  beforeLoad: ({ params }) => {
    if (!isCollegeSlug(params.programId)) throw notFound();
  },
  head: ({ params }) => {
    // head() runs outside the i18n tree, so the stable English names map is used.
    const name = isCollegeSlug(params.programId)
      ? COLLEGE_NAMES_EN[params.programId]
      : "Program";
    return {
      meta: [
        { title: `College of ${name} — PIU Syria & Gulf` },
        {
          name: "description",
          content: `Programs, degree tracks, duration, and admission requirements at the College of ${name}, PIU Syria & Gulf.`,
        },
        { property: "og:title", content: `College of ${name} — PIU Syria & Gulf` },
        {
          property: "og:description",
          content: `Explore the College of ${name}: curriculum highlights, degree tracks from diploma to doctorate, and how to apply.`,
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ProgramDetailPage,
});

function ProgramDetailPage() {
  const { programId } = Route.useParams();
  const { t } = useTranslation();
  const { rtl } = useDirection();
  const slug = programId as CollegeSlug;
  const index = COLLEGE_SLUGS.indexOf(slug);
  // CMS ("program-<slug>" page) overrides the hero copy and can prepend prose;
  // the structured sections below stay functional regardless.
  const cms = useCmsPage(`program-${slug}`);

  const colleges = t("piu.programs.colleges", { returnObjects: true }) as College[];
  const college = Array.isArray(colleges) ? colleges[index] : undefined;
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  const rows = Array.isArray(matrix) ? matrix : [];
  const detail = t(`piu.programs.details.${slug}`, { returnObjects: true }) as CollegeDetail;
  const requirements = t("piu.programs.detail.requirements", {
    returnObjects: true,
  }) as string[];
  const BackChevron = rtl ? ChevronRight : ChevronLeft;

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.programs")}
        title={cms.title ?? college?.name ?? COLLEGE_NAMES_EN[slug]}
        subtitle={cms.excerpt ?? detail.tagline}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-white py-16 text-[#0b1226] md:py-20">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
          </div>
        </section>
      ) : null}

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <div className="mb-4 inline-flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#003366]">
                {t("piu.programs.detail.overviewEyebrow")}
              </span>
              <span className="h-px w-10 bg-[#c9a84c]" />
            </div>
            <h2 className="text-3xl font-bold md:text-4xl">
              {t("piu.programs.detail.overviewTitle")}
            </h2>
            <p className="mt-4 leading-relaxed text-[#0b1226]/75">{detail.overview}</p>

            <h3 className="mt-10 text-xl font-bold">{t("piu.programs.detail.curriculumTitle")}</h3>
            <ul className="mt-4 space-y-2">
              {(Array.isArray(detail.highlights) ? detail.highlights : []).map((h) => (
                <li key={h} className="flex items-start gap-3 text-sm text-[#0b1226]/80">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#003366]" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>

            <h3 className="mt-10 text-xl font-bold">{t("piu.programs.detail.careersTitle")}</h3>
            <p className="mt-3 text-sm leading-relaxed text-[#0b1226]/75">{detail.careers}</p>
          </div>

          <aside className="min-w-0">
            <div className="rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5 lg:sticky lg:top-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#003366] text-white">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="text-sm font-semibold">
                  {college?.count} {t("piu.programs.specializationsLabel")}
                </div>
              </div>
              <h3 className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-[#003366]">
                {t("piu.programs.detail.requirementsTitle")}
              </h3>
              <ul className="mt-3 space-y-2">
                {(Array.isArray(requirements) ? requirements : []).map((r) => (
                  <li key={r} className="flex items-start gap-2 text-sm text-[#0b1226]/80">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#003366]" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
              <Button
                asChild
                className="mt-6 min-h-[44px] w-full rounded-full bg-[#c9a84c] text-[#0b1226] hover:bg-[#d8b862]"
              >
                <Link to="/apply">
                  {t("piu.programs.detail.applyCta")} <ArrowUpRight className="ms-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </aside>
        </div>
      </section>

      <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-3xl font-bold md:text-4xl">
            {t("piu.programs.detail.durationTitle")}
          </h2>
          <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((r) => (
              <li key={r.name} className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
                <p className="font-semibold">{r.name}</p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-[#0b1226]/50">{t("programsInfo.colCredits")}</dt>
                    <dd className="min-w-0 text-[#0b1226]/80">{r.credits}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-[#0b1226]/50">{t("programsInfo.colDuration")}</dt>
                    <dd className="min-w-0 text-[#0b1226]/80">{r.duration}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-[#0b1226]/50">{t("programsInfo.colNotes")}</dt>
                    <dd className="min-w-0 text-[#0b1226]/70">{r.note}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <Link
              to="/programs-info"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#003366] hover:text-[#0b1226] hover:underline"
            >
              <BackChevron className="h-4 w-4" />
              {t("piu.programs.detail.backToPrograms")}
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-[#0b1226] py-16 text-white">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">{t("programsInfo.ctaTitle")}</h2>
          <p className="max-w-2xl text-white/70">{t("programsInfo.ctaBody")}</p>
          <Button
            asChild
            size="lg"
            className="rounded-full bg-[#c9a84c] px-8 text-[#0b1226] hover:bg-[#d8b862]"
          >
            <Link to="/apply">
              {t("landing.applyNow")} <ArrowUpRight className="ms-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </PublicShell>
  );
}
