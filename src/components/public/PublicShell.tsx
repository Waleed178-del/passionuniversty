import { useState, useRef, useEffect, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Facebook,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Twitter,
  Youtube,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { SiteSearchButton } from "@/components/public/SiteSearchDialog";
import { AssistantLauncher } from "@/components/public/AssistantLauncher";
import { StickyApplyBar } from "@/components/public/StickyApplyBar";
import { ContactBand } from "@/components/public/ContactBand";
import { WhatsAppFab } from "@/components/public/WhatsAppFab";
import { useDirection } from "@/hooks/useDirection";
import { useHasApplied } from "@/lib/useHasApplied";
import {
  PUBLIC_NAV_GROUPS,
  PUBLIC_PRIMARY_NAV,
  isPublicNavDropdown,
  type PublicNavDropdown,
} from "@/lib/public-nav";
import { SOCIAL_LINKS, WHATSAPP_CONTACT, approvedAccreditations } from "@/lib/public-links";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { PageTransition } from "@/components/common/PageTransition";
import { Logo } from "@/components/common/Logo";

export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="public-surface min-h-dvh bg-paper text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        {t("siteHeader.skip")}
      </a>
      <PublicTopBar />
      <main id="main" className="site-body">
        <PageTransition>{children}</PageTransition>
      </main>
      <ContactBand />
      <PublicFooter />
      <StickyApplyBar />
      <AssistantLauncher />
      <WhatsAppFab />
    </div>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.94 3.56 2.55 10.45c-1.13.42-1.13 1.02-.2 1.27l4.7 1.46 1.8 5.53c.22.6.11.84.74.84.49 0 .7-.18 1.02-.56l2.48-2.4 4.87 3.6c.9.5 1.54.24 1.76-.83l2.55-12.03c.33-1.28-.47-1.86-1.63-1.37ZM9.68 14.36l.28-4.4 7.87-4.88c.35-.2.7-.08.43.26l-6.7 6.05-.13 3.97Z" />
    </svg>
  );
}

const SOCIAL_ICONS = {
  facebook: Facebook,
  whatsapp: MessageCircle,
  telegram: TelegramIcon,
  linkedin: Linkedin,
  x: Twitter,
  instagram: Instagram,
  youtube: Youtube,
} as const;

function PublicFooter() {
  const { t } = useTranslation();
  const phone = t("publicFooter.phone");
  const socials = (Object.keys(SOCIAL_LINKS) as (keyof typeof SOCIAL_LINKS)[]).filter(
    (k) => SOCIAL_LINKS[k],
  );
  const claims = approvedAccreditations();
  const columns = 2 + PUBLIC_NAV_GROUPS.length + (socials.length ? 1 : 0);

  return (
    <footer className="bg-brand text-white">
      <div className="site-container py-14">
        <div
          className={
            columns >= 4
              ? "grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4"
              : "grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-3"
          }
        >
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-3">
              <Logo size="sm" theme="dark" />
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-bold">{t("app.shortName")}</div>
                <div className="truncate text-[11px] text-white/70">{t("app.name")}</div>
              </div>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-7 text-white/80">{t("footer.about")}</p>
            {claims.length > 0 && (
              <p className="mt-3 text-xs leading-6 text-white/70">
                {claims.map((c) => t(`accreditationClaims.${c.id}.statement`)).join(" · ")}
              </p>
            )}
          </div>

          {PUBLIC_NAV_GROUPS.map((g) => (
            <nav key={g.id} className="min-w-0" aria-label={t(g.titleKey)}>
              <h2 className="text-sm font-bold text-white">{t(g.titleKey)}</h2>
              <ul className="mt-4 space-y-2.5 text-sm">
                {g.items.map((i) => (
                  <li key={`${i.to}#${i.hash ?? ""}`}>
                    <Link
                      to={i.to}
                      hash={i.hash}
                      className="text-white/80 transition-colors hover:text-crimson-soft"
                    >
                      {t(i.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white">{t("footer.contact")}</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li className="flex items-start gap-2">
                <MapPin className="mt-1 h-4 w-4 shrink-0 text-crimson-soft" aria-hidden />
                <span>{t("piu.contact.address")}</span>
              </li>
              <li>
                <a
                  href={`mailto:${t("publicFooter.email")}`}
                  className="flex items-center gap-2 transition-colors hover:text-crimson-soft"
                >
                  <Mail className="h-4 w-4 shrink-0 text-crimson-soft" aria-hidden />
                  <span dir="ltr">{t("publicFooter.email")}</span>
                </a>
              </li>
              <li>
                <a
                  href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                  className="flex items-center gap-2 transition-colors hover:text-crimson-soft"
                >
                  <Phone className="h-4 w-4 shrink-0 text-crimson-soft" aria-hidden />
                  <span dir="ltr">{phone}</span>
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/${t("publicFooter.whatsapp").replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 transition-colors hover:text-crimson-soft"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-crimson-soft" aria-hidden />
                  <span dir="ltr">{t("publicFooter.whatsapp")}</span>
                </a>
              </li>
            </ul>
          </div>

          {socials.length > 0 && (
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">{t("footer.followUs")}</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {socials.map((k) => {
                  const Icon = SOCIAL_ICONS[k];
                  return (
                    <li key={k}>
                      <a
                        href={SOCIAL_LINKS[k]}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t(`footer.social.${k}`)}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-crimson-soft hover:text-crimson-soft"
                      >
                        <Icon className="h-5 w-5" aria-hidden />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-white/15 py-5 text-xs text-white/70">
        <div className="site-container flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <span>
            © {new Date().getFullYear()} {t("app.name")} — {t("landing.footerRights")}
          </span>
          <span aria-hidden="true">·</span>
          <Link to="/privacy" className="hover:text-crimson-soft">
            {t("publicFooter.privacy")}
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="hover:text-crimson-soft">
            {t("publicFooter.terms")}
          </Link>
        </div>
      </div>
    </footer>
  );
}

function NavDropdown({ entry }: { entry: PublicNavDropdown }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Click locks the panel open, so cursor drift can never collapse it.
  const [locked, setLocked] = useState(false);

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  // Small exit buffer for hover-opened panels; locked panels stay put.
  const scheduleClose = () => {
    if (locked) return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 220);
  };

  useEffect(() => cancelClose, []);

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setLocked(false);
      }}
      modal={false}
    >
      <DropdownMenuTrigger
        onClick={(e) => {
          e.preventDefault();
          cancelClose();
          if (open && locked) {
            setLocked(false);
            setOpen(false);
          } else {
            setLocked(true);
            setOpen(true);
          }
        }}
        onPointerEnter={() => {
          cancelClose();
          setOpen(true);
        }}
        onPointerLeave={scheduleClose}
        className="nav-underline flex items-center gap-1 whitespace-nowrap transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
      >
        {t(entry.labelKey)}
        <ChevronDown
          className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={0}
        // No dead gap: the panel touches the trigger, and the padded top edge
        // acts as the bridge zone for the travelling cursor.
        onPointerEnter={cancelClose}
        onPointerLeave={scheduleClose}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="z-50 min-w-[15rem] rounded-lg border border-line bg-paper p-2 shadow-[var(--shadow-brand-md)]"
      >
        {entry.items.map((item) => (
          <DropdownMenuItem key={`${item.to}#${item.hash ?? ""}`} asChild className="p-0">
            <Link
              to={item.to}
              hash={item.hash}
              onClick={() => {
                setLocked(false);
                setOpen(false);
              }}
              className={cn(
                "block w-full cursor-pointer rounded-md px-3 py-2 text-sm text-ink hover:bg-surface hover:text-brand-ink focus:bg-surface focus:text-brand-ink",
                item.indent && "ms-3 border-s-2 border-brand/20 ps-3 text-[13px] text-ink/85",
              )}
              activeProps={{ className: "bg-brand/5 text-brand-ink font-semibold" }}
              activeOptions={{ exact: item.to === "/", includeHash: true }}
            >
              {t(item.labelKey)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PublicTopBar() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { rtl } = useDirection();
  const hasApplied = useHasApplied();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 shadow-[var(--shadow-brand-sm)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] ltr:max-w-[1640px] items-center justify-between gap-4 px-4 sm:px-6 xl:h-[76px] xl:gap-4 xl:px-6 min-[1440px]:gap-6 min-[1440px]:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-3 me-1" aria-label={t("app.name")}>
          <Logo
            variant="full"
            size="md"
            eager
            className="gap-2 xl:max-[1439px]:[&>span:last-child]:hidden"
          />
        </Link>

        <nav
          aria-label={t("siteHeader.primaryNav")}
          className="hidden min-w-0 flex-1 items-center justify-center gap-x-3 text-[15px] font-medium text-ink xl:rtl:flex min-[1440px]:gap-x-6 min-[1600px]:flex ltr:min-[1600px]:gap-x-5"
        >
          {PUBLIC_PRIMARY_NAV.map((entry) => {
            if (isPublicNavDropdown(entry)) {
              return <NavDropdown key={entry.id} entry={entry} />;
            }
            return (
              <Link
                key={`${entry.to}#${entry.hash ?? ""}`}
                to={entry.to}
                hash={entry.hash}
                className="nav-underline whitespace-nowrap transition-colors hover:text-brand-ink"
                activeProps={{ className: "text-brand-ink font-semibold" }}
                activeOptions={{ exact: entry.to === "/", includeHash: true }}
              >
                {t(entry.labelKey)}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <div className="hidden xl:rtl:block min-[1600px]:block">
            <SiteSearchButton compact />
          </div>
          <div className="hidden xl:rtl:block min-[1600px]:block">
            <LanguageToggle />
          </div>
          <div className="hidden xl:rtl:block min-[1600px]:block">
            <AccountMenu compact />
          </div>
          {!hasApplied && (
            <Button
              asChild
              variant="brand"
              size="sm"
              className="hidden max-w-[16rem] truncate px-3 sm:inline-flex"
            >
              <Link to="/apply">{t("siteHeader.apply")}</Link>
            </Button>
          )}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("common.menu")}
                className="min-h-11 min-w-11 text-brand-ink hover:bg-brand/5 hover:text-brand-ink xl:rtl:hidden min-[1600px]:hidden"
              >
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side={rtl ? "left" : "right"}
              className="flex w-[86vw] max-w-sm flex-col gap-0 border-line bg-paper p-0 text-ink"
            >
              <SheetHeader className="border-b border-line p-4 text-start">
                <SheetTitle className="text-start text-base text-brand-ink">
                  {t("common.menu")}
                </SheetTitle>
              </SheetHeader>
              <nav className="flex-1 overflow-y-auto p-2" aria-label={t("siteHeader.primaryNav")}>
                {PUBLIC_PRIMARY_NAV.map((entry) => {
                  if (isPublicNavDropdown(entry)) {
                    return (
                      <MobileNavGroup key={entry.id} entry={entry} close={() => setOpen(false)} />
                    );
                  }
                  return (
                    <SheetClose asChild key={`${entry.to}#${entry.hash ?? ""}`}>
                      <Link
                        to={entry.to}
                        hash={entry.hash}
                        className="block rounded-lg px-4 py-3 text-base text-ink hover:bg-surface hover:text-brand-ink"
                        activeProps={{
                          className: "bg-brand/5 text-brand-ink font-semibold",
                        }}
                        activeOptions={{ exact: entry.to === "/", includeHash: true }}
                      >
                        {t(entry.labelKey)}
                      </Link>
                    </SheetClose>
                  );
                })}
              </nav>
              <div className="space-y-3 border-t border-line p-4">
                <SiteSearchButton />
                {!hasApplied && (
                  <SheetClose asChild>
                    <Button asChild variant="brandRed" size="cta" className="w-full">
                      <Link to="/apply">{t("siteHeader.apply")}</Link>
                    </Button>
                  </SheetClose>
                )}
                <div className="flex items-center justify-between gap-2">
                  <AccountMenu />
                  <LanguageToggle />
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function MobileNavGroup({ entry, close }: { entry: PublicNavDropdown; close: () => void }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  return (
    <Collapsible open={expanded} onOpenChange={setExpanded}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-lg px-4 py-3 text-base text-ink hover:bg-surface hover:text-brand-ink"
          aria-expanded={expanded}
        >
          <span>{t(entry.labelKey)}</span>
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="space-y-1 border-s-2 border-brand/20 ms-4 ps-2 py-1">
          {entry.items.map((item) => (
            <li key={`${item.to}#${item.hash ?? ""}`}>
              <SheetClose asChild>
                <Link
                  to={item.to}
                  hash={item.hash}
                  onClick={() => close()}
                  className={cn(
                    "block rounded-lg px-4 py-2.5 text-sm text-ink hover:bg-surface hover:text-brand-ink",
                    item.indent && "ms-3 border-s-2 border-brand/20 ps-3 text-[13px] text-ink/85",
                  )}
                  activeProps={{
                    className: "bg-brand/5 text-brand-ink font-semibold",
                  }}
                  activeOptions={{ exact: item.to === "/", includeHash: true }}
                >
                  {t(item.labelKey)}
                </Link>
              </SheetClose>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PublicHero({
  eyebrow,
  title,
  subtitle,
  imageUrl,
  imageAlt = "",
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  imageUrl?: string | null;
  imageAlt?: string;
}) {
  const { t } = useTranslation();
  const { rtl } = useDirection();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = PUBLIC_PRIMARY_NAV.flatMap((entry) =>
    isPublicNavDropdown(entry) ? entry.items : [entry],
  ).find((l) => l.to !== "/" && !l.hash && l.to === pathname);
  const Chevron = rtl ? ChevronLeft : ChevronRight;

  return (
    <section
      className={cn(
        "relative isolate overflow-hidden border-b border-line",
        imageUrl ? "bg-brand text-white" : "bg-surface",
      )}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={imageAlt}
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
      ) : null}
      {imageUrl ? <span aria-hidden className="absolute inset-0 -z-10 bg-brand/75" /> : null}
      <div className="site-container py-16 md:py-24">
        {current && (
          <nav aria-label={t("publicFooter.breadcrumb")} className="mb-5">
            <ol
              className={cn(
                "flex flex-wrap items-center gap-1 text-sm",
                imageUrl ? "text-white/80" : "text-ink/80",
              )}
            >
              <li>
                <Link to="/" className={imageUrl ? "hover:text-white" : "hover:text-brand-ink"}>
                  {t("publicNav.home")}
                </Link>
              </li>
              <li aria-hidden="true">
                <Chevron className="h-3.5 w-3.5" />
              </li>
              <li aria-current="page" className={imageUrl ? "text-white" : "text-brand-ink"}>
                {t(current.labelKey)}
              </li>
            </ol>
          </nav>
        )}
        {eyebrow && (
          <div className="mb-4 inline-flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-crimson">
              {eyebrow}
            </span>
            <span className="h-px w-10 bg-crimson" />
          </div>
        )}

        <h1 className={cn("site-h1", imageUrl ? "text-white" : "text-brand-ink")}>{title}</h1>
        {subtitle && (
          <p className={cn("site-body-lg mt-6 max-w-3xl", imageUrl ? "text-white/90" : "text-ink")}>
            {subtitle}
          </p>
        )}
      </div>
    </section>
  );
}
