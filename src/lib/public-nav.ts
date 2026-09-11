/**
 * Single source of truth for public information architecture.
 * Consumed by the top bar, the mobile drawer, and the footer sitemap so the
 * public site can never drift into three different navigations.
 */
export type PublicNavItem = { to: string; labelKey: string; hash?: string };
export type PublicNavGroup = { id: string; titleKey: string; items: PublicNavItem[] };

/** Primary header navigation, in reading order (Brand manual §3.1). */
export const PUBLIC_PRIMARY_NAV: readonly PublicNavItem[] = [
  { to: "/", labelKey: "publicNav.home" },
  { to: "/about", labelKey: "publicNav.about" },
  { to: "/programs-info", labelKey: "publicNav.programs" },
  { to: "/admissions-info", labelKey: "publicNav.admissions" },
  { to: "/about", labelKey: "piu.nav.accreditations", hash: "accreditations" },
  { to: "/news", labelKey: "piu.nav.news" },
] as const;

/** Footer "quick links" column (Brand manual §5.3, column 2). */
export const PUBLIC_NAV_GROUPS: readonly PublicNavGroup[] = [
  {
    id: "quick",
    titleKey: "footer.quickLinks",
    items: [
      { to: "/about", labelKey: "publicNav.about" },
      { to: "/programs-info", labelKey: "publicNav.programs" },
      { to: "/admissions-info", labelKey: "footer.admissionsLink" },
      { to: "/news", labelKey: "footer.newsLink" },
      { to: "/library-info", labelKey: "footer.libraryLink" },
    ],
  },
] as const;
