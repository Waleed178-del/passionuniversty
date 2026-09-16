/**
 * Live catalogue read for one faculty page.
 *
 * Thin wrapper over the shared public catalogue so the college page and the
 * degree pages are always derived from the same rows.
 */
import { useCollegeCatalogue } from "@/lib/useCatalogue";
import { CATALOGUE_LEVEL_ORDER, type CatalogueProgram } from "@/lib/catalogue-pairs";
import type { CollegeSlug, ProgramLevel } from "@/lib/program-filters";

export type CataloguedProgram = CatalogueProgram;

export const FACULTY_LEVEL_ORDER: readonly ProgramLevel[] = CATALOGUE_LEVEL_ORDER;

export function useFacultyCatalogue(slug: CollegeSlug) {
  const { programs, byLevel, isPending, isError } = useCollegeCatalogue(slug);
  return { programs, byLevel, isPending, isError };
}
