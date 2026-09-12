import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { useDirection } from "@/hooks/useDirection";
import { FACULTY_SECTIONS, type FacultyProfile } from "@/lib/faculty-profile";
import type { CollegeSlug } from "@/lib/program-filters";
import piusadLogo from "@/assets/piusad-logo.png?format=webp&w=160&quality=90&as=url";

/**
 * Faculty home band: campus photography carrying the university logo, the
 * faculty name with its catalogue short code, the faculty slogan and a short
 * introduction — the first block of the faculty page structure.
 */
export function FacultyHero({
  slug,
  profile,
  name,
  tagline,
  intro,
}: {
  slug: CollegeSlug;
  profile: FacultyProfile;
  name: string;
  tagline: string;
  intro: string;
}) {
  const { t } = useTranslation();
  const { rtl } = useDirection();
  const Chevron = rtl ? ChevronLeft : ChevronRight;

  return (
    <section id="home" className="border-b border-line bg-surface">
      <div className="site-container py-10 md:py-14">
        <nav aria-label={t("publicFooter.breadcrumb")} className="mb-6">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-ink/80">
            <li>
              <Link to="/" className="hover:text-brand-ink">
                {t("publicNav.home")}
              </Link>
            </li>
            <li aria-hidden="true">
              <Chevron className="h-3.5 w-3.5" />
            </li>
            <li>
              <Link to="/programs-info" className="hover:text-brand-ink">
                {t("publicNav.programs")}
              </Link>
            </li>
            <li aria-hidden="true">
              <Chevron className="h-3.5 w-3.5" />
            </li>
            <li aria-current="page" className="text-brand-ink">
              {name}
            </li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <DualToneIcon icon={profile.icon} size="lg" accent />
              <span className="rounded-lg bg-brand/10 px-2.5 py-1 text-xs font-bold tracking-[0.2em] text-brand-ink">
                {profile.code}
              </span>
            </div>
            <h1 className="site-h1 mt-5 text-brand-ink">{name}</h1>
            <p className="mt-4 text-lg font-semibold leading-8 text-crimson">{tagline}</p>
            <p className="site-body mt-4 max-w-2xl leading-8 text-ink">{intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="brand" size="lg">
                <Link to="/apply" search={{ college: slug }}>
                  {t("piu.faculty.admission.cta")}
                  <ArrowUpRight className="ms-1 h-4 w-4 rtl:-scale-x-100" aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="brandOutline" size="lg">
                <a href="#specializations">{t("piu.faculty.nav.specializations")}</a>
              </Button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
            <img
              src={profile.image}
              alt={name}
              width={1200}
              height={800}
              loading="eager"
              className="h-64 w-full object-cover sm:h-80 lg:h-[22rem]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-brand/70 via-brand/10 to-transparent"
            />
            <div className="absolute bottom-4 start-4 flex items-center gap-3 rounded-xl bg-white/95 px-3 py-2 shadow-md">
              <img
                src={piusadLogo}
                alt={t("app.name")}
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 object-contain"
              />
              <span className="text-xs font-bold leading-tight text-brand">
                {t("app.shortName")}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* In-page navigation over the faculty page sections. */}
      <nav
        aria-label={t("piu.faculty.nav.label")}
        className="sticky top-0 z-30 border-t border-line bg-paper/95 backdrop-blur"
      >
        <div className="site-container overflow-x-auto">
          <ul className="flex min-w-max items-center gap-1 py-2 text-sm">
            {FACULTY_SECTIONS.map((section) => (
              <li key={section}>
                <a
                  href={`#${section}`}
                  className="inline-flex min-h-[44px] items-center rounded-lg px-3 font-medium text-ink hover:bg-brand/10 hover:text-brand-ink"
                >
                  {t(`piu.faculty.nav.${section}`)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </section>
  );
}
