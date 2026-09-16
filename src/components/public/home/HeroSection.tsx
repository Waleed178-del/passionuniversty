import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common/Logo";
import { INSTITUTION_NAME_AR, INSTITUTION_NAME_EN } from "@/lib/institution";
import { ADMISSIONS_CYCLE, approvedAccreditations, isAdmissionsOpen } from "@/lib/public-links";
import { useFormatDate } from "@/lib/format-date";
import heroDesktopAsset from "@/assets/hero-campus-desktop.svg.asset.json";
import heroMobileAsset from "@/assets/hero-campus-mobile.svg.asset.json";

/**
 * Homepage hero — no-crop layout: the photograph renders in full inside an
 * aspect-ratio box (`object-contain`, never `object-cover`), and the
 * headline, sub-headline and CTAs sit on the navy brand surface beneath it,
 * so copy can never overlap or become unreadable as the image shrinks on
 * small screens.
 *
 * The headline/sub honour the CMS "home" override; the trust pill and the
 * admissions status line are driven by `public-links.ts` and stay hidden or
 * fall back to honest copy while their data is unset.
 */
export function HeroSection({ title, subtitle }: { title: string; subtitle: string }) {
  const { t, i18n } = useTranslation();
  const formatDate = useFormatDate();
  const claims = approvedAccreditations();
  const open = isAdmissionsOpen();

  return (
    <section className="relative isolate overflow-hidden bg-brand">
      {/* Perf: the only eager image on the page — everything else is lazy.
          The image keeps its own aspect ratio (aspect-[16/9] box +
          object-contain) so nothing is ever cropped at any viewport. */}
      <div className="mx-auto w-full max-w-[1920px]">
        <picture>
          <source
            media="(min-width: 768px)"
            srcSet={heroDesktopAsset.url}
            width={1376}
            height={768}
          />
          <img
            src={heroMobileAsset.url}
            alt={t("hero.imageAlt")}
            width={928}
            height={1152}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="block h-auto w-full object-contain"
          />
        </picture>
      </div>

      <div className="site-container pb-14 pt-8 md:pb-16 md:pt-10 lg:pb-20">
        <div className="max-w-3xl">
          {claims.length > 0 && (
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              {claims.map((c) => t(`accreditationClaims.${c.id}.pill`)).join(" · ")}
            </div>
          )}
          {/* Welcome lockup: relocated out of the body copy and paired with the
              logo at hero scale, so the mark is sharp at 1x and 2x. */}
          <div className="hero-rise mb-5 flex items-center gap-3">
            <Logo variant="mark" theme="dark" size="xl" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white/80">
                {t("landing.welcome")}
              </span>
              <span className="block text-lg font-bold text-white md:text-xl">
                {i18n.language?.startsWith("ar") ? INSTITUTION_NAME_AR : INSTITUTION_NAME_EN}
              </span>
            </span>
          </div>
          <h1 className="site-h1 hero-rise hero-rise-2 text-white">{title}</h1>
          <p className="site-body-lg hero-rise hero-rise-3 mt-5 max-w-2xl text-white/95">
            {subtitle}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Single primary CTA on the hero. */}
            <Button asChild variant="brand" size="cta" className="w-full sm:w-auto">
              <Link to="/apply">{t("landing.applyNow")}</Link>
            </Button>
            <Button
              asChild
              size="cta"
              variant="outline"
              className="w-full border-white/70 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto"
            >
              <Link to="/programs-info">{t("landing.cta")}</Link>
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/90">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span
                aria-hidden
                className={`h-2 w-2 rounded-full ${open ? "bg-live" : "bg-white/50"}`}
              />
              {open ? t("hero.cardOpenEyebrow") : t("hero.cardClosedEyebrow")}
            </span>
            <span>
              {open
                ? t("hero.cardOpenTitle", { date: formatDate(ADMISSIONS_CYCLE.openUntil) })
                : t("landing.campusTitle")}
            </span>
            <Link
              to="/admission-policy"
              className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline"
            >
              {t("landing.campusCta")}
              <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
