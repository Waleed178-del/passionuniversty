/** Validation schemas for the curriculum server functions. */
import { z } from "zod";

const uuid = z.string().uuid();

export const CATEGORY = z.enum(["core", "major", "elective", "general", "capstone"]);

export const ProgramIdInput = z.object({ programId: uuid });

export const UpsertRequirementInput = z.object({
  id: uuid.nullish(),
  programId: uuid,
  courseId: uuid,
  category: CATEGORY.default("core"),
  isRequired: z.boolean().default(true),
  creditsTowardDegree: z.coerce.number().int().min(0).max(30).default(0),
  recommendedTermNumber: z.coerce.number().int().min(1).max(20).nullish(),
});

export const RequirementIdInput = z.object({ requirementId: uuid });

export const CourseIdInput = z.object({ courseId: uuid });

export const UpsertPrereqGroupInput = z.object({
  id: uuid.nullish(),
  courseId: uuid,
  label: z.string().trim().max(120).nullish(),
  logic: z.enum(["all", "any"]).default("all"),
  position: z.coerce.number().int().min(0).max(50).default(0),
  minCreditsCompleted: z.coerce.number().int().min(0).max(300).nullish(),
  minStandingTerm: z.coerce.number().int().min(1).max(20).nullish(),
});

export const GroupIdInput = z.object({ groupId: uuid });

export const AddPrereqItemInput = z.object({
  groupId: uuid,
  prerequisiteCourseId: uuid,
  minGradeLetter: z.string().trim().max(2).nullish(),
  isCorequisite: z.boolean().default(false),
});

export const ItemIdInput = z.object({ itemId: uuid });

export const DegreeAuditInput = z.object({ studentId: uuid.nullish() });

export const EligibilityInput = z.object({
  studentId: uuid,
  courseId: uuid,
});

export const EnrollInput = z.object({
  studentId: uuid,
  courseId: uuid,
  termId: uuid,
  /** Registrars may knowingly waive a failed prerequisite check. */
  override: z.boolean().default(false),
  overrideReason: z.string().trim().max(300).nullish(),
});

export type UpsertRequirementValue = z.infer<typeof UpsertRequirementInput>;
export type UpsertPrereqGroupValue = z.infer<typeof UpsertPrereqGroupInput>;
export type AddPrereqItemValue = z.infer<typeof AddPrereqItemInput>;
export type EnrollValue = z.infer<typeof EnrollInput>;
