import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { useAutoCycle } from "@/hooks/useAutoCycle";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common/Logo";
import { INSTITUTION_NAME_AR, INSTITUTION_NAME_EN } from "@/lib/institution";
import { ADMISSIONS_CYCLE, approvedAccreditations, isAdmissionsOpen } from "@/lib/public-links";
import { useFormatDate } from "@/lib/format-date";
import heroImg from "@/assets/hero-hybrid-learning.jpg?format=webp&w=1920&quality=70&as=url";
import heroCampusImg from "@/assets/hero-campus-life.jpg?format=webp&w=1920&quality=70&as=url";
import heroLectureImg from "@/assets/hero-lecture-hall.jpg?format=webp&w=1920&quality=70&as=url";

/**
 * Homepage hero — full-bleed photograph directly under the header, with the
 * headline, sub-headline and the single primary CTA sitting on the image
 * inside an RTL-aware navy gradient. Heights: 65svh mobile (svh so the
 * browser chrome cannot make the section jump), 55vh tablet, 70vh desktop.
 *
 * Motion: a CSS-only Ken Burns pan on the photograph, disabled entirely under
 * `prefers-reduced-motion: reduce` (see `.hero-kenburns` in styles.css). No
 * video, no new dependency.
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
  const isAr = i18n.language?.startsWith("ar");
  // Extra slides come only from published news with a featured image.
  const { data: news = [] } = useQuery({
    queryKey: ["hero-news-slides"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("cms_pages")
        .select("id, title_ar, title_en, featured_image_url, published_at")
        .eq("is_published", true)
        .like("slug", "news-%")
        .not("featured_image_url", "is", null)
        .order("slug", { ascending: false })
        .limit(3);
      return data ?? [];
    },
  });
  const slides = [{ id: "main", img: heroImg }, ...news.map((n) => ({ id: n.id, img: n.featured_image_url as string }))];
  const { index, go, next, prev, pauseProps } = useAutoCycle(slides.length, 7000);
  const current = news[index - 1];

  return (
    <section {...pauseProps} aria-roledescription="carousel" className="relative isolate flex min-h-[65svh] items-end overflow-hidden bg-brand sm:min-h-[560px] md:min-h-[600px] lg:min-h-[680px] lg:items-center xl:min-h-[720px] 2xl:min-h-[760px]">
      {slides.map((sl, i) => (
        <div
          key={sl.id}
          aria-hidden={i !== index}
          className={cn(
            "absolute inset-0 -z-10 overflow-hidden transition-opacity duration-700 ease-out motion-reduce:transition-none",
            i === index ? "opacity-100" : "opacity-0",
          )}
        >
          <img
            src={sl.img}
            alt={i === 0 ? t("hero.imageAlt") : ""}
            width={1920}
            height={1080}
            loading={i === 0 ? "eager" : "lazy"}
            fetchPriority={i === 0 ? "high" : "auto"}
            decoding="async"
            className={cn(
              "h-full w-full object-cover",
              i === 0 ? "hero-kenburns object-[center_20%] lg:object-[center_15%]" : "object-center",
            )}
          />
        </div>
      ))}
      {/* Reading-side navy wash: strong where the text sits, light on the far
          side. Mirrored under RTL so the text always sits on the dark end. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgba(0,51,102,0.6),rgba(0,51,102,0.9))] md:bg-[linear-gradient(to_right,rgba(0,51,102,0.88),rgba(0,51,102,0.72)_45%,rgba(0,51,102,0.2))] md:rtl:bg-[linear-gradient(to_left,rgba(0,51,102,0.88),rgba(0,51,102,0.72)_45%,rgba(0,51,102,0.2))]"
      />

      <div className="site-container grid py-16 md:py-20 lg:py-24">
        <div
          aria-hidden={index !== 0}
          className={cn(
            "col-start-1 row-start-1 max-w-3xl transition-opacity duration-700 motion-reduce:transition-none",
            index === 0 ? "opacity-100" : "pointer-events-none invisible opacity-0",
          )}
        >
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
        {current ? (
          <div key={current.id} className="col-start-1 row-start-1 max-w-3xl self-end animate-fade-in">
            <span className="rounded-full border border-white/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-white">
              {t("newsGrid.featured")}
            </span>
            <h2 className="site-h2 mt-5 text-white">{isAr ? current.title_ar : current.title_en}</h2>
            <Button asChild variant="brand" size="cta" className="mt-7">
              <Link to="/news">
                {t("landing.newsReadMore")}
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-3">
          <button type="button" onClick={prev} aria-label={t("carousel.prev")} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30">
            <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </button>
          {slides.map((sl, i) => (
            <button
              key={sl.id}
              type="button"
              onClick={() => go(i)}
              aria-label={t("carousel.slide", { n: i + 1 })}
              aria-current={i === index}
              className={cn("h-2 rounded-full transition-all duration-500", i === index ? "w-8 bg-white" : "w-2 bg-white/50 hover:bg-white/80")}
            />
          ))}
          <button type="button" onClick={next} aria-label={t("carousel.next")} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30">
            <ChevronRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
}
