import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BookOpenText,
  Brain,
  Briefcase,
  Cpu,
  Globe2,
  Landmark,
  RadioTower,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { useDirection } from "@/hooks/useDirection";
import {
  COLLEGE_SLUGS,
  DEGREE_LEVEL_TO_PROGRAM_LEVEL,
  FACULTY_CODE_TO_SLUG,
  type CollegeSlug,
} from "@/lib/program-filters";

const ICONS: Record<CollegeSlug, LucideIcon> = {
  "computing-ai": Cpu,
  "business-administration": Briefcase,
  "diplomatic-political": Landmark,
  "media-communication": RadioTower,
  "education-psychology": Brain,
  "humanities-social": Globe2,
  "islamic-studies": BookOpenText,
};

type CollegeCopy = { name: string; count: number };
type CollegeDetail = { tagline: string; overview: string; highlights: string[]; careers: string };
type LiveProgram = { id: string; name_ar: string; name_en: string; degree_level: string | null };

/**
 * Live programme list for one college, read anonymously (both tables carry
 * an anon SELECT policy). The query distinguishes "no rows" from "not
 * readable": an error is surfaced as a temporary-unavailability message and
 * never mistaken for an empty catalogue.
 */
function useCollegePrograms(slug: CollegeSlug | null) {
  return useQuery({
    queryKey: ["public-college-programs", slug],
    enabled: !!slug,
    staleTime: 300_000,
    queryFn: async () => {
      const code = Object.entries(FACULTY_CODE_TO_SLUG).find(([, s]) => s === slug)?.[0];
      if (!code) return [] as LiveProgram[];
      const faculty = await supabase.from("faculties").select("id").eq("code", code).maybeSingle();
      if (faculty.error) throw faculty.error;
      if (!faculty.data) return [] as LiveProgram[];
      const programs = await supabase
        .from("programs")
        .select("id, name_ar, name_en, degree_level")
        .eq("faculty_id", faculty.data.id)
        .order("name_en");
      if (programs.error) throw programs.error;
      return (programs.data ?? []) as LiveProgram[];
    },
  });
}

export function FacultyGrid() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const { rtl } = useDirection();
  const colleges = t("piu.programs.colleges", { returnObjects: true }) as CollegeCopy[];
  const [openSlug, setOpenSlug] = useState<CollegeSlug | null>(null);
  const detail = openSlug
    ? (t(`piu.programs.details.${openSlug}`, { returnObjects: true }) as CollegeDetail)
    : null;
  const programs = useCollegePrograms(openSlug);
  const fmt = new Intl.NumberFormat(isAr ? "ar-SY" : "en-US");

  const grouped = (programs.data ?? []).reduce<Record<string, LiveProgram[]>>((acc, p) => {
    const level = DEGREE_LEVEL_TO_PROGRAM_LEVEL[p.degree_level ?? ""] ?? "certificates";
    (acc[level] ??= []).push(p);
    return acc;
  }, {});
  const levelOrder = ["undergraduate", "masters", "doctorate", "certificates"] as const;

  return (
    <section aria-labelledby="faculties-heading" className="bg-surface">
      <div className="site-container py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h2 id="faculties-heading" className="site-h2 text-brand-ink">
              {t("piu.programs.title")}
            </h2>
            <p className="site-body-lg mt-4 text-ink">{t("piu.programs.sub")}</p>
          </div>
          <Link
            to="/programs-info"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink underline-offset-4 hover:underline"
          >
            {t("faculties.viewAll")}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>

        <ul className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {COLLEGE_SLUGS.map((slug, i) => {
            const copy = colleges[i];
            const Icon = ICONS[slug];
            if (!copy) return null;
            return (
              <li key={slug} className="h-full">
                <button
                  type="button"
                  onClick={() => setOpenSlug(slug)}
                  aria-haspopup="dialog"
                  className="card-lift flex h-full w-full flex-col items-start rounded-xl border border-line bg-paper p-6 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <DualToneIcon icon={Icon} size="lg" />
                  <h3 className="site-h3 mt-5 text-brand-ink">{copy.name}</h3>
                  <p className="mt-2 text-sm text-ink">
                    {fmt.format(copy.count)} {t("piu.programs.specializationsLabel")}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-crimson">
                    {t("faculties.explore")}
                    <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <Sheet open={!!openSlug} onOpenChange={(o) => !o && setOpenSlug(null)}>
        <SheetContent
          side={rtl ? "left" : "right"}
          className="flex w-full flex-col gap-0 overflow-y-auto border-line bg-paper p-0 text-ink sm:max-w-lg"
        >
          {openSlug && detail && (
            <>
              <SheetHeader className="border-b border-line p-6 text-start">
                <div className="flex items-center gap-3">
                  <DualToneIcon icon={ICONS[openSlug]} />
                  <SheetTitle className="text-start text-xl text-brand-ink">
                    {colleges[COLLEGE_SLUGS.indexOf(openSlug)]?.name}
                  </SheetTitle>
                </div>
                <SheetDescription className="text-start text-sm text-ink">
                  {detail.tagline}
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 space-y-8 p-6">
                <section aria-labelledby="drawer-programs">
                  <h3 id="drawer-programs" className="text-sm font-bold text-brand-ink">
                    {t("faculties.drawer.programs")}
                  </h3>
                  {programs.isPending ? (
                    <div className="mt-3 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  ) : programs.isError ? (
                    <p className="mt-3 text-sm text-ink">{t("faculties.drawer.unavailable")}</p>
                  ) : (programs.data?.length ?? 0) === 0 ? (
                    <p className="mt-3 text-sm text-ink">{t("faculties.drawer.empty")}</p>
                  ) : (
                    <div className="mt-3 space-y-4">
                      {levelOrder.map((level) =>
                        grouped[level]?.length ? (
                          <div key={level}>
                            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
                              {t(`faculties.drawer.levels.${level}`)}
                            </div>
                            <ul className="mt-2 space-y-1.5 text-sm text-ink">
                              {grouped[level].map((p) => (
                                <li key={p.id} className="flex items-start gap-2">
                                  <span
                                    aria-hidden
                                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand"
                                  />
                                  {isAr ? p.name_ar : p.name_en}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null,
                      )}
                    </div>
                  )}
                </section>

                <section aria-labelledby="drawer-highlights">
                  <h3 id="drawer-highlights" className="text-sm font-bold text-brand-ink">
                    {t("faculties.drawer.highlights")}
                  </h3>
                  <ul className="mt-3 space-y-1.5 text-sm text-ink">
                    {detail.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <span
                          aria-hidden
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson"
                        />
                        {h}
                      </li>
                    ))}
                  </ul>
                </section>

                <section aria-labelledby="drawer-careers">
                  <h3 id="drawer-careers" className="text-sm font-bold text-brand-ink">
                    {t("faculties.drawer.careers")}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-ink">{detail.careers}</p>
                </section>
              </div>

              <div className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-paper p-4 sm:flex-row">
                <Button asChild variant="brand" className="flex-1">
                  <Link to="/programs-info/$programId" params={{ programId: openSlug }}>
                    {t("landing.viewSchool")}
                  </Link>
                </Button>
                <Button asChild variant="brandOutline" className="flex-1">
                  <Link to="/apply" search={{ college: openSlug }}>
                    {t("landing.applyNow")}
                  </Link>
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}
