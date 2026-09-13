/**
 * Single source of truth for the institution's rendered identity.
 *
 * FROZEN: the Arabic and English names below are the current live values.
 * A registered university name on a public admissions surface is a legal and
 * contractual matter — it is changed here, in one edit, only after written
 * confirmation from the client. Do not "correct" it inline anywhere else.
 *
 * The accreditation wording is centralised for the same reason: it is
 * repeated, not rewritten.
 */
export const INSTITUTION_NAME_AR = "جامعة باشن الدولية";
export const INSTITUTION_NAME_EN = "Passion International University";

/** Branch line, rendered under the name in the header only. */
export const INSTITUTION_BRANCH_AR = "فرع سوريا والخليج";
export const INSTITUTION_BRANCH_EN = "Syria & Gulf Branch";

/** Alt text for every logo instance. */
export const LOGO_ALT_AR = `شعار ${INSTITUTION_NAME_AR}`;
export const LOGO_ALT_EN = `${INSTITUTION_NAME_EN} logo`;

/** Accreditation wording — centralised, deliberately unchanged. */
export const ACCREDITATION_AR = "معتمدة من ASIC (المملكة المتحدة، 2021)";
export const ACCREDITATION_EN = "Accredited by ASIC (United Kingdom, 2021)";
