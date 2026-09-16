import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { PlaceholderPanel } from "@/components/public/PlaceholderPanel";
import { DegreeFacts } from "@/components/public/DegreeFacts";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/degrees/honorary")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: HonoraryDoctoratePage,
  head: () => ({
    meta: [
      { title: "Honorary Doctorate — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "The honorary doctorate at Passion International University Syria and Gulf: an award of recognition, not a study programme.",
      },
      { property: "og:title", content: "Honorary Doctorate — PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Honorary doctorate recognition at PIU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function HonoraryDoctoratePage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.academicPrograms")}
        title={t("degreePages.honorary.title")}
        subtitle={t("degreePages.honorary.subtitle")}
      />
      <section className="bg-paper py-20 md:py-28">
        <div className="site-container max-w-4xl space-y-8">
          <DegreeFacts slug="honorary-doctorate" />
          <Reveal>
            <PlaceholderPanel
              title={t("degreePages.honorary.comingSoonTitle")}
              body={t("degreePages.honorary.comingSoonBody")}
            />
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
