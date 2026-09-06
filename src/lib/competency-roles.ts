/**
 * Client-safe copy of the roles allowed to curate the qualification registers.
 * Kept separate from `competencies.server.ts` so browser code never pulls the
 * server module into its bundle. The database is still the authority
 * (`private.is_competency_curator`); this only decides what the UI offers.
 */
export const COMPETENCY_CURATOR_ROLES = [
  "super_admin",
  "admin",
  "registrar",
  "department_head",
  "dean",
] as const;
