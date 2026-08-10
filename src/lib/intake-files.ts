/**
 * Single source of truth for intake document rules.
 *
 * This table drives UI copy, client-side checks, server-side re-validation,
 * error text and tests. A rule is never restated anywhere else: adding or
 * relaxing a category happens here once.
 */

export const INTAKE_FILE_CATEGORIES = [
  "profile_photo",
  "national_id_scan",
  "academic_certificate",
  "experience_certificate",
  "resume",
] as const;

export type IntakeFileCategory = (typeof INTAKE_FILE_CATEGORIES)[number];

export interface IntakeFileRule {
  category: IntakeFileCategory;
  required: boolean;
  /** More than one file may be attached to this category. */
  multiple: boolean;
  minFiles: number;
  maxFiles: number;
  mimeTypes: readonly string[];
  extensions: readonly string[];
  maxBytes: number;
}

const MB = 1024 * 1024;

const IMAGE_MIME = ["image/jpeg", "image/png"] as const;
const DOC_MIME = ["application/pdf", "image/jpeg", "image/png"] as const;

export const INTAKE_FILE_RULES: Record<IntakeFileCategory, IntakeFileRule> = {
  profile_photo: {
    category: "profile_photo",
    required: true,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    mimeTypes: IMAGE_MIME,
    extensions: ["jpg", "jpeg", "png"],
    maxBytes: 5 * MB,
  },
  national_id_scan: {
    category: "national_id_scan",
    required: true,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    mimeTypes: DOC_MIME,
    extensions: ["pdf", "jpg", "jpeg", "png"],
    maxBytes: 10 * MB,
  },
  academic_certificate: {
    category: "academic_certificate",
    required: true,
    multiple: true,
    minFiles: 1,
    maxFiles: 5,
    mimeTypes: DOC_MIME,
    extensions: ["pdf", "jpg", "jpeg", "png"],
    maxBytes: 10 * MB,
  },
  experience_certificate: {
    category: "experience_certificate",
    required: false,
    multiple: true,
    minFiles: 0,
    maxFiles: 5,
    mimeTypes: DOC_MIME,
    extensions: ["pdf", "jpg", "jpeg", "png"],
    maxBytes: 10 * MB,
  },
  resume: {
    category: "resume",
    required: false,
    multiple: false,
    minFiles: 0,
    maxFiles: 1,
    mimeTypes: [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    extensions: ["pdf", "docx"],
    maxBytes: 10 * MB,
  },
};

export function ruleFor(category: IntakeFileCategory): IntakeFileRule {
  return INTAKE_FILE_RULES[category];
}

/** `accept` attribute value for a file input, derived from the same rule. */
export function acceptFor(category: IntakeFileCategory): string {
  return ruleFor(category).mimeTypes.join(",");
}

export function extensionOf(filename: string): string {
  const i = filename.lastIndexOf(".");
  return i < 0 ? "" : filename.slice(i + 1).toLowerCase();
}

export type IntakeFileIssue =
  | "type_not_allowed"
  | "extension_not_allowed"
  | "too_large"
  | "too_many"
  | "required";

export interface IntakeFileDescriptor {
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  storageRef?: string;
}

/** Validates one file against its category. Returns null when acceptable. */
export function checkIntakeFile(
  category: IntakeFileCategory,
  file: { name: string; type: string; size: number },
): IntakeFileIssue | null {
  const rule = ruleFor(category);
  // Never trust the extension alone, and never trust the MIME alone either.
  if (!rule.mimeTypes.includes(file.type)) return "type_not_allowed";
  if (!rule.extensions.includes(extensionOf(file.name))) return "extension_not_allowed";
  if (file.size > rule.maxBytes) return "too_large";
  return null;
}

/** Validates a whole category manifest, as submitted. */
export function checkIntakeManifest(
  category: IntakeFileCategory,
  files: readonly IntakeFileDescriptor[],
): IntakeFileIssue | null {
  const rule = ruleFor(category);
  if (files.length < rule.minFiles) return "required";
  if (files.length > rule.maxFiles) return "too_many";
  for (const f of files) {
    const issue = checkIntakeFile(category, {
      name: f.originalFilename,
      type: f.mimeType,
      size: f.sizeBytes,
    });
    if (issue) return issue;
  }
  return null;
}
