import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/terms")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: TermsPage,
  head: () => ({
    meta: [
      { title: "Terms of Service — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Terms governing the use of the PIU Syria & Gulf website and academic portal: accounts, academic integrity, acceptable use, fees, and intellectual property.",
      },
      { property: "og:title", content: "Terms of Service — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Usage terms for the PIU Syria & Gulf website and academic portal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type LegalSection = { h: string; body: string[] };

function TermsPage() {
  const { t } = useTranslation();
  const sections = t("legal.terms.sections", { returnObjects: true }) as LegalSection[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("legal.eyebrow")}
        title={t("legal.terms.title")}
        subtitle={t("legal.terms.intro")}
      />
      <main className="bg-background text-foreground">
        <div className="mx-auto max-w-3xl px-6 py-16">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {t("legal.terms.lastUpdated")}
          </p>
          <div className="mt-10 space-y-10">
            {sections.map((s) => (
              <section key={s.h}>
                <h2 className="text-xl font-bold">{s.h}</h2>
                {s.body.map((p, i) => (
                  <p key={i} className="mt-3 leading-relaxed text-muted-foreground">
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </div>
      </main>
    </PublicShell>
  );
}
