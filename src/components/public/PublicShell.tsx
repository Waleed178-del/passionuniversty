import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  ChevronLeft,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
} from "lucide-react";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { SiteSearchButton } from "@/components/public/SiteSearchDialog";
import { AssistantLauncher } from "@/components/public/AssistantLauncher";
import { useDirection } from "@/hooks/useDirection";
import { PUBLIC_NAV_GROUPS, PUBLIC_PRIMARY_NAV } from "@/lib/public-nav";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import piusadLogo from "@/assets/piusad-logo.png?format=webp&w=128&quality=85&as=url";


export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-navy text-white">
      <PublicTopBar />
      <main>{children}</main>
      <PublicFooter />
      <AssistantLauncher />
    </div>
  );
}

function PublicFooter() {
  const { t } = useTranslation();
  const phone = t("publicFooter.phone");
  return (
    <footer className="border-t border-white/10 bg-navy-deep text-white/70">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
          <div className="col-span-2 min-w-0 sm:col-span-3 lg:col-span-1">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={piusadLogo}
                alt="PIUSAD"
                className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-bold text-white">{t("app.shortName")}</div>
                <div className="truncate text-[10px] uppercase tracking-[0.2em] text-white/40">
                  {t("app.name")}
                </div>
              </div>
            </div>
            <ul className="mt-4 space-y-2 text-xs text-white/50">
              <li className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" />
                <span>{t("piu.contact.address")}</span>
              </li>
              <li>
                <a
                  href={`mailto:${t("publicFooter.email")}`}
                  className="flex items-center gap-2 hover:text-white"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-gold" />
                  <span dir="ltr">{t("publicFooter.email")}</span>
                </a>
              </li>
              <li>
                <a
                  href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                  className="flex items-center gap-2 hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0 text-gold" />
                  <span dir="ltr">{phone}</span>
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/${t("publicFooter.whatsapp").replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0 text-gold" />
                  <span dir="ltr">{t("publicFooter.whatsapp")}</span>
                </a>
              </li>
            </ul>
          </div>

          {PUBLIC_NAV_GROUPS.map((g) => (
            <nav key={g.id} className="min-w-0" aria-label={t(g.titleKey)}>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
                {t(g.titleKey)}
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {g.items.map((i) => (
                  <li key={`${i.to}#${i.hash ?? ""}`}>
                    <Link to={i.to} hash={i.hash} className="hover:text-white">
                      {t(i.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-xs text-white/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-6">
          <span>
            © {new Date().getFullYear()} {t("app.name")} — {t("landing.footerRights")}
          </span>
          <span aria-hidden="true">·</span>
          <Link to="/privacy" className="hover:text-white">
            {t("publicFooter.privacy")}
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="hover:text-white">
            {t("publicFooter.terms")}
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function PublicTopBar() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { rtl } = useDirection();
  const navLinks = PUBLIC_PRIMARY_NAV.map((l) => ({ to: l.to, label: t(l.labelKey) }));


  return (
    <>
      <div className="hidden items-center justify-between gap-4 border-b border-white/10 bg-navy-deep px-6 py-4 xl:flex">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <img
            src={piusadLogo}
            alt="PIUSAD"
            className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5"
          />
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-bold tracking-wide">{t("app.shortName")}</div>
            <div className="truncate text-[10px] uppercase tracking-[0.2em] text-white/50">
              {t("app.name")}
            </div>
          </div>
        </Link>
        <nav className="flex min-w-0 flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-white/80">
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
        <div className="flex shrink-0 items-center gap-2">
          <LanguageToggle />
          <AccountMenu />
        </div>
      </div>

      <div className="hidden items-center justify-between gap-4 border-b border-white/10 bg-navy-panel px-6 py-3 text-sm xl:flex">
        <div className="min-w-0 text-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] text-white/40">
            {t("publicNav.locations")}
          </span>
          <span className="ms-3 font-medium text-white/90">Syria · Gulf</span>
        </div>
        <div className="truncate text-xs text-white/60">{t("publicNav.visitorBanner")}</div>
        <SiteSearchButton />
      </div>

      {/* Compact bar with drawer navigation below xl */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-navy-deep px-4 py-3 xl:hidden">
        <Link to="/" className="flex min-w-0 items-center gap-2">
          <img
            src={piusadLogo}
            alt="PIUSAD"
            className="h-8 w-8 shrink-0 rounded-full bg-white object-contain p-0.5"
          />
          <span className="truncate text-sm font-bold">{t("app.shortName")}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <SiteSearchButton compact />
          <AccountMenu compact />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("common.menu")}
                className="text-white hover:bg-white/10 hover:text-white"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side={rtl ? "left" : "right"}
              className="flex w-[86vw] max-w-sm flex-col gap-0 border-white/10 bg-navy p-0 text-white"
            >
              <SheetHeader className="border-b border-white/10 p-4 text-start">
                <SheetTitle className="text-start text-base text-white">
                  {t("common.menu")}
                </SheetTitle>
              </SheetHeader>
              <nav className="flex-1 overflow-y-auto p-2">
                {navLinks.map((l) => (
                  <SheetClose asChild key={l.to}>
                    <Link
                      to={l.to}
                      className="block rounded-lg px-4 py-3 text-sm text-white/75 hover:bg-white/5 hover:text-white"
                      activeProps={{ className: "bg-white/10 text-white font-semibold" }}
                      activeOptions={{ exact: l.to === "/" }}
                    >
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
              <div className="flex items-center justify-between gap-2 border-t border-white/10 p-4">
                <span className="truncate text-xs text-white/50">Syria · Gulf</span>
                <div className="flex shrink-0 items-center gap-1">
                  <LanguageToggle />
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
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
  const { t } = useTranslation();
  const { rtl } = useDirection();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = PUBLIC_PRIMARY_NAV.find((l) => l.to !== "/" && l.to === pathname);
  const Chevron = rtl ? ChevronLeft : ChevronRight;

  return (
    <section className="border-b border-white/10 bg-navy px-6 py-20 md:px-16 md:py-28">
      <div className="mx-auto max-w-5xl">
        {current && (
          <nav aria-label={t("publicFooter.breadcrumb")} className="mb-4">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-white/50">
              <li>
                <Link to="/" className="hover:text-white">
                  {t("publicNav.home")}
                </Link>
              </li>
              <li aria-hidden="true">
                <Chevron className="h-3 w-3" />
              </li>
              <li aria-current="page" className="text-white/80">
                {t(current.labelKey)}
              </li>
            </ol>
          </nav>
        )}
        {eyebrow && (
          <div className="mb-4 inline-flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">
              {eyebrow}
            </span>
            <span className="h-px w-10 bg-gold" />
          </div>
        )}

        <h1 className="text-4xl font-bold leading-tight md:text-6xl">{title}</h1>
        {subtitle && <p className="mt-6 max-w-3xl text-lg text-white/70">{subtitle}</p>}
      </div>
    </section>
  );
}
