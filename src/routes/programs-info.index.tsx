import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, GraduationCap, X } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import Masonry, { type MasonryItem } from "@/components/public/Masonry";
import CollegeDialog, { type CollegeDialogContent } from "@/components/public/CollegeDialog";
import communityImg from "@/assets/community.jpg";
import campusLifeImg from "@/assets/campus-life.jpg";
import leadershipImg from "@/assets/leadership.jpg";
import researchImg from "@/assets/research.jpg";
import graduationImg from "@/assets/graduation.jpg";
import businessImg from "@/assets/business.jpg";
import {
  COLLEGE_SLUGS,
  LEVEL_MATRIX_INDICES,
  PROGRAM_LEVELS,
  type CollegeSlug,
  type ProgramLevel,
} from "@/lib/program-filters";

// Rotated across colleges for the dialog's single image — generic
// campus/academic-life photography, not claimed as that college's own.
const DIALOG_IMAGE_POOL = [
  communityImg,
  campusLifeImg,
  leadershipImg,
  researchImg,
  graduationImg,
  businessImg,
];

type ProgramsSearch = { level?: ProgramLevel; college?: CollegeSlug };

export const Route = createFileRoute("/programs-info/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProgramsPage,
  // Unknown values fall back to unfiltered — never throw.
  validateSearch: (search: Record<string, unknown>): ProgramsSearch => {
    const out: ProgramsSearch = {};
    const level = String(search.level ?? "");
    const college = String(search.college ?? "");
    if ((PROGRAM_LEVELS as readonly string[]).includes(level)) out.level = level as ProgramLevel;
    if ((COLLEGE_SLUGS as readonly string[]).includes(college))
      out.college = college as CollegeSlug;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Programs — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Seven colleges, dozens of specializations across Diploma, Bachelor's, Master's, and Doctorate at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "Programs at PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Explore seven colleges and full degree tracks — Diploma, Bachelor's, Master's, Doctorate.",
      },
    ],
  }),
});

type College = { slug: string; name: string; count: number };
type MatrixRow = { name: string; credits: string; duration: string; note: string };
type CollegeDetail = { tagline: string; overview: string; highlights: string[]; careers: string };

// Card height is derived from content: text length keeps the footer gap from
// looking cramped or empty, and specialization count (which genuinely spans
// 4-14 across colleges) drives real masonry variety — college titles and
// taglines alone are too similar in length to produce a visible spread.
function estimateCardHeight(title: string, tagline: string | undefined, count: number): number {
  const titleLines = Math.ceil(title.length / 24);
  const taglineLines = tagline ? Math.ceil(tagline.length / 40) : 0;
  const base = 150; // icon + spacing + footer row
  const height = base + titleLines * 30 + taglineLines * 22 + Math.min(count, 20) * 5;
  return Math.max(240, Math.min(360, height));
}

function ProgramsPage() {
  const { t } = useTranslation();
  // CMS ("programs" slug) overrides the hero copy and can prepend prose; the
  // college cards and degree matrix stay functional regardless.
  const cms = useCmsPage("programs");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  // Dialog content stays keyed to the last-selected slug (not cleared on
  // close) so the sheet keeps showing its content while it animates away,
  // instead of the text vanishing mid-close.
  const [selectedSlug, setSelectedSlug] = useState<CollegeSlug | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Defensive: unknown values coming from the URL degrade to "no filter".
  const level = (PROGRAM_LEVELS as readonly string[]).includes(String(search.level))
    ? (search.level as ProgramLevel)
    : undefined;
  const college = (COLLEGE_SLUGS as readonly string[]).includes(String(search.college))
    ? (search.college as CollegeSlug)
    : undefined;

  // QA v1.2 item 15: simple college + degree-level dropdowns drive the URL
  // search params, so filtered views stay shareable/bookmarkable.
  const setFilter = (patch: ProgramsSearch) =>
    void navigate({
      to: "/programs-info",
      search: { level: patch.level ?? level, college: patch.college ?? college },
      replace: true,
    });
  const rawColleges = t("piu.programs.colleges", { returnObjects: true }) as College[];
  const rawMatrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  const colleges = Array.isArray(rawColleges) ? rawColleges : [];
  const matrix = Array.isArray(rawMatrix) ? rawMatrix : [];

  // Each college's slug now comes from its own i18n entry rather than being
  // paired positionally with COLLEGE_SLUGS — a reorder or resize on either
  // side used to silently mismatch names to slugs (this already happened
  // once with the program matrix). Entries with an unrecognized slug are
  // dropped defensively rather than shown under a wrong/broken link.
  const collegeList: (College & { slug: CollegeSlug })[] = colleges.filter(
    (c): c is College & { slug: CollegeSlug } =>
      (COLLEGE_SLUGS as readonly string[]).includes(c.slug),
  );
  const visibleColleges = college ? collegeList.filter((c) => c.slug === college) : collegeList;
  const visibleMatrix = level
    ? (LEVEL_MATRIX_INDICES[level] ?? []).map((i) => matrix[i]).filter(Boolean)
    : matrix;
  const activeCollegeName = collegeList.find((c) => c.slug === college)?.name;

  const masonryItems: MasonryItem[] = visibleColleges.map((c) => {
    const detail = t(`piu.programs.details.${c.slug}`, { returnObjects: true }) as
      | CollegeDetail
      | undefined;
    return {
      id: c.slug,
      height: estimateCardHeight(c.name, detail?.tagline, c.count),
      href: `/programs-info/${c.slug}`,
      onClick: () => {
        setSelectedSlug(c.slug);
        setDialogOpen(true);
      },
      content: (
        <div className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-surface p-6 shadow-md ring-1 ring-line transition-all duration-300 hover:bg-paper hover:shadow-2xl hover:ring-transparent">
          <span className="pointer-events-none absolute inset-0 z-10 rounded-2xl border-2 border-brand opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-brand text-white transition-transform duration-300 group-hover:scale-110">
              <GraduationCap className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold leading-tight text-brand-ink">{c.name}</h3>
            {detail?.tagline && (
              <p className="mt-2 text-sm leading-relaxed text-ink line-clamp-4">
                {detail.tagline}
              </p>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-sm text-ink">
              <span className="font-semibold text-brand-ink">{c.count}</span>{" "}
              {t("piu.programs.specializationsLabel")}
            </p>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-ink transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </div>
      ),
    };
  });

  const selectedCollege = selectedSlug
    ? collegeList.find((c) => c.slug === selectedSlug)
    : undefined;
  const selectedDetail = selectedSlug
    ? (t(`piu.programs.details.${selectedSlug}`, { returnObjects: true }) as
        | CollegeDetail
        | undefined)
    : undefined;
  const requirements = t("piu.programs.detail.requirements", {
    returnObjects: true,
  }) as string[];

  let dialogContent: CollegeDialogContent | null = null;
  if (selectedCollege && selectedDetail) {
    const imgIndex = COLLEGE_SLUGS.indexOf(selectedCollege.slug);
    dialogContent = {
      sheetTitle: selectedCollege.name,
      sheetText: selectedDetail.tagline,
      overviewLabel: t("piu.programs.detail.overviewTitle"),
      overview: selectedDetail.overview,
      actionLabel: t("piu.programs.detail.applyCta"),
      listLabel: t("piu.programs.detail.curriculumTitle"),
      listItems: Array.isArray(selectedDetail.highlights) ? selectedDetail.highlights : [],
      requirementsLabel: t("piu.programs.detail.requirementsTitle"),
      requirementItems: Array.isArray(requirements) ? requirements : [],
      careersLabel: t("piu.programs.detail.careersTitle"),
      careersText: selectedDetail.careers,
      sheetImage: {
        src: DIALOG_IMAGE_POOL[imgIndex % DIALOG_IMAGE_POOL.length],
        alt: selectedCollege.name,
      },
      durationLabel: t("piu.programs.detail.durationTitle"),
      durationRows: Array.isArray(matrix) ? matrix : [],
    };
  }

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.programs")}
        title={cms.title ?? t("piu.programs.title")}
        subtitle={cms.excerpt ?? t("piu.programs.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      {/* Filter bar: always visible so visitors can narrow the catalog. */}
      <section className="border-b border-line bg-paper px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-ink/80">
            {t("programsInfo.filtersLabel")}
          </span>
          <Select
            value={college ?? "all"}
            onValueChange={(v) =>
              setFilter({ college: v === "all" ? undefined : (v as CollegeSlug), level })
            }
          >
            <SelectTrigger className="w-56 border-line bg-paper text-foreground">
              <SelectValue placeholder={t("programsInfo.allColleges")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("programsInfo.allColleges")}</SelectItem>
              {collegeList.map((c) => (
                <SelectItem key={c.slug} value={c.slug}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={level ?? "all"}
            onValueChange={(v) =>
              setFilter({ level: v === "all" ? undefined : (v as ProgramLevel), college })
            }
          >
            <SelectTrigger className="w-56 border-line bg-paper text-foreground">
              <SelectValue placeholder={t("programsInfo.allLevels")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("programsInfo.allLevels")}</SelectItem>
              {PROGRAM_LEVELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {t(`programsInfo.levels.${l}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {cms.body ? (
        <section className="bg-paper py-16 text-brand-ink md:py-20">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-ink" value={cms.body} />
          </div>
        </section>
      ) : null}

      {(level || college) && (
        <section className="border-b border-line bg-paper px-6 py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-ink/80">
              {t("programsInfo.filtersLabel")}
            </span>
            {level && (
              <FilterChip
                label={`${t("programsInfo.levelChip")}: ${t(`programsInfo.levels.${level}`)}`}
                removeTo={{ college }}
                removeLabel={t("programsInfo.removeFilter")}
              />
            )}
            {college && (
              <FilterChip
                label={`${t("programsInfo.collegeChip")}: ${activeCollegeName ?? college}`}
                removeTo={{ level }}
                removeLabel={t("programsInfo.removeFilter")}
              />
            )}
            <Link
              to="/programs-info"
              search={{}}
              className="ms-auto text-xs font-semibold text-brand-ink hover:underline"
            >
              {t("programsInfo.clearAll")}
            </Link>
          </div>
        </section>
      )}

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <Masonry items={masonryItems} focusOnHover hoverScale={1.05} />
        </div>
      </section>

      <section className="bg-surface py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="site-h2">{t("piu.programs.degreeMatrixTitle")}</h2>
          {/* Mobile: stacked cards (a 4-column table overflows narrow screens). */}
          <ul className="mt-8 space-y-3 md:hidden">
            {visibleMatrix.map((r) => (
              <li
                key={r.name}
                className="rounded-2xl bg-paper p-4 ring-1 ring-black/5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
              >
                <p className="font-semibold">{r.name}</p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-ink/80">{t("programsInfo.colCredits")}</dt>
                    <dd className="min-w-0 text-ink">{r.credits}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-ink/80">{t("programsInfo.colDuration")}</dt>
                    <dd className="min-w-0 text-ink">{r.duration}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-ink/80">{t("programsInfo.colNotes")}</dt>
                    <dd className="min-w-0 text-ink">{r.note}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>

          <div className="mt-8 hidden overflow-hidden rounded-2xl bg-paper ring-1 ring-black/5 md:block">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead className="bg-brand text-white">
                <tr className="text-start">
                  <th className="px-4 py-3 text-start">{t("programsInfo.colProgram")}</th>
                  <th className="px-4 py-3 text-start">{t("programsInfo.colCredits")}</th>
                  <th className="px-4 py-3 text-start">{t("programsInfo.colDuration")}</th>
                  <th className="px-4 py-3 text-start">{t("programsInfo.colNotes")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleMatrix.map((r, i) => (
                  <tr
                    key={r.name}
                    className={`relative transition-transform duration-200 hover:-translate-y-0.5 hover:z-10 hover:shadow-[0_8px_16px_-8px_rgba(0,0,0,0.25)] ${
                      i % 2 ? "bg-surface" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold">{r.name}</td>
                    <td className="px-4 py-3 text-ink">{r.credits}</td>
                    <td className="px-4 py-3 text-ink">{r.duration}</td>
                    <td className="px-4 py-3 text-ink/80">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-16 md:py-20">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-6 text-center">
          <h2 className="site-h2 text-brand-ink">{t("programsInfo.ctaTitle")}</h2>
          <p className="site-body max-w-2xl text-ink">{t("programsInfo.ctaBody")}</p>
          <Button asChild size="lg" variant="brand" className="px-8">
            <Link to="/apply">
              {t("landing.applyNow")} <ArrowUpRight className="ms-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      {dialogContent && (
        <CollegeDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          onAction={() => {
            setDialogOpen(false);
            void navigate({ to: "/apply" });
          }}
          {...dialogContent}
        />
      )}
    </PublicShell>
  );
}

function FilterChip({
  label,
  removeTo,
  removeLabel,
}: {
  label: string;
  removeTo: ProgramsSearch;
  removeLabel: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-lg bg-brand/10 px-3 py-1 text-xs font-medium text-brand-ink">
      {label}
      <Link
        to="/programs-info"
        search={removeTo}
        aria-label={`${removeLabel}: ${label}`}
        className="rounded-md p-0.5 text-brand-ink/80 hover:bg-brand/15 hover:text-brand-ink"
      >
        <X className="h-3 w-3" />
      </Link>
    </span>
  );
}
