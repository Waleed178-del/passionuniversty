/**
 * The application form body, shared by the public intake wizard, the staff
 * "new application" dialog and the CRM edit dialog. One field set means the
 * three surfaces can never drift apart.
 *
 * The public wizard renders a subset per step via the `only` prop; the staff
 * surfaces render every field, which stays the default.
 *
 * Structure follows the official electronic registration form: personal
 * identity (bilingual name parts as written in the passport), the previous
 * academic record, and the target degree/college/specialization. Two rules from
 * that form are enforced here:
 *   - the preliminary-diploma degree hides college and specialization entirely;
 *   - master/doctorate degrees offer "other" with a free-text proposal.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocaleName } from "@/lib/sis";
import { isUnderAge } from "@/lib/admissions-crm.schemas";

export const PRIOR_CERTIFICATE_LEVELS = [
  "basic_education_9",
  "general_secondary",
  "institute",
  "diploma",
  "bachelor",
  "academic_master",
  "professional_master",
  "academic_doctorate",
  "professional_doctorate",
] as const;

export const TARGET_DEGREE_LEVELS = [
  "preliminary_diploma",
  "bachelor",
  "master_qualification",
  "academic_master",
  "doctorate_qualification",
  "academic_doctorate",
] as const;

/** Degrees whose specialization list also offers a free-text "other". */
const OPEN_SPECIALIZATION_DEGREES = new Set<string>([
  "master_qualification",
  "academic_master",
  "doctorate_qualification",
  "academic_doctorate",
]);

/** True when the applicant is younger than 18 on today's date. */
export function requiresGuardian(draft: ApplicationDraft): boolean {
  return isUnderAge(draft.dateOfBirth);
}

/** Sentinel value for the "other" specialization choice. */
export const SPECIALIZATION_OTHER = "__other__";

export type ApplicationDraft = {
  applicantFullName: string;
  firstNameAr: string;
  firstNameEn: string;
  lastNameAr: string;
  lastNameEn: string;
  fatherNameAr: string;
  fatherNameEn: string;
  motherNameAr: string;
  motherNameEn: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantNationalId: string;
  passportNo: string;
  dateOfBirth: string;
  programId: string;
  termId: string;
  gender: "" | "male" | "female" | "other";
  nationality: string;
  physicalAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  previousInstitution: string;
  highSchoolGpa: string;
  priorCertificateLevel: string;
  priorCertificateIssuer: string;
  priorCertificateCollege: string;
  priorCertificateSpecialization: string;
  priorCertificateDate: string;
  priorCertificateAverage: string;
  targetDegreeLevel: string;
  targetFacultyId: string;
  targetSpecializationOther: string;
  docIdentityPath: string;
  docCertificatePath: string;
  docPhotoPath: string;
  guardianFullName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianConsent: boolean;
  nominationSummary: string;
  notes: string;
};

export const emptyDraft: ApplicationDraft = {
  applicantFullName: "",
  firstNameAr: "",
  firstNameEn: "",
  lastNameAr: "",
  lastNameEn: "",
  fatherNameAr: "",
  fatherNameEn: "",
  motherNameAr: "",
  motherNameEn: "",
  applicantEmail: "",
  applicantPhone: "",
  applicantNationalId: "",
  passportNo: "",
  dateOfBirth: "",
  programId: "",
  termId: "",
  gender: "",
  nationality: "",
  physicalAddress: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  emergencyContactRelation: "",
  previousInstitution: "",
  highSchoolGpa: "",
  priorCertificateLevel: "",
  priorCertificateIssuer: "",
  priorCertificateCollege: "",
  priorCertificateSpecialization: "",
  priorCertificateDate: "",
  priorCertificateAverage: "",
  targetDegreeLevel: "",
  targetFacultyId: "",
  targetSpecializationOther: "",
  docIdentityPath: "",
  docCertificatePath: "",
  docPhotoPath: "",
  guardianFullName: "",
  guardianRelation: "",
  guardianPhone: "",
  guardianConsent: false,
  nominationSummary: "",
  notes: "",
};

/**
 * True when college/specialization must not be collected: the preparatory
 * diploma is one unified foundational path, and a ninth-grade certificate can
 * only lead to it.
 */
export function hidesSpecialization(draft: ApplicationDraft): boolean {
  return (
    draft.targetDegreeLevel === "preliminary_diploma" ||
    draft.priorCertificateLevel === "basic_education_9"
  );
}

export function allowsOtherSpecialization(draft: ApplicationDraft): boolean {
  return OPEN_SPECIALIZATION_DEGREES.has(draft.targetDegreeLevel);
}

/** School-level certificates (9th grade, secondary) carry no college or specialization. */
const SCHOOL_CERTIFICATE_LEVELS = new Set(["basic_education_9", "general_secondary"]);

/** True when the prior certificate level requires college + specialization. */
export function priorCertificateNeedsCollege(level: string): boolean {
  return level !== "" && !SCHOOL_CERTIFICATE_LEVELS.has(level);
}

/**
 * Required-field check for the "last certificate" step. Returns the keys of
 * visible required fields that are still empty; empty object means valid.
 */
export function recordStepErrors(
  draft: ApplicationDraft,
  message: string,
): Partial<Record<keyof ApplicationDraft, string>> {
  const errors: Partial<Record<keyof ApplicationDraft, string>> = {};
  const required: Array<keyof ApplicationDraft> = [
    "priorCertificateLevel",
    "priorCertificateIssuer",
    "priorCertificateDate",
    "priorCertificateAverage",
  ];
  if (priorCertificateNeedsCollege(draft.priorCertificateLevel)) {
    required.push("priorCertificateCollege", "priorCertificateSpecialization");
  }
  for (const key of required) {
    if (String(draft[key] ?? "").trim() === "") errors[key] = message;
  }
  return errors;
}

/** The applicant's display name: explicit value first, else the Arabic parts. */
export function composedFullName(draft: ApplicationDraft): string {
  const explicit = draft.applicantFullName.trim();
  if (explicit.length > 0) return explicit;
  return [draft.firstNameAr, draft.fatherNameAr, draft.lastNameAr]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
}

/** Trims the draft into the payload the server schema expects. */
export function draftPayload(draft: ApplicationDraft) {
  const text = (v: string) => {
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : null;
  };
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const diplomaOnly = hidesSpecialization(draft);
  const other = draft.programId === SPECIALIZATION_OTHER;
  const underAge = isUnderAge(draft.dateOfBirth);
  return {
    applicantFullName: composedFullName(draft),
    firstNameAr: text(draft.firstNameAr),
    firstNameEn: text(draft.firstNameEn),
    lastNameAr: text(draft.lastNameAr),
    lastNameEn: text(draft.lastNameEn),
    fatherNameAr: text(draft.fatherNameAr),
    fatherNameEn: text(draft.fatherNameEn),
    motherNameAr: text(draft.motherNameAr),
    motherNameEn: text(draft.motherNameEn),
    applicantEmail: draft.applicantEmail.trim(),
    applicantPhone: draft.applicantPhone.trim(),
    applicantNationalId: text(draft.applicantNationalId),
    passportNo: text(draft.passportNo),
    dateOfBirth: text(draft.dateOfBirth),
    programId: diplomaOnly || other ? null : draft.programId || null,
    termId: draft.termId || null,
    gender: draft.gender === "" ? null : draft.gender,
    nationality: text(draft.nationality),
    physicalAddress: text(draft.physicalAddress),
    emergencyContactName: text(draft.emergencyContactName),
    emergencyContactPhone: text(draft.emergencyContactPhone),
    emergencyContactRelation: text(draft.emergencyContactRelation),
    previousInstitution: text(draft.previousInstitution),
    highSchoolGpa: num(draft.highSchoolGpa),
    priorCertificateLevel: text(draft.priorCertificateLevel),
    priorCertificateIssuer: text(draft.priorCertificateIssuer),
    priorCertificateCollege: priorCertificateNeedsCollege(draft.priorCertificateLevel)
      ? text(draft.priorCertificateCollege)
      : null,
    priorCertificateSpecialization: priorCertificateNeedsCollege(draft.priorCertificateLevel)
      ? text(draft.priorCertificateSpecialization)
      : null,
    priorCertificateDate: text(draft.priorCertificateDate),
    priorCertificateAverage: num(draft.priorCertificateAverage),
    targetDegreeLevel: text(draft.targetDegreeLevel),
    targetFacultyId: diplomaOnly ? null : draft.targetFacultyId || null,
    targetSpecializationOther: !diplomaOnly && other ? text(draft.targetSpecializationOther) : null,
    docIdentityPath: text(draft.docIdentityPath),
    docCertificatePath: text(draft.docCertificatePath),
    docPhotoPath: text(draft.docPhotoPath),
    guardianFullName: underAge ? text(draft.guardianFullName) : null,
    guardianRelation: underAge ? text(draft.guardianRelation) : null,
    guardianPhone: underAge ? text(draft.guardianPhone) : null,
    guardianConsent: underAge ? draft.guardianConsent === true : false,
    nominationSummary: text(draft.nominationSummary),
    notes: text(draft.notes),
  };
}

/** True when the applicant supplied a national ID or a passport number. */
export function hasIdentityNumber(draft: ApplicationDraft): boolean {
  return draft.applicantNationalId.trim().length > 0 || draft.passportNo.trim().length > 0;
}

/**
 * An under-age applicant cannot submit without a named guardian, a relation, a
 * phone number and an explicit consent tick. Mirrors the server schema and the
 * database trigger.
 */
export function guardianBlockComplete(draft: ApplicationDraft): boolean {
  if (!requiresGuardian(draft)) return true;
  return (
    draft.guardianFullName.trim().length >= 3 &&
    draft.guardianRelation.trim().length > 0 &&
    draft.guardianPhone.trim().length >= 7 &&
    draft.guardianConsent === true
  );
}

/**
 * Minimal client-side guard; the server schema stays the real contract.
 *
 * `staffEdit` relaxes the intake-only rules: an existing row never sends the
 * stored national ID back to the browser, and legacy rows may predate the
 * guardian block, so requiring either would permanently disable Save.
 */
export function draftIsComplete(
  draft: ApplicationDraft,
  options?: { staffEdit?: boolean },
): boolean {
  const base =
    composedFullName(draft).length >= 3 &&
    /.+@.+\..+/.test(draft.applicantEmail.trim()) &&
    draft.applicantPhone.trim().length >= 7;
  if (options?.staffEdit) return base;
  return base && hasIdentityNumber(draft) && guardianBlockComplete(draft);
}

export type Named = { id: string; name_ar: string; name_en: string; faculty_id?: string | null };

export function ApplicationFields({
  value,
  onChange,
  programs,
  terms,
  faculties = [],
  only,
  errors,
}: {
  value: ApplicationDraft;
  onChange: (next: ApplicationDraft) => void;
  programs: Named[];
  terms: Named[];
  faculties?: Named[];
  /** Render only these fields, in this order. Defaults to all of them. */
  only?: Array<keyof ApplicationDraft>;
  /** Field keys to flag as required-but-empty, shown under each field. */
  errors?: Partial<Record<keyof ApplicationDraft, string>>;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const set = (patch: Partial<ApplicationDraft>) => onChange({ ...value, ...patch });

  const field = (key: keyof ApplicationDraft, label: string, control: ReactNode, wide = false) => {
    const error = errors?.[key];
    return (
      <div key={key} className={wide ? "sm:col-span-2" : undefined}>
        <Label>{label}</Label>
        {control}
        {error ? (
          <p role="alert" className="mt-1 text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  const textField = (key: keyof ApplicationDraft, label: string, wide = false, type?: string) =>
    field(
      key,
      label,
      <Input
        type={type}
        value={value[key] as string}
        onChange={(e) => set({ [key]: e.target.value } as Partial<ApplicationDraft>)}
      />,
      wide,
    );

  const diplomaOnly = hidesSpecialization(value);
  const underAgeApplicant = requiresGuardian(value);
  const facultyPrograms = value.targetFacultyId
    ? programs.filter((p) => p.faculty_id === value.targetFacultyId)
    : programs;

  // Document uploads live on the public wizard only, so they are not part of
  // this shared field map.
  const fields: Record<
    Exclude<keyof ApplicationDraft, "docIdentityPath" | "docCertificatePath" | "docPhotoPath">,
    ReactNode
  > = {
    applicantFullName: textField("applicantFullName", t("crm.fullName"), true),
    firstNameAr: textField("firstNameAr", t("crm.firstNameAr")),
    firstNameEn: textField("firstNameEn", t("crm.firstNameEn")),
    lastNameAr: textField("lastNameAr", t("crm.lastNameAr")),
    lastNameEn: textField("lastNameEn", t("crm.lastNameEn")),
    fatherNameAr: textField("fatherNameAr", t("crm.fatherNameAr")),
    fatherNameEn: textField("fatherNameEn", t("crm.fatherNameEn")),
    motherNameAr: textField("motherNameAr", t("crm.motherNameAr")),
    motherNameEn: textField("motherNameEn", t("crm.motherNameEn")),
    applicantEmail: textField("applicantEmail", t("crm.email"), false, "email"),
    applicantPhone: textField("applicantPhone", t("crm.phone")),
    applicantNationalId: textField("applicantNationalId", t("crm.nationalId")),
    passportNo: textField("passportNo", t("crm.passportNo")),
    dateOfBirth: textField("dateOfBirth", t("crm.dateOfBirth"), false, "date"),
    nationality: textField("nationality", t("crm.nationality")),
    targetDegreeLevel: field(
      "targetDegreeLevel",
      t("crm.targetDegree"),
      <Select
        value={value.targetDegreeLevel}
        onValueChange={(v) =>
          set(
            v === "preliminary_diploma"
              ? {
                  targetDegreeLevel: v,
                  targetFacultyId: "",
                  programId: "",
                  targetSpecializationOther: "",
                }
              : { targetDegreeLevel: v },
          )
        }
      >
        <SelectTrigger>
          <SelectValue placeholder={t("crm.selectTargetDegree")} />
        </SelectTrigger>
        <SelectContent>
          {TARGET_DEGREE_LEVELS.map((level) => (
            <SelectItem key={level} value={level}>
              {t(`crm.targetDegree_${level}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    ),
    targetFacultyId: diplomaOnly
      ? null
      : field(
          "targetFacultyId",
          t("crm.faculty"),
          <Select
            value={value.targetFacultyId}
            onValueChange={(v) => set({ targetFacultyId: v, programId: "" })}
          >
            <SelectTrigger>
              <SelectValue placeholder={t("crm.selectFaculty")} />
            </SelectTrigger>
            <SelectContent>
              {faculties.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {pick({ name_en: f.name_en, name_ar: f.name_ar })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
        ),
    programId: diplomaOnly
      ? null
      : field(
          "programId",
          t("crm.specialization"),
          <Select value={value.programId} onValueChange={(v) => set({ programId: v })}>
            <SelectTrigger>
              <SelectValue placeholder={t("crm.selectSpecialization")} />
            </SelectTrigger>
            <SelectContent>
              {facultyPrograms.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {pick({ name_en: p.name_en, name_ar: p.name_ar })}
                </SelectItem>
              ))}
              {allowsOtherSpecialization(value) ? (
                <SelectItem value={SPECIALIZATION_OTHER}>{t("crm.specializationOther")}</SelectItem>
              ) : null}
            </SelectContent>
          </Select>,
        ),
    targetSpecializationOther:
      !diplomaOnly && value.programId === SPECIALIZATION_OTHER
        ? textField("targetSpecializationOther", t("crm.specializationProposed"), true)
        : null,
    termId: field(
      "termId",
      t("crm.term"),
      <Select value={value.termId} onValueChange={(v) => set({ termId: v })}>
        <SelectTrigger>
          <SelectValue placeholder={t("crm.selectTerm")} />
        </SelectTrigger>
        <SelectContent>
          {terms.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {pick({ name_en: s.name_en, name_ar: s.name_ar })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    ),
    gender: field(
      "gender",
      t("crm.gender"),
      <Select
        value={value.gender}
        onValueChange={(v) => set({ gender: v as ApplicationDraft["gender"] })}
      >
        <SelectTrigger>
          <SelectValue placeholder={t("crm.gender")} />
        </SelectTrigger>
        <SelectContent>
          {(["male", "female", "other"] as const).map((g) => (
            <SelectItem key={g} value={g}>
              {t(`crm.gender_${g}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    ),
    priorCertificateLevel: field(
      "priorCertificateLevel",
      t("crm.priorCertificate"),
      <Select
        value={value.priorCertificateLevel}
        onValueChange={(v) =>
          set(
            priorCertificateNeedsCollege(v)
              ? { priorCertificateLevel: v }
              : // Hidden fields are cleared so stale values are never submitted.
                {
                  priorCertificateLevel: v,
                  priorCertificateCollege: "",
                  priorCertificateSpecialization: "",
                },
          )
        }
      >
        <SelectTrigger>
          <SelectValue placeholder={t("crm.selectPriorCertificate")} />
        </SelectTrigger>
        <SelectContent>
          {PRIOR_CERTIFICATE_LEVELS.map((level) => (
            <SelectItem key={level} value={level}>
              {t(`crm.priorCertificate_${level}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    ),
    priorCertificateIssuer: textField("priorCertificateIssuer", t("crm.certificateIssuer")),
    priorCertificateCollege: priorCertificateNeedsCollege(value.priorCertificateLevel)
      ? textField("priorCertificateCollege", t("crm.certificateCollege"))
      : null,
    priorCertificateSpecialization: priorCertificateNeedsCollege(value.priorCertificateLevel)
      ? textField("priorCertificateSpecialization", t("crm.certificateSpecialization"))
      : null,
    priorCertificateDate: textField(
      "priorCertificateDate",
      t("crm.certificateDate"),
      false,
      "date",
    ),
    priorCertificateAverage: textField("priorCertificateAverage", t("crm.certificateAverage")),
    highSchoolGpa: textField("highSchoolGpa", t("crm.gpa")),
    previousInstitution: textField("previousInstitution", t("crm.previousInstitution"), true),
    physicalAddress: field(
      "physicalAddress",
      t("crm.address"),
      <Textarea
        rows={2}
        value={value.physicalAddress}
        onChange={(e) => set({ physicalAddress: e.target.value })}
      />,
      true,
    ),
    emergencyContactName: textField("emergencyContactName", t("crm.emergencyName")),
    emergencyContactPhone: textField("emergencyContactPhone", t("crm.emergencyPhone")),
    emergencyContactRelation: textField("emergencyContactRelation", t("crm.emergencyRelation")),
    guardianFullName: underAgeApplicant
      ? textField("guardianFullName", t("crm.guardianName"))
      : null,
    guardianRelation: underAgeApplicant
      ? textField("guardianRelation", t("crm.guardianRelation"))
      : null,
    guardianPhone: underAgeApplicant
      ? textField("guardianPhone", t("crm.guardianPhone"))
      : null,
    guardianConsent: underAgeApplicant
      ? field(
          "guardianConsent",
          t("crm.guardianConsent"),
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={value.guardianConsent}
              onChange={(e) => set({ guardianConsent: e.target.checked })}
            />
            <span>{t("crm.guardianConsentText")}</span>
          </label>,
          true,
        )
      : null,
    nominationSummary: field(
      "nominationSummary",
      t("crm.nominationSummary"),
      <Textarea
        rows={3}
        value={value.nominationSummary}
        onChange={(e) => set({ nominationSummary: e.target.value })}
      />,
      true,
    ),
    notes: field(
      "notes",
      t("crm.notes"),
      <Textarea rows={3} value={value.notes} onChange={(e) => set({ notes: e.target.value })} />,
      true,
    ),
  };

  const order: Array<keyof ApplicationDraft> =
    only ??
    ([
      "applicantFullName",
      "firstNameAr",
      "firstNameEn",
      "lastNameAr",
      "lastNameEn",
      "fatherNameAr",
      "fatherNameEn",
      "motherNameAr",
      "motherNameEn",
      "applicantEmail",
      "applicantPhone",
      "applicantNationalId",
      "passportNo",
      "dateOfBirth",
      "nationality",
      "gender",
      "physicalAddress",
      "priorCertificateLevel",
      "priorCertificateIssuer",
      "priorCertificateCollege",
      "priorCertificateSpecialization",
      "priorCertificateDate",
      "priorCertificateAverage",
      "previousInstitution",
      "highSchoolGpa",
      "termId",
      "targetDegreeLevel",
      "targetFacultyId",
      "programId",
      "targetSpecializationOther",
      "emergencyContactName",
      "emergencyContactPhone",
      "emergencyContactRelation",
      "guardianFullName",
      "guardianRelation",
      "guardianPhone",
      "guardianConsent",
      "nominationSummary",
      "notes",
    ] as Array<keyof ApplicationDraft>);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {order.map((key) => (key in fields ? fields[key as keyof typeof fields] : null))}
    </div>
  );
}
