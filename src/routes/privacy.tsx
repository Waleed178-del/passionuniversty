import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/privacy")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy Policy — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "What personal data PIU Syria & Gulf collects through its website and academic portal, how it is used, secured, and retained, and how to exercise your data rights.",
      },
      { property: "og:title", content: "Privacy Policy — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Data collection, use, security, retention, and your privacy rights at PIU Syria & Gulf.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type LegalSection = { h: string; body: string[] };

function PrivacyPage() {
  const { t } = useTranslation();
  const sections = t("legal.privacy.sections", { returnObjects: true }) as LegalSection[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("legal.eyebrow")}
        title={t("legal.privacy.title")}
        subtitle={t("legal.privacy.intro")}
      />
      <main className="bg-background text-foreground">
        <div className="mx-auto max-w-3xl px-6 py-16">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {t("legal.privacy.lastUpdated")}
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
