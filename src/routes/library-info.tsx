import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpen, Search, Bookmark, LogIn } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Public storefront for the Digital Library. The catalogue itself lives behind
// sign-in (borrowing is tied to a student/staff account), so this page tells
// prospective visitors what the library offers and routes them to sign in
// instead of bouncing them off a login wall from the footer link.
export const Route = createFileRoute("/library-info")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: LibraryInfoPage,
  head: () => ({
    meta: [
      { title: "Digital Library — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Explore the PIU digital library: a searchable catalogue, online reservations, and loan tracking for enrolled students and staff.",
      },
      { property: "og:title", content: "Digital Library — PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "A searchable catalogue, online reservations, and loan tracking for PIU students and staff.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function LibraryInfoPage() {
  const { t } = useTranslation();

  const features = [
    { icon: Search, title: t("publicLibrary.f1Title"), body: t("publicLibrary.f1Body") },
    { icon: Bookmark, title: t("publicLibrary.f2Title"), body: t("publicLibrary.f2Body") },
    { icon: BookOpen, title: t("publicLibrary.f3Title"), body: t("publicLibrary.f3Body") },
  ];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("footer.libraryLink")}
        title={t("publicLibrary.title")}
        subtitle={t("publicLibrary.subtitle")}
      />

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {features.map((f, i) => (
              <Reveal key={f.title} delay={i * 100}>
                <div className="h-full rounded-2xl bg-surface p-6 ring-1 ring-black/5">
                  <f.icon className="h-6 w-6 text-brand" />
                  <h2 className="mt-4 text-lg font-bold">{f.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink">{f.body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delay={200}>
            <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl bg-brand p-8 text-center text-white">
              <p className="max-w-2xl text-base font-medium">{t("publicLibrary.ctaBody")}</p>
              <Button asChild variant="secondary" size="lg">
                <Link to="/auth" search={{ redirect: "/library" }}>
                  <LogIn className="me-2 h-4 w-4" />
                  {t("publicLibrary.ctaSignIn")}
                </Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
