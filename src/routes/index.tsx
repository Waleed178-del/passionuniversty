import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, GraduationCap, BookOpen, Users, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicShell } from "@/components/public/PublicShell";
import piusadLogo from "@/assets/piusad-logo.jpg.asset.json";
import heroBuilding from "@/assets/hero-building.jpg";
import communityImg from "@/assets/community.jpg";
import leadershipImg from "@/assets/leadership.jpg";
import researchImg from "@/assets/research.jpg";
import campusLifeImg from "@/assets/campus-life.jpg";
import graduationImg from "@/assets/graduation.jpg";
import businessImg from "@/assets/business.jpg";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import type { CollegeSlug, ProgramLevel } from "@/lib/program-filters";


export const Route = createFileRoute("/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Landing,
  head: () => ({
    meta: [
      { title: "PIU Syria & Gulf — American-standard global education" },
      {
        name: "description",
        content:
          "Passion International University Syria & Gulf — undergraduate, master's and doctoral programs with a globally connected campus.",
      },
    ],
  }),
});

function Landing() {
  const { t } = useTranslation();

  return (
    <div className="min-h-dvh bg-[#0b1226] text-white">
      {/* Top nav */}
      <TopBar />

      {/* Hero: split dark left / image right */}
      <section className="relative grid min-h-[640px] grid-cols-1 lg:grid-cols-2">
        {/* Left dark panel with seal watermark */}
        <div className="relative flex items-center overflow-hidden bg-[#0b1226] px-6 py-16 md:px-16 md:py-24">
          <img
            src={piusadLogo.url}
            alt=""
            aria-hidden
            className="pointer-events-none absolute -start-24 top-1/2 h-[520px] w-[520px] -translate-y-1/2 rounded-full object-contain opacity-[0.06]"
          />
          <div className="relative max-w-xl">
            <div className="mb-6 inline-flex items-center gap-3">
              <span className="text-sm font-medium text-white/70">{t("landing.welcome")}</span>
              <span className="h-px w-10 bg-[#c9a84c]" />
            </div>
            <div className="mb-8 flex items-center gap-4">
              <img
                src={piusadLogo.url}
                alt="PIUSAD"
                className="h-16 w-16 rounded-full bg-white object-contain p-1"
              />
              <div className="leading-tight">
                <div className="text-2xl font-bold tracking-tight md:text-3xl">
                  {t("app.shortName")}
                </div>
                <div className="text-xs text-white/60">{t("app.name")}</div>
              </div>
            </div>
            <h1 className="text-4xl font-bold leading-tight md:text-5xl">{t("landing.hero")}</h1>
            <p className="mt-6 max-w-lg text-base text-white/70 md:text-lg">{t("landing.sub")}</p>
            <div className="mt-8">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-[#c9a84c] px-8 text-[#0b1226] shadow-lg hover:bg-[#d8b862]"
              >
                <Link to="/auth" search={{ mode: "signup" as const }}>{t("landing.cta")}</Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Right image with floating cards */}
        <div className="relative min-h-[420px]">
          <img
            src={heroBuilding}
            alt="Modern university building"
            width={1280}
            height={1600}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-[#0b1226]/60" />

          {/* Floating CTA cards */}
          <div className="absolute end-6 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-4 md:end-10">
            <FloatingCta href="/auth" search={{ mode: "signup" as const }} label={t("landing.applyNow")} tone="gold" />
            <FloatingCta href="/auth" label={t("landing.scheduleConsult")} tone="navy" />
          </div>
        </div>
      </section>

      {/* The PIU Difference */}
      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="mb-14 text-center text-3xl font-bold md:text-4xl">
            {t("landing.diffTitle")}
          </h2>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            <DifferenceCard
              img={communityImg}
              title={t("landing.communityTitle")}
              body={t("landing.communityBody")}
              cta={t("landing.communityCta")}
            />
            <DifferenceCard
              img={leadershipImg}
              title={t("landing.diversityTitle")}
              body={t("landing.diversityBody")}
              cta={t("landing.diversityCta")}
            />
            <DifferenceCard
              img={campusLifeImg}
              title={t("landing.leadershipTitle")}
              body={t("landing.leadershipBody")}
              cta={t("landing.leadershipCta")}
            />
            <DifferenceCard
              img={researchImg}
              title={t("landing.researchTitle")}
              body={t("landing.researchBody")}
              cta={t("landing.researchCta")}
            />
          </div>
        </div>
      </section>

      {/* Discover your path */}
      <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-14 max-w-3xl">
            <h2 className="text-3xl font-bold md:text-4xl">{t("landing.pathsTitle")}</h2>
            <p className="mt-4 text-base text-[#0b1226]/70 md:text-lg">{t("landing.pathsSub")}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <ProgramTier
              icon={<GraduationCap className="h-6 w-6" />}
              title={t("landing.undergrad")}
              body={t("landing.undergradBody")}
              cta={t("landing.seePrograms")}
            />
            <ProgramTier
              icon={<BookOpen className="h-6 w-6" />}
              title={t("landing.master")}
              body={t("landing.masterBody")}
              cta={t("landing.seePrograms")}
            />
            <ProgramTier
              icon={<Award className="h-6 w-6" />}
              title={t("landing.doctorate")}
              body={t("landing.doctorateBody")}
              cta={t("landing.seePrograms")}
            />
            <ProgramTier
              icon={<Users className="h-6 w-6" />}
              title={t("landing.certificates")}
              body={t("landing.certificatesBody")}
              cta={t("landing.seePrograms")}
            />
          </div>
        </div>
      </section>

      {/* Stats band */}
      <section className="bg-[#0b1226] py-20 text-white md:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 md:grid-cols-3">
          <Stat
            value={t("landing.stat1Value")}
            label={t("landing.stat1Label")}
            body={t("landing.stat1Body")}
          />
          <Stat
            value={t("landing.stat2Value")}
            label={t("landing.stat2Label")}
            body={t("landing.stat2Body")}
          />
          <Stat
            value={t("landing.stat3Value")}
            label={t("landing.stat3Label")}
            body={t("landing.stat3Body")}
          />
        </div>
      </section>

      {/* Campus life */}
      <section className="relative overflow-hidden bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-2">
          <div>
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#CC0000]">
              {t("landing.campusEyebrow")}
            </div>
            <h2 className="text-3xl font-bold leading-tight md:text-4xl">
              {t("landing.campusTitle")}
            </h2>
            <p className="mt-6 text-base text-[#0b1226]/70 md:text-lg">{t("landing.campusBody")}</p>
          </div>
          <div className="relative">
            <img
              src={campusLifeImg}
              alt="Students walking on campus"
              width={1600}
              height={900}
              loading="lazy"
              className="w-full rounded-2xl object-cover shadow-xl"
            />
          </div>
        </div>
      </section>

      {/* Schools */}
      <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="mb-12 text-3xl font-bold md:text-4xl">{t("landing.schoolsTitle")}</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SchoolCard
              img={businessImg}
              eyebrow="Innovation"
              title={t("landing.schoolBusiness")}
              body={t("landing.schoolBusinessBody")}
              cta={t("landing.viewSchool")}
            />
            <SchoolCard
              img={graduationImg}
              eyebrow="Excellence"
              title={t("landing.schoolLaw")}
              body={t("landing.schoolLawBody")}
              cta={t("landing.viewSchool")}
            />
          </div>
        </div>
      </section>

      {/* Accreditation */}
      <section className="bg-[#0b1226] py-20 text-white md:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="text-6xl font-bold text-[#c9a84c]">ASIC</div>
            <div className="mt-2 text-sm text-white/60">UK · June 2021</div>
          </div>
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-bold md:text-3xl">{t("landing.accredTitle")}</h2>
            <p className="mt-4 text-white/70">{t("landing.accredBody")}</p>
            <Button
              asChild
              variant="outline"
              className="mt-6 rounded-full border-white/30 bg-transparent text-white hover:bg-white hover:text-[#0b1226]"
            >
              <Link to="/accreditations">{t("landing.accredCta")}</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#070d1c] py-10 text-center text-xs text-white/50">
        © {new Date().getFullYear()} {t("app.name")} — {t("landing.footerRights")}
      </footer>
    </div>
  );
}

/* ---------------- sub-components ---------------- */

function TopBar() {
  const { t } = useTranslation();
  const navLinks = [
    { to: "/" as const, label: t("publicNav.home") },
    { to: "/about" as const, label: t("publicNav.about") },
    { to: "/programs-info" as const, label: t("publicNav.programs") },
    { to: "/admissions-info" as const, label: t("publicNav.admissions") },
    { to: "/contact" as const, label: t("publicNav.contact") },
  ];
  return (
    <>
      <div className="hidden items-center justify-between border-b border-white/10 bg-[#070d1c] px-6 py-4 lg:flex">
        <Link to="/" className="flex items-center gap-3">
          <img
            src={piusadLogo.url}
            alt="PIUSAD"
            className="h-10 w-10 rounded-full bg-white object-contain p-0.5"
          />
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-wide">{t("app.shortName")}</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
              {t("app.name")}
            </div>
          </div>
        </Link>
        <nav className="flex items-center gap-6 text-sm text-white/80">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="hover:text-white"
              activeProps={{ className: "text-white font-semibold" }}
              activeOptions={{ exact: l.to === "/" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
          <Button
            asChild
            size="sm"
            className="rounded-full bg-white px-4 text-[#0b1226] hover:bg-white/90"
          >
            <Link to="/auth">
              {t("common.signIn")} <ArrowUpRight className="ms-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Secondary bar — visitor banner */}
      <div className="hidden items-center justify-between border-b border-white/10 bg-[#101a36] px-6 py-3 text-sm lg:flex">
        <div className="text-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] text-white/40">
            {t("publicNav.locations")}
          </span>
          <span className="ms-3 font-medium text-white/90">Syria · Gulf</span>
        </div>
        <div className="text-xs text-white/60">{t("publicNav.visitorBanner")}</div>
        <button
          className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"
          aria-label="Search"
        >
          <Search className="h-4 w-4" />
        </button>
      </div>

      {/* Mobile bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#070d1c] px-4 py-3 lg:hidden">
        <Link to="/" className="flex items-center gap-2">
          <img
            src={piusadLogo.url}
            alt="PIUSAD"
            className="h-8 w-8 rounded-full bg-white object-contain p-0.5"
          />
          <span className="text-sm font-bold">{t("app.shortName")}</span>
        </Link>
        <div className="flex items-center gap-1">
          <LanguageToggle />
          <Button
            asChild
            size="sm"
            className="rounded-full bg-white text-[#0b1226] hover:bg-white/90"
          >
            <Link to="/auth">{t("common.signIn")}</Link>
          </Button>
        </div>
      </div>
      <nav className="flex overflow-x-auto border-b border-white/10 bg-[#101a36] px-4 py-2 text-sm lg:hidden">
        {navLinks.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="whitespace-nowrap px-3 py-1 text-white/70 hover:text-white"
            activeProps={{ className: "text-white font-semibold" }}
            activeOptions={{ exact: l.to === "/" }}
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

function FloatingCta({
  to,
  label,
  tone,
}: {
  to: "/apply" | "/contact" | "/programs-info";
  label: string;
  tone: "gold" | "navy";
}) {
  const styles =
    tone === "gold"
      ? "bg-[#c9a84c] text-[#0b1226] hover:bg-[#d8b862]"
      : "bg-[#101a36] text-white ring-1 ring-white/10 hover:bg-[#152045]";
  return (
    <Link
      to={to}
      className={`group relative flex h-32 w-64 flex-col justify-between overflow-hidden rounded-2xl p-5 shadow-2xl transition ${styles}`}
    >
      <div className="h-px w-10 bg-current opacity-70" />
      <div className="text-lg font-bold uppercase tracking-wide">{label}</div>
      <div className="flex justify-end">
        <span className="rounded-full bg-black/20 p-2 transition group-hover:translate-x-1">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

function DifferenceCard({
  img,
  title,
  body,
  cta,
  to,
  search,
}: {
  img: string;
  title: string;
  body: string;
  cta: string;
  to: "/about" | "/programs-info" | "/admissions-info";
  search?: { level?: ProgramLevel; college?: CollegeSlug };
}) {
  return (
    <Link
      to={to}
      search={search as never}
      className="group flex flex-col overflow-hidden rounded-2xl bg-white text-start shadow-sm ring-1 ring-black/5 transition hover:shadow-lg"
    >
      <div className="aspect-[4/3] overflow-hidden">
        <img
          src={img}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-[#0b1226]/70">{body}</p>
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#003366] group-hover:text-[#CC0000]">
          {cta} <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

function ProgramTier({
  icon,
  title,
  body,
  cta,
  level,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  cta: string;
  level: ProgramLevel;
}) {
  return (
    <Link
      to="/programs-info"
      search={{ level }}
      className="flex flex-col rounded-2xl bg-white p-6 text-start ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003366]/10 text-[#003366]">
        {icon}
      </div>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-[#0b1226]/70">{body}</p>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#CC0000]">
        {cta} <ArrowUpRight className="h-4 w-4" />
      </span>
    </Link>
  );
}

function Stat({ value, label, body }: { value: string; label: string; body: string }) {
  return (
    <div>
      <div className="text-6xl font-bold text-[#c9a84c]">{value}</div>
      <div className="mt-2 text-sm font-semibold uppercase tracking-wide text-white">{label}</div>
      <p className="mt-3 text-sm text-white/60">{body}</p>
    </div>
  );
}

function SchoolCard({
  img,
  eyebrow,
  title,
  body,
  cta,
  college,
}: {
  img: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  college: CollegeSlug;
}) {
  return (
    <Link
      to="/programs-info"
      search={{ college }}
      className="group relative block overflow-hidden rounded-2xl bg-[#0b1226] text-start text-white shadow-lg"
    >
      <img
        src={img}
        alt=""
        loading="lazy"
        className="h-72 w-full object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-90"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1226] via-[#0b1226]/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-6">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c9a84c]">
          {eyebrow}
        </div>
        <h3 className="mt-2 text-xl font-bold">{title}</h3>
        <p className="mt-2 text-sm text-white/70">{body}</p>
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold group-hover:text-[#c9a84c]">
          {cta} <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

