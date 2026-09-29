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
import { useState } from "react";
import { ProgramDetailDialog } from "@/components/public/ProgramDetailDialog";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsCover, useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import {
  COLLEGE_SLUGS,
  LEVEL_MATRIX_INDICES,
  PROGRAM_LEVELS,
  type CollegeSlug,
  type ProgramLevel,
} from "@/lib/program-filters";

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

type College = { name: string; count: number };
type MatrixRow = { name: string; credits: string; duration: string; note: string };

function ProgramsPage() {
  const { t } = useTranslation();
  // CMS ("programs" slug) overrides the hero copy and can prepend prose; the
  // college cards and degree matrix stay functional regardless.
  const cms = useCmsPage("programs");
  const cover = useCmsCover(cms.page);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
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

  const collegeList = colleges.map((c, i) => ({ ...c, slug: COLLEGE_SLUGS[i] }));
  const visibleColleges = college ? collegeList.filter((c) => c.slug === college) : collegeList;
  const visibleMatrix = level
    ? (LEVEL_MATRIX_INDICES[level] ?? []).map((i) => matrix[i]).filter(Boolean)
    : matrix;
  const [openSlug, setOpenSlug] = useState<CollegeSlug | null>(null);
  const activeCollegeName = collegeList.find((c) => c.slug === college)?.name;

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.programs")}
        title={cms.title ?? t("piu.programs.title")}
        subtitle={cms.excerpt ?? t("piu.programs.sub")}
        imageUrl={cover.url}
        imageAlt={cover.altEn || cover.altAr}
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
          <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))]">
            {visibleColleges.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => setOpenSlug(c.slug)}
                className="block rounded-xl bg-surface p-6 text-start ring-1 ring-line transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[var(--shadow-brand-md)] hover:ring-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand motion-reduce:transition-none"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-brand text-white">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold leading-tight">{c.name}</h3>
                <p className="mt-3 text-sm text-ink">
                  <span className="font-semibold text-brand-ink">{c.count}</span>{" "}
                  {t("piu.programs.specializationsLabel")}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-crimson">
                  {t("programModal.open")}
                  <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                </span>
              </button>
            ))}
          </div>
          <ProgramDetailDialog
            slug={openSlug}
            name={collegeList.find((c) => c.slug === openSlug)?.name ?? ""}
            onClose={() => setOpenSlug(null)}
          />
        </div>
      </section>

      <section className="bg-surface py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="site-h2">{t("piu.programs.degreeMatrixTitle")}</h2>
          {/* Mobile: stacked cards (a 4-column table overflows narrow screens). */}
          <ul className="mt-8 space-y-3 md:hidden">
            {visibleMatrix.map((r) => (
              <li key={r.name} className="rounded-2xl bg-paper p-4 ring-1 ring-black/5">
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
            <table className="w-full text-sm">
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
                  <tr key={r.name} className={i % 2 ? "bg-surface" : ""}>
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
