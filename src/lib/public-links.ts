/**
 * Public-site external links and gated claims — single source of truth.
 *
 * Everything here is content the university must supply or sign off on.
 * Components read this file and render NOTHING while a value is empty, so
 * the site never shows an invented URL, an unapproved accreditation claim or
 * a stale "registration open" beacon. Populating a value is the only step
 * needed to make the matching UI appear.
 */

/** Social channels — icon renders only when the URL is non-empty. */
export const SOCIAL_LINKS: Record<
  "facebook" | "whatsapp" | "telegram" | "linkedin" | "x" | "instagram" | "youtube",
  string
> = {
  facebook: "https://www.facebook.com/SWB.PIUSAD",
  whatsapp: "https://chat.whatsapp.com/EMTC2WiYvreJbEoviQGB9w",
  telegram: "https://t.me/PIUSADsyr",
  linkedin: "",
  x: "",
  instagram: "",
  youtube: "",
};

/**
 * Accreditation claims (gate G1). A claim is published only when `approved`
 * is true, which the university confirms after supplying: the document, its
 * issue/expiry dates, the awarding body's verbatim permitted wording (kept in
 * i18n under `accreditationClaims.<id>`), and written consent to publish the
 * document at `certificateUrl` (may stay empty — the "view document" button
 * then stays hidden while the text claim still shows).
 */
export type AccreditationClaim = {
  id: "asic" | "chea" | "inqaahe" | "aau";
  approved: boolean;
  /** ISO date (YYYY-MM-DD) the accreditation was issued. */
  issued: string;
  /** ISO date; empty string means "no expiry recorded" (record that explicitly). */
  expires: string;
  /** Public URL of the certificate; empty hides the document button. */
  certificateUrl: string;
};

export const ACCREDITATION_CLAIMS: readonly AccreditationClaim[] = [
  { id: "asic", approved: false, issued: "", expires: "", certificateUrl: "" },
  { id: "chea", approved: false, issued: "", expires: "", certificateUrl: "" },
  { id: "inqaahe", approved: false, issued: "", expires: "", certificateUrl: "" },
  { id: "aau", approved: false, issued: "", expires: "", certificateUrl: "" },
];

/** Claims cleared for publication, in display order. */
export function approvedAccreditations(now = new Date()): AccreditationClaim[] {
  return ACCREDITATION_CLAIMS.filter((c) => {
    if (!c.approved) return false;
    if (c.expires && new Date(c.expires).getTime() < now.getTime()) return false;
    return true;
  });
}

/**
 * Admissions cycle state (gate G4). The sticky beacon shows "registration
 * open" only while `openUntil` (ISO date, inclusive) is in the future; after
 * that — or while empty — it automatically shows the closed-state copy.
 */
export const ADMISSIONS_CYCLE = {
  openUntil: "",
};

export function isAdmissionsOpen(now = new Date()): boolean {
  if (!ADMISSIONS_CYCLE.openUntil) return false;
  const until = new Date(`${ADMISSIONS_CYCLE.openUntil}T23:59:59`);
  return !Number.isNaN(until.getTime()) && until.getTime() >= now.getTime();
}

/**
 * Scholarship module (gate G2). The tier text ships as published policy in
 * i18n, but it renders only after the university confirms the current tiers
 * and approves the disclaimer wording.
 */
export const SCHOLARSHIP_POLICY = {
  approved: false,
};

/**
 * Direct WhatsApp chat with the admissions/info line. Kept here so the footer
 * link, the contact band and the floating quick-action button never drift.
 */
export const WHATSAPP_CONTACT = {
  phone: "+963 952 800 014",
  chatUrl: "https://wa.me/963952800014",
} as const;
