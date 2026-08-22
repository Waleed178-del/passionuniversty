/**
 * Single source of truth for public information architecture.
 * Consumed by the top bar, the mobile drawer, and the footer sitemap so the
 * public site can never drift into three different navigations.
 */
export type PublicNavItem = { to: string; labelKey: string; hash?: string };
export type PublicNavGroup = { id: string; titleKey: string; items: PublicNavItem[] };

/** Primary header navigation, in reading order. */
export const PUBLIC_PRIMARY_NAV: readonly PublicNavItem[] = [
  { to: "/", labelKey: "publicNav.home" },
  { to: "/about", labelKey: "publicNav.about" },
  { to: "/programs-info", labelKey: "publicNav.programs" },
  { to: "/news", labelKey: "piu.nav.news" },
  { to: "/admissions-info", labelKey: "publicNav.admissions" },
] as const;

/**
 * Grouped sitemap used by the footer. Every public destination appears
 * exactly once; Accreditations and FAQs live as anchored sections of About.
 */
export const PUBLIC_NAV_GROUPS: readonly PublicNavGroup[] = [
  {
    id: "explore",
    titleKey: "publicFooter.explore",
    items: [
      { to: "/about", labelKey: "publicNav.about" },
      { to: "/about", labelKey: "piu.nav.accreditations", hash: "accreditations" },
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
      { to: "/about", labelKey: "piu.nav.faqs", hash: "faqs" },
      { to: "/contact", labelKey: "publicNav.contact" },
      { to: "/auth", labelKey: "publicFooter.portal" },
    ],
  },
] as const;
