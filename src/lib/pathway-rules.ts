import type { ProgramLevel } from "@/lib/program-filters";

/**
 * Pathway wizard rules — pure, locale-free.
 *
 * Every output maps to published content in i18n (`wizard.results.*`). The
 * wizard states which entry route applies to a profile; it never promises
 * credit transfer, exemptions or a study duration (gate G3): those decisions
 * belong to the registry after it evaluates the applicant's file.
 */
export type Qualification =
  | "none" // no recognised secondary certificate yet
  | "secondary" // secondary-school certificate
  | "institute" // 2-year technical institute
  | "bachelor"
  | "master";

export type Goal = "professional" | "research";

export type WizardInput = {
  qualification: Qualification;
  /** Only relevant for secondary/institute applicants; optional otherwise. */
  goal?: Goal;
};

export type WizardResult = {
  /** Key under `wizard.results` in i18n. */
  key:
    | "preparatory"
    | "bachelor"
    | "bachelorPriorStudy"
    | "masterEngineering"
    | "masterScience"
    | "doctorateEngineering"
    | "doctorateScience";
  /** Catalogue filter for "browse programmes". */
  level: ProgramLevel;
  /** Index into `piu.programs.matrix` for credits/duration facts. */
  matrixIndex: number;
  /** True when the route depends on a registry evaluation of prior study. */
  registryReview: boolean;
};

export function resolvePathway(input: WizardInput): WizardResult {
  const goal = input.goal ?? "professional";
  switch (input.qualification) {
    case "none":
      return { key: "preparatory", level: "undergraduate", matrixIndex: 0, registryReview: false };
    case "secondary":
      return { key: "bachelor", level: "undergraduate", matrixIndex: 1, registryReview: false };
    case "institute":
      return {
        key: "bachelorPriorStudy",
        level: "undergraduate",
        matrixIndex: 1,
        registryReview: true,
      };
    case "bachelor":
      return goal === "research"
        ? { key: "masterScience", level: "masters", matrixIndex: 3, registryReview: false }
        : { key: "masterEngineering", level: "masters", matrixIndex: 2, registryReview: false };
    case "master":
      return goal === "research"
        ? { key: "doctorateScience", level: "doctorate", matrixIndex: 5, registryReview: false }
        : {
            key: "doctorateEngineering",
            level: "doctorate",
            matrixIndex: 4,
            registryReview: false,
          };
  }
}

/** Whether the goal step applies to a qualification (graduates choose a track). */
export function needsGoalStep(q: Qualification): boolean {
  return q === "bachelor" || q === "master";
}
