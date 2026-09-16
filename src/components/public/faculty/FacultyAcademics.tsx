import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  Layers,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/common/Reveal";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { FACULTY_LEVEL_ORDER, useFacultyCatalogue } from "./useFacultyCatalogue";
import type { CollegeSlug, ProgramLevel } from "@/lib/program-filters";

/** Each catalogue level links back to its public programme page. */
const LEVEL_TO_DEGREE_ROUTE: Record<ProgramLevel, string> = {
  undergraduate: "/degrees/bachelor",
  masters: "/degrees/master",
  doctorate: "/degrees/phd",
  certificates: "/degrees/preparatory-diploma",
};


export type FacultyCopy = {
  tagline: string;
  overview: string;
  highlights: string[];
  careers: string;
  vision: string;
  goals: string[];
  outcomes: string[];
  audiences: string[];
  projects: string;
  research: string;
};

function list(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : [];
}

/** "About the faculty": vision & goals, learning outcomes, target audiences. */
export function FacultyAbout({ copy }: { copy: FacultyCopy }) {
  const { t } = useTranslation();
  return (
    <section id="about" className="scroll-mt-20 bg-paper py-16 md:py-24">
      <div className="site-container">
        <h2 className="site-h2 text-brand-ink">{t("piu.faculty.about.title")}</h2>
        <p className="site-body mt-4 max-w-3xl leading-8 text-ink">{copy.overview}</p>

        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Reveal className="rounded-2xl border border-line bg-surface p-6">
            <DualToneIcon icon={Target} />
            <h3 className="site-h3 mt-4 text-brand-ink">{t("piu.faculty.about.vision")}</h3>
            <p className="mt-3 text-sm leading-7 text-ink">{copy.vision}</p>
            <ul className="mt-4 space-y-2">
              {list(copy.goals).map((g) => (
                <li key={g} className="flex items-start gap-2 text-sm text-ink">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={80} className="rounded-2xl border border-line bg-surface p-6">
            <DualToneIcon icon={Sparkles} />
            <h3 className="site-h3 mt-4 text-brand-ink">{t("piu.faculty.about.outcomes")}</h3>
            <ul className="mt-4 space-y-2">
              {list(copy.outcomes).map((o) => (
                <li key={o} className="flex items-start gap-2 text-sm text-ink">
                  <span
                    aria-hidden
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson"
                  />
                  <span>{o}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={160} className="rounded-2xl border border-line bg-surface p-6">
            <DualToneIcon icon={Users} />
            <h3 className="site-h3 mt-4 text-brand-ink">{t("piu.faculty.about.audiences")}</h3>
            <ul className="mt-4 space-y-2">
              {list(copy.audiences).map((a) => (
                <li key={a} className="flex items-start gap-2 text-sm text-ink">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/**
 * "Available academic degrees" and "Specializations" — both driven by the live
 * catalogue so a degree or specialization only appears when it really exists.
 */
export function FacultyPrograms({ slug, copy }: { slug: CollegeSlug; copy: FacultyCopy }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const { programs, byLevel, isPending, isError } = useFacultyCatalogue(slug);
  const fmt = new Intl.NumberFormat(isAr ? "ar-SY" : "en-US");
  const label = (p: { name_ar: string; name_en: string }) => (isAr ? p.name_ar : p.name_en);
  const count = (n: number) =>
    n === 1 ? t("piu.faculty.degrees.countOne") : t("piu.faculty.degrees.countOther", { count: n });

  return (
    <>
      <section id="degrees" className="scroll-mt-20 bg-surface py-16 md:py-24">
        <div className="site-container">
          <h2 className="site-h2 text-brand-ink">{t("piu.faculty.degrees.title")}</h2>
          <p className="site-body mt-3 max-w-3xl text-ink">{t("piu.faculty.degrees.sub")}</p>

          {isPending ? (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-40 w-full rounded-2xl" />
              ))}
            </div>
          ) : isError ? (
            <p className="mt-8 text-sm text-ink">{t("piu.faculty.degrees.unavailable")}</p>
          ) : (
            <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FACULTY_LEVEL_ORDER.filter((level) => (byLevel[level]?.length ?? 0) > 0).map(
                (level, i) => (
                  <Reveal as="li" key={level} delay={i * 70}>
                    <div className="h-full rounded-2xl border border-line bg-paper p-6">
                      <DualToneIcon icon={GraduationCap} />
                      <h3 className="site-h3 mt-4 text-brand-ink">
                        {t(`faculties.drawer.levels.${level}`)}
                      </h3>
                      <p className="mt-2 text-sm font-semibold text-crimson">
                        {count(byLevel[level]?.length ?? 0)}
                      </p>
                      <ul className="mt-3 space-y-1.5 text-sm text-ink">
                        {(byLevel[level] ?? []).map((p) => (
                          <li key={p.id}>{label(p)}</li>
                        ))}
                      </ul>
                      <Link
                        to={LEVEL_TO_DEGREE_ROUTE[level]}
                        className="mt-4 inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1.5 text-xs font-semibold text-brand transition-colors hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        {t("piu.faculty.degrees.explore")}
                      </Link>
                    </div>

                  </Reveal>
                ),
              )}
              {programs.length === 0 && (
                <li className="text-sm text-ink">{t("piu.faculty.degrees.none")}</li>
              )}
            </ul>
          )}
        </div>
      </section>

      <section id="specializations" className="scroll-mt-20 bg-paper py-16 md:py-24">
        <div className="site-container">
          <h2 className="site-h2 text-brand-ink">{t("piu.faculty.specializations.title")}</h2>
          <p className="site-body mt-3 max-w-3xl text-ink">
            {t("piu.faculty.specializations.sub")}
          </p>

          {isPending ? (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <p className="mt-8 text-sm text-ink">{t("piu.faculty.degrees.unavailable")}</p>
          ) : programs.length === 0 ? (
            <p className="mt-8 text-sm text-ink">{t("piu.faculty.specializations.empty")}</p>
          ) : (
            <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FACULTY_LEVEL_ORDER.flatMap((level) =>
                (byLevel[level] ?? []).map((p, i) => (
                  <Reveal as="li" key={p.id} delay={Math.min(i, 6) * 50}>
                    <div className="card-lift h-full rounded-xl border border-line bg-surface p-5">
                      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
                        {t(`faculties.drawer.levels.${level}`)}
                      </span>
                      <h3 className="mt-2 text-base font-bold leading-snug text-brand-ink">
                        {label(p)}
                      </h3>
                      <p className="mt-2 text-xs text-ink/80">
                        {isAr ? p.name_en : p.name_ar}
                      </p>
                    </div>
                  </Reveal>
                )),
              )}
            </ul>
          )}

          <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-6">
              <DualToneIcon icon={Layers} />
              <h3 className="site-h3 mt-4 text-brand-ink">
                {t("piu.faculty.specializations.courses")}
              </h3>
              <ul className="mt-4 space-y-2">
                {list(copy.highlights).map((h) => (
                  <li key={h} className="flex items-start gap-2 text-sm text-ink">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <DualToneIcon icon={Sparkles} accent />
              <h3 className="site-h3 mt-4 text-brand-ink">
                {t("piu.faculty.specializations.careers")}
              </h3>
              <p className="mt-4 text-sm leading-7 text-ink">{copy.careers}</p>
              <p className="mt-4 text-sm font-semibold text-brand-ink">
                {fmt.format(programs.length)} · {t("piu.programs.specializationsLabel")}
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** "Faculty highlights": admission, specializations, graduation projects, research. */
export function FacultyHighlights({ slug, copy }: { slug: CollegeSlug; copy: FacultyCopy }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const { programs } = useFacultyCatalogue(slug);
  const fmt = new Intl.NumberFormat(isAr ? "ar-SY" : "en-US");

  const cards = [
    {
      icon: CheckCircle2,
      title: t("piu.faculty.highlights.admission"),
      body: t("piu.faculty.highlights.admissionBody"),
      href: "#admission",
    },
    {
      icon: Layers,
      title: t("piu.faculty.highlights.specializations"),
      body: `${fmt.format(programs.length)} ${t("piu.programs.specializationsLabel")}`,
      href: "#specializations",
    },
    { icon: GraduationCap, title: t("piu.faculty.highlights.projects"), body: copy.projects },
    { icon: FlaskConical, title: t("piu.faculty.highlights.research"), body: copy.research },
  ];

  return (
    <section id="highlights" className="scroll-mt-20 bg-surface py-16 md:py-24">
      <div className="site-container">
        <h2 className="site-h2 text-brand-ink">{t("piu.faculty.highlights.title")}</h2>
        <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c, i) => (
            <Reveal as="li" key={c.title} delay={i * 70}>
              <div className="h-full rounded-2xl border border-line bg-paper p-6">
                <DualToneIcon icon={c.icon} />
                <h3 className="site-h3 mt-4 text-brand-ink">{c.title}</h3>
                <p className="mt-3 text-sm leading-7 text-ink">{c.body}</p>
                {c.href && (
                  <a
                    href={c.href}
                    className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-crimson hover:underline"
                  >
                    {t("faculties.explore")}
                    <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                  </a>
                )}
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** "Admission conditions" with the apply and enquiry actions. */
export function FacultyAdmission({ slug }: { slug: CollegeSlug }) {
  const { t } = useTranslation();
  const requirements = list(
    t("piu.programs.detail.requirements", { returnObjects: true }) as unknown,
  );

  return (
    <section id="admission" className="scroll-mt-20 bg-paper py-16 md:py-24">
      <div className="site-container grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="site-h2 text-brand-ink">{t("piu.faculty.admission.title")}</h2>
          <ul className="mt-6 space-y-3">
            {requirements.map((r) => (
              <li key={r} className="flex items-start gap-3 text-sm text-ink">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-ink" aria-hidden />
                <span className="leading-7">{r}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-ink/80">{t("piu.faculty.admission.note")}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-6 lg:sticky lg:top-20 lg:self-start">
          <Button asChild variant="brand" className="min-h-[44px] w-full">
            <Link to="/apply" search={{ college: slug }}>
              {t("piu.faculty.admission.cta")}
              <ArrowUpRight className="ms-1 h-4 w-4 rtl:-scale-x-100" aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="brandOutline" className="mt-3 min-h-[44px] w-full">
            <Link to="/contact">{t("piu.faculty.admission.contact")}</Link>
          </Button>
          <Button asChild variant="ghost" className="mt-2 min-h-[44px] w-full">
            <Link to="/admission-policy">{t("publicNav.admissions")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
