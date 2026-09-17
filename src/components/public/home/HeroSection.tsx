import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common/Logo";
import { INSTITUTION_NAME_AR, INSTITUTION_NAME_EN } from "@/lib/institution";
import { ADMISSIONS_CYCLE, approvedAccreditations, isAdmissionsOpen } from "@/lib/public-links";
import { useFormatDate } from "@/lib/format-date";
import CurtainSlider, { type HeroSliderSlide } from "./HeroSlider";
import heroHybridLearning from "@/assets/hero-hybrid-learning.jpg?format=webp&w=1920&quality=70&as=url";
import heroBuilding from "@/assets/hero-building.jpg?format=webp&w=1920&quality=70&as=url";
import campusLife from "@/assets/campus-life.jpg?format=webp&w=1920&quality=70&as=url";
import graduation from "@/assets/graduation.jpg?format=webp&w=1920&quality=70&as=url";

const SLIDE_IMAGES = [heroHybridLearning, heroBuilding, campusLife, graduation];

type SlideCopy = { title: string; alt: string };

/**
 * Homepage hero — a full-bleed curtain-wipe image slider directly under the
 * header, image and headline rotating together while the sub-headline, CTAs,
 * trust pill and admissions status line stay static beneath. Heights: 65svh
 * mobile (svh so the browser chrome cannot make the section jump), 55vh
 * tablet, 70vh desktop.
 *
 * Always rotates through the 4 built-in slides - the CMS "home" page title
 * (editable at /cms) is not consulted here, so filling it in no longer
 * replaces the rotation with a static headline.
 */
export function HeroSection({ subtitle }: { subtitle: string }) {
  const { t, i18n } = useTranslation();
  const formatDate = useFormatDate();
  const claims = approvedAccreditations();
  const open = isAdmissionsOpen();

  const slideCopy = t("hero.slides", { returnObjects: true }) as SlideCopy[];
  const slides: HeroSliderSlide[] = slideCopy.map((slide, i) => ({
    src: SLIDE_IMAGES[i] ?? heroHybridLearning,
    alt: slide.alt,
    title: slide.title,
    label: "",
  }));

  return (
    <section className="relative isolate flex min-h-[65svh] flex-col overflow-hidden bg-brand md:min-h-[55vh] lg:min-h-[70vh]">
      <CurtainSlider images={slides} auto={6} columns={10}>
        {claims.length > 0 && (
          <div className="hero-rise inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            {claims.map((c) => t(`accreditationClaims.${c.id}.pill`)).join(" · ")}
          </div>
        )}
        {/* Welcome lockup: paired with the logo at hero scale, so the mark is
            sharp at 1x and 2x. */}
        <div className="hero-rise flex items-center gap-3">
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

        <p className="site-body-lg hero-rise max-w-2xl text-white/95">{subtitle}</p>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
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

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/90">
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
      </CurtainSlider>
    </section>
  );
}
