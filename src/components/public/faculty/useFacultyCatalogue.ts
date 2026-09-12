/**
 * Live catalogue read for one faculty page.
 *
 * Both `faculties` and `programs` carry an anonymous SELECT policy, so the
 * public page reads them directly. An error is surfaced as "temporarily
 * unavailable" and never presented as an empty catalogue.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  DEGREE_LEVEL_TO_PROGRAM_LEVEL,
  FACULTY_CODE_TO_SLUG,
  type CollegeSlug,
  type ProgramLevel,
} from "@/lib/program-filters";

export type CataloguedProgram = {
  id: string;
  name_ar: string;
  name_en: string;
  degree_level: string | null;
};

export const FACULTY_LEVEL_ORDER: readonly ProgramLevel[] = [
  "undergraduate",
  "masters",
  "doctorate",
  "certificates",
];

export function useFacultyCatalogue(slug: CollegeSlug) {
  const query = useQuery({
    queryKey: ["public-faculty-catalogue", slug],
    staleTime: 300_000,
    queryFn: async () => {
      const code = Object.entries(FACULTY_CODE_TO_SLUG).find(([, s]) => s === slug)?.[0];
      if (!code) return [] as CataloguedProgram[];
      const faculty = await supabase.from("faculties").select("id").eq("code", code).maybeSingle();
      if (faculty.error) throw faculty.error;
      if (!faculty.data) return [] as CataloguedProgram[];
      const programs = await supabase
        .from("programs")
        .select("id, name_ar, name_en, degree_level")
        .eq("faculty_id", faculty.data.id)
        .order("name_en");
      if (programs.error) throw programs.error;
      return (programs.data ?? []) as CataloguedProgram[];
    },
  });

  const programs = query.data ?? [];
  const byLevel = programs.reduce<Partial<Record<ProgramLevel, CataloguedProgram[]>>>((acc, p) => {
    const level = DEGREE_LEVEL_TO_PROGRAM_LEVEL[p.degree_level ?? ""] ?? "certificates";
    (acc[level] ??= []).push(p);
    return acc;
  }, {});

  return {
    programs,
    byLevel,
    isPending: query.isPending,
    isError: query.isError,
  };
}
