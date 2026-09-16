import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Reveal } from "@/components/common/Reveal";
import { EmptyState } from "@/components/common/EmptyState";
import { FACULTY_PROFILES } from "@/lib/faculty-profile";
import {
  DEGREE_LEVEL_TO_PROGRAM_LEVEL,
  FACULTY_CODE_TO_SLUG,
  type CollegeSlug,
  type ProgramLevel,
} from "@/lib/program-filters";

type CollegeCopy = { name: string; count: number };

/**
 * "Which colleges offer this degree level" tiles, read from the live
 * catalogue so the programme pages and the college pages can never disagree.
 *
 * A read error and an empty catalogue are shown differently: the first is a
 * temporary-unavailability message, the second states plainly that no
 * programme is recorded at this level yet. Neither invents a college list.
 */
export function DegreeColleges({ level }: { level: ProgramLevel }) {
  const { t } = useTranslation();
  const colleges = t("piu.programs.colleges", { returnObjects: true }) as CollegeCopy[];

  const query = useQuery({
    queryKey: ["degree-colleges", level],
    staleTime: 300_000,
    queryFn: async () => {
      const rows = await supabase
        .from("programs")
        .select("degree_level, faculties!inner(code)")
        .order("degree_level");
      if (rows.error) throw rows.error;
      const slugs = new Set<CollegeSlug>();
      for (const row of (rows.data ?? []) as Array<{
        degree_level: string | null;
        faculties: { code: string | null } | null;
      }>) {
        if (DEGREE_LEVEL_TO_PROGRAM_LEVEL[row.degree_level ?? ""] !== level) continue;
        const slug = FACULTY_CODE_TO_SLUG[row.faculties?.code ?? ""];
        if (slug) slugs.add(slug);
      }
      return Array.from(slugs);
    },
  });

  return (
    <section aria-labelledby={`degree-colleges-${level}`} className="bg-surface">
      <div className="site-container py-16 md:py-24">
        <Reveal>
          <h2 id={`degree-colleges-${level}`} className="site-h2 text-brand-ink">
            {t("degreeColleges.title")}
          </h2>
          <p className="site-body mt-3 max-w-2xl text-ink/80">{t("degreeColleges.subtitle")}</p>
        </Reveal>

        {query.isError ? (
          <p className="mt-8 text-sm text-ink/70">{t("degreeColleges.unavailable")}</p>
        ) : query.data && query.data.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              title={t("degreeColleges.emptyTitle")}
              description={t("degreeColleges.emptyBody")}
            />

          </div>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(query.data ?? []).map((slug, i) => {
              const profile = FACULTY_PROFILES[slug];
              const Icon = profile.icon;
              const index = Object.keys(FACULTY_PROFILES).indexOf(slug);
              const name = colleges[index]?.name ?? profile.code;
              return (
                <li key={slug}>
                  <Reveal delay={i * 60}>
                    <Link
                      to="/programs-info/$programId"
                      params={{ programId: slug }}
                      className="group flex h-full items-center gap-3 rounded-2xl bg-paper p-5 ring-1 ring-black/5 transition-shadow hover:shadow-[var(--shadow-brand-md)]"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                        <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-brand-ink">{name}</span>
                        <span className="block text-xs text-ink/70">{profile.code}</span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-brand transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
