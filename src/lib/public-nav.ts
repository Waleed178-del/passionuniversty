/**
 * Single source of truth for public information architecture.
 * Consumed by the top bar, the mobile drawer, and the footer sitemap so the
 * public site can never drift into three different navigations.
 */

/** A plain link entry. */
export type PublicNavLink = {
  type?: "link";
  to: string;
  labelKey: string;
  hash?: string;
  /** Renders as a nested track under the preceding parent link. */
  indent?: boolean;
};


/** A dropdown group. `id` is used for React keys and aria labels. */
export type PublicNavDropdown = {
  type: "dropdown";
  id: string;
  labelKey: string;
  items: PublicNavLink[];
};

export type PublicNavEntry = PublicNavLink | PublicNavDropdown;

export type PublicNavGroup = { id: string; titleKey: string; items: PublicNavLink[] };

/** Primary header navigation, in reading order (Brand manual §3.1). */
export const PUBLIC_PRIMARY_NAV: readonly PublicNavEntry[] = [
  { to: "/", labelKey: "publicNav.home" },
  { to: "/about", labelKey: "publicNav.about" },
  {
    type: "dropdown",
    id: "academic-programs",
    labelKey: "publicNav.academicPrograms",
    items: [
      { to: "/degrees/preparatory-diploma", labelKey: "publicNav.preparatoryDiploma" },
      { to: "/degrees/bachelor", labelKey: "publicNav.bachelor" },
      { to: "/degrees/master", labelKey: "publicNav.master" },
      { to: "/degrees/master/qualifying", labelKey: "publicNav.masterQualifying", indent: true },
      { to: "/degrees/master/academic", labelKey: "publicNav.masterAcademic", indent: true },
      { to: "/degrees/phd", labelKey: "publicNav.phd" },
      { to: "/degrees/phd/qualifying", labelKey: "publicNav.phdQualifying", indent: true },
      { to: "/degrees/phd/academic", labelKey: "publicNav.phdAcademic", indent: true },
      { to: "/degrees/honorary", labelKey: "publicNav.honorary" },
    ],
  },
  { to: "/programs-info", labelKey: "publicNav.collegesAndSpecialisations" },
  {
    type: "dropdown",
    id: "study",
    labelKey: "publicNav.studyAtUniversity",
    items: [
      { to: "/scholarships", labelKey: "publicNav.scholarships" },
      { to: "/library-info", labelKey: "footer.libraryLink" },
    ],
  },
  { to: "/admission-policy", labelKey: "publicNav.admissions" },
  { to: "/about", labelKey: "piu.nav.accreditations", hash: "accreditations" },
  { to: "/news", labelKey: "publicNav.news" },
] as const;


/** Footer "quick links" column (Brand manual §5.3, column 2). */
export const PUBLIC_NAV_GROUPS: readonly PublicNavGroup[] = [
  {
    id: "quick",
    titleKey: "footer.quickLinks",
    items: [
      { to: "/about", labelKey: "publicNav.about" },
      { to: "/programs-info", labelKey: "publicNav.programs" },
      { to: "/admission-policy", labelKey: "footer.admissionsLink" },
      { to: "/news", labelKey: "footer.newsLink" },
      { to: "/library-info", labelKey: "footer.libraryLink" },
    ],
  },
] as const;

/** Type guard for dropdown entries. */
export function isPublicNavDropdown(entry: PublicNavEntry): entry is PublicNavDropdown {
  return entry.type === "dropdown";
}

/** Type guard for plain link entries. */
export function isPublicNavLink(entry: PublicNavEntry): entry is PublicNavLink {
  return entry.type !== "dropdown";
}
