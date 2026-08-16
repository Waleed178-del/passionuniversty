/**
 * Single source of truth for public information architecture.
 * Consumed by the top bar, the mobile drawer, and the footer sitemap so the
 * public site can never drift into three different navigations.
 */
export type PublicNavItem = { to: string; labelKey: string };
export type PublicNavGroup = { id: string; titleKey: string; items: PublicNavItem[] };

/** Primary header navigation, in reading order. */
export const PUBLIC_PRIMARY_NAV: readonly PublicNavItem[] = [
  { to: "/", labelKey: "publicNav.home" },
  { to: "/about", labelKey: "publicNav.about" },
  { to: "/programs-info", labelKey: "publicNav.programs" },
  { to: "/admissions-info", labelKey: "publicNav.admissions" },
  { to: "/faqs", labelKey: "piu.nav.faqs" },
  { to: "/accreditations", labelKey: "piu.nav.accreditations" },
  { to: "/news", labelKey: "piu.nav.news" },
  { to: "/contact", labelKey: "publicNav.contact" },
] as const;

/** Grouped sitemap used by the footer. Every public route appears exactly once. */
export const PUBLIC_NAV_GROUPS: readonly PublicNavGroup[] = [
  {
    id: "explore",
    titleKey: "publicFooter.explore",
    items: [
      { to: "/about", labelKey: "publicNav.about" },
      { to: "/accreditations", labelKey: "piu.nav.accreditations" },
      { to: "/news", labelKey: "piu.nav.news" },
    ],
  },
  {
    id: "study",
    titleKey: "publicFooter.study",
    items: [
      { to: "/programs-info", labelKey: "publicNav.programs" },
      { to: "/admissions-info", labelKey: "publicNav.admissions" },
      { to: "/apply", labelKey: "publicFooter.apply" },
    ],
  },
  {
    id: "help",
    titleKey: "publicFooter.help",
    items: [
      { to: "/faqs", labelKey: "piu.nav.faqs" },
      { to: "/contact", labelKey: "publicNav.contact" },
      { to: "/auth", labelKey: "publicFooter.portal" },
    ],
  },
] as const;
