import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDirection } from "@/hooks/useDirection";
import { FACULTY_SECTIONS, type FacultyProfile } from "@/lib/faculty-profile";
import type { CollegeSlug } from "@/lib/program-filters";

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
  coverUrl,
}: {
  slug: CollegeSlug;
  profile: FacultyProfile;
  name: string;
  tagline: string;
  intro: string;
  coverUrl?: string | null;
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

      </div>

      {/* Full-bleed college banner: the photograph carries the copy, no
          side-by-side small image plus empty column. */}
      <div className="relative isolate flex min-h-[55svh] items-end overflow-hidden bg-brand md:min-h-[50vh] lg:min-h-[60vh]">
        <img
          src={coverUrl ?? profile.image}
          alt={name}
          width={1600}
          height={900}
          loading="eager"
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgba(0,51,102,0.62),rgba(0,51,102,0.88))] md:bg-[linear-gradient(to_right,rgba(0,51,102,0.9),rgba(0,51,102,0.72)_45%,rgba(0,51,102,0.28))] md:rtl:bg-[linear-gradient(to_left,rgba(0,51,102,0.9),rgba(0,51,102,0.72)_45%,rgba(0,51,102,0.28))]"
        />
        <div className="site-container py-12 md:py-16">
          <div className="max-w-3xl">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold tracking-[0.2em] text-white">
                {profile.code}
              </span>
            </div>
            <h1 className="site-h1 mt-5 text-white">{name}</h1>
            <p className="mt-4 text-lg font-semibold leading-8 text-white/95">{tagline}</p>
            <p className="site-body mt-4 max-w-2xl leading-8 text-white/90">{intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="brand" size="lg">
                <Link to="/apply" search={{ college: slug }}>
                  {t("piu.faculty.admission.cta")}
                  <ArrowUpRight className="ms-1 h-4 w-4 rtl:-scale-x-100" aria-hidden />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/70 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <a href="#specializations">{t("piu.faculty.nav.specializations")}</a>
              </Button>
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
