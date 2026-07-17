import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import piusadLogo from "@/assets/piusad-logo.jpg.asset.json";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-3">
          <img
            src={piusadLogo.url}
            alt="PIUSAD"
            className="h-12 w-12 rounded-md object-contain bg-white"
          />
          <div className="leading-tight">
            <div className="text-sm font-semibold">{t("app.shortName")}</div>
            <div className="text-xs text-muted-foreground">{t("app.name")}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
          <Button asChild variant="default" size="sm">
            <Link to="/auth">{t("common.signIn")}</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col items-center px-6 py-24 text-center">
        <img
          src={piusadLogo.url}
          alt="PIUSAD"
          className="mb-8 h-32 w-32 rounded-full object-contain bg-white shadow-lg"
        />
        <div className="rounded-full border border-border bg-card px-4 py-1 text-xs font-medium text-muted-foreground">
          {t("app.tagline")}
        </div>
        <h1 className="mt-6 text-4xl font-bold tracking-tight md:text-6xl">
          {t("landing.hero")}
        </h1>
        <p className="mt-6 max-w-2xl text-base text-muted-foreground md:text-lg">
          {t("landing.sub")}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/auth">{t("landing.cta")}</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <a href="#about">{t("landing.learnMore")}</a>
          </Button>
        </div>

        <div id="about" className="mt-24 grid w-full grid-cols-1 gap-4 md:grid-cols-3">
          {["academic", "learning", "services"].map((key) => (
            <div key={key} className="rounded-lg border border-border bg-card p-6 text-start">
              <div className="text-sm font-semibold text-primary">{t(`sidebar.${key}`)}</div>
              <div className="mt-2 text-xs text-muted-foreground">{t("app.tagline")}</div>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-border px-6 py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {t("app.name")}
      </footer>
    </div>
  );
}
