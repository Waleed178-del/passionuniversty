/**
 * Public catalogue read shared by the college pages and the degree pages.
 *
 * A single query key backs both directions, so one fetch feeds both views and
 * neither can show a college↔degree pair the other is missing. Read errors are
 * surfaced as "temporarily unavailable" and never as an empty catalogue.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  collegesForLevel,
  normalizeCatalogue,
  programsByLevelForCollege,
  type CatalogueRow,
} from "@/lib/catalogue-pairs";
import type { CollegeSlug, ProgramLevel } from "@/lib/program-filters";

export function usePublicCatalogue() {
  const query = useQuery({
    queryKey: ["public-catalogue"],
    staleTime: 300_000,
    queryFn: async () => {
      const rows = await supabase
        .from("programs")
        .select("id, name_ar, name_en, degree_level, faculties!inner(code)")
        .order("name_en");
      if (rows.error) throw rows.error;
      return normalizeCatalogue((rows.data ?? []) as unknown as CatalogueRow[]);
    },
  });

  return {
    programs: query.data ?? [],
    isPending: query.isPending,
    isError: query.isError,
    isLoaded: query.data !== undefined,
  };
}

/** College-page direction. */
export function useCollegeCatalogue(college: CollegeSlug) {
  const base = usePublicCatalogue();
  return {
    ...base,
    programs: base.programs.filter((p) => p.college === college),
    byLevel: programsByLevelForCollege(base.programs, college),
  };
}

/** Degree-page direction, derived from the same rows. */
export function useLevelColleges(level: ProgramLevel) {
  const base = usePublicCatalogue();
  return { ...base, colleges: collegesForLevel(base.programs, level) };
}
