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
 * Grouped sitemap used by the footer. QA v1.2 item 10: destinations already
 * in the primary navbar (About, Programs, News, Admissions) are NOT repeated
 * here — the footer carries only deep links and utility destinations, so the
 * two navigations never duplicate each other.
 */
export const PUBLIC_NAV_GROUPS: readonly PublicNavGroup[] = [
  {
    id: "explore",
    titleKey: "publicFooter.explore",
    items: [
      { to: "/about", labelKey: "piu.nav.accreditations", hash: "accreditations" },
      { to: "/about", labelKey: "piu.nav.faqs", hash: "faqs" },
    ],
  },
  {
    id: "study",
    titleKey: "publicFooter.study",
    items: [{ to: "/apply", labelKey: "publicFooter.apply" }],
  },
  {
    id: "help",
    titleKey: "publicFooter.help",
    items: [
      { to: "/contact", labelKey: "publicNav.contact" },
      { to: "/auth", labelKey: "publicFooter.portal" },
    ],
  },
] as const;
