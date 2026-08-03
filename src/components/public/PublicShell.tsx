import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import piusadLogo from "@/assets/piusad-logo.jpg.asset.json";

export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-[#0b1226] text-white">
      <PublicTopBar />
      {children}
      <footer className="bg-[#070d1c] py-10 text-center text-xs text-white/50">
        © {new Date().getFullYear()} {t("app.name")} — {t("landing.footerRights")}
      </footer>
    </div>
  );
}

export function PublicTopBar() {
  const { t } = useTranslation();
  const navLinks = [
    { to: "/", label: t("publicNav.home") },
    { to: "/about", label: t("publicNav.about") },
    { to: "/programs-info", label: t("publicNav.programs") },
    { to: "/admissions-info", label: t("publicNav.admissions") },
    { to: "/faqs", label: t("piu.nav.faqs") },
    { to: "/accreditations", label: t("piu.nav.accreditations") },
    { to: "/news", label: t("piu.nav.news") },
    { to: "/contact", label: t("publicNav.contact") },
  ] as const;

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

export function PublicHero({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <section className="border-b border-white/10 bg-[#0b1226] px-6 py-20 md:px-16 md:py-28">
      <div className="mx-auto max-w-5xl">
        {eyebrow && (
          <div className="mb-4 inline-flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#c9a84c]">
              {eyebrow}
            </span>
            <span className="h-px w-10 bg-[#c9a84c]" />
          </div>
        )}
        <h1 className="text-4xl font-bold leading-tight md:text-6xl">{title}</h1>
        {subtitle && <p className="mt-6 max-w-3xl text-lg text-white/70">{subtitle}</p>}
      </div>
    </section>
  );
}
