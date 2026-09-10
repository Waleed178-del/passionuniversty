import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, CalendarCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMISSIONS_CYCLE, approvedAccreditations, isAdmissionsOpen } from "@/lib/public-links";
import { useFormatDate } from "@/lib/format-date";
import heroImg from "@/assets/hero-hybrid-learning.jpg?format=webp&w=1200&quality=72&as=url";

/**
 * Homepage hero — 60/40 split on large screens, content-first on small.
 * The headline/sub honour the CMS "home" override; the trust pill and the
 * admissions card are driven by `public-links.ts` and stay hidden or fall
 * back to honest copy while their data is unset.
 *
 * "Book the entrance exam" routes to /apply on purpose: exam/interview slots
 * are booked through the authenticated applicant flow
 * (`bookInterviewSlot` requires a signed-in applicant), so the public entry
 * point is the application itself.
 */
export function HeroSection({ title, subtitle }: { title: string; subtitle: string }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const claims = approvedAccreditations();
  const open = isAdmissionsOpen();

  return (
    <section className="relative overflow-hidden bg-paper">
      <div className="site-container grid grid-cols-1 items-center gap-10 py-14 md:py-20 lg:grid-cols-[3fr_2fr] lg:gap-14 lg:py-24">
        <div className="min-w-0">
          {claims.length > 0 && (
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand/15 bg-surface px-3 py-1.5 text-xs font-semibold text-brand-ink">
              <ShieldCheck className="h-4 w-4 text-crimson" strokeWidth={1.5} aria-hidden />
              {claims.map((c) => t(`accreditationClaims.${c.id}.pill`)).join(" · ")}
            </div>
          )}
          <h1 className="site-h1 text-brand-ink">{title}</h1>
          <p className="site-body-lg mt-6 max-w-2xl text-ink">{subtitle}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button asChild variant="brand" size="cta" className="w-full sm:w-auto">
              <Link to="/apply">{t("landing.applyNow")}</Link>
            </Button>
            <Button asChild variant="brandOutline" size="cta" className="w-full sm:w-auto">
              <Link to="/programs-info">{t("landing.cta")}</Link>
            </Button>
          </div>
          <Link
            to="/apply"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson underline-offset-4 hover:underline"
          >
            <CalendarCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            {t("hero.examCta")}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
          <p className="mt-1 text-xs text-ink/80">{t("hero.examNote")}</p>
        </div>

        <div className="min-w-0">
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-brand-lg)] sm:aspect-[16/11] lg:aspect-[4/3]">
            {/* Perf: the only eager image on the page — everything else is lazy. */}
            <img
              src={heroImg}
              alt={t("hero.imageAlt")}
              width={1024}
              height={1280}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-brand/60 via-transparent to-transparent"
            />
          </div>

          {/* Admissions card sits below the image in normal flow — it no longer
              overlaps the photo, so nothing is cropped at any width. */}
          <div className="mt-5 rounded-xl border border-line bg-paper p-5 shadow-[var(--shadow-brand-md)]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
              <span
                aria-hidden
                className={`h-2 w-2 rounded-full ${open ? "bg-live" : "bg-line"}`}
              />
              {open ? t("hero.cardOpenEyebrow") : t("hero.cardClosedEyebrow")}
            </div>
            <div className="mt-2 text-base font-bold text-brand-ink">
              {open
                ? t("hero.cardOpenTitle", {
                    date: formatDate(ADMISSIONS_CYCLE.openUntil),
                  })
                : t("landing.campusTitle")}
            </div>
            <p className="mt-1 text-sm text-ink">{t("landing.campusBody")}</p>
            <Link
              to="/admissions-info"
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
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
