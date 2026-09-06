/**
 * Substitute-eligibility contracts (leave → timetable, Phase 2).
 *
 * Eligibility is data, not a guess: a course declares the competencies it needs,
 * a teacher or trainer holds verified competencies, and a substitute suggestion
 * is the intersection of the two minus anyone who is on leave themselves or
 * already teaching at that hour.
 */
import { z } from "zod";

export const COMPETENCY_CODES = [
  "management",
  "marketing_sales",
  "software_engineering",
  "database_systems",
  "networking_infrastructure",
] as const;

export const CompetencyCode = z.enum(COMPETENCY_CODES);
export type CompetencyCodeValue = z.infer<typeof CompetencyCode>;

export const SetInstructorCompetenciesInput = z.object({
  userId: z.string().uuid(),
  competencies: z.array(CompetencyCode).max(COMPETENCY_CODES.length),
  note: z.string().trim().max(500).optional(),
});
export type SetInstructorCompetenciesValue = z.infer<typeof SetInstructorCompetenciesInput>;

export const SetCourseCompetenciesInput = z.object({
  courseId: z.string().uuid(),
  competencies: z.array(CompetencyCode).max(COMPETENCY_CODES.length),
});
export type SetCourseCompetenciesValue = z.infer<typeof SetCourseCompetenciesInput>;

export const SuggestSubstitutesInput = z.object({ taskId: z.string().uuid() });
export type SuggestSubstitutesValue = z.infer<typeof SuggestSubstitutesInput>;

export type SubstituteSuggestion = {
  userId: string;
  fullName: string;
  competencyMatch: boolean;
  taughtBefore: boolean;
  matchedCompetencies: CompetencyCodeValue[];
  score: number;
};
