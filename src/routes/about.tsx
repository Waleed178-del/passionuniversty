import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Target, Compass } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/about")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AboutPage,
  head: () => ({
    meta: [
      { title: "About PIU Syria & Gulf — Vision, Mission, Goals" },
      {
        name: "description",
        content:
          "Passion International University Syria & Gulf: vision, mission, and seven strategic goals.",
      },
      { property: "og:title", content: "About PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Vision, mission, and strategic goals of PIU Syria & Gulf.",
      },
    ],
  }),
});

function AboutPage() {
  const { t } = useTranslation();
  // CMS wins when an editor has published the page; the bundled copy is the fallback.
  const cms = useCmsPage("about");
  const missionList = t("piu.about.missionList", { returnObjects: true }) as string[];
  const goalsList = t("piu.about.goalsList", { returnObjects: true }) as string[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.about.eyebrow")}
        title={cms.title ?? t("piu.about.title")}
        subtitle={cms.excerpt ?? t("piu.about.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-white py-20 text-[#0b1226] md:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
          </div>
        </section>
      ) : (
        <>
          <section className="bg-white py-20 text-[#0b1226] md:py-28">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 lg:grid-cols-2">
              <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003366] text-white">
                  <Compass className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">{t("piu.about.visionTitle")}</h2>
                <p className="mt-3 leading-relaxed text-[#0b1226]/75">
                  {t("piu.about.visionBody")}
                </p>
              </div>
              <div className="rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#CC0000] text-white">
                  <Target className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">{t("piu.about.missionTitle")}</h2>
                <p className="mt-3 text-[#0b1226]/75">{t("piu.about.missionIntro")}</p>
                <ul className="mt-4 space-y-2">
                  {missionList.map((m) => (
                    <li key={m} className="flex items-start gap-3 text-sm text-[#0b1226]/80">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#CC0000]" />
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
            <div className="mx-auto max-w-6xl px-6">
              <h2 className="text-3xl font-bold md:text-4xl">{t("piu.about.goalsTitle")}</h2>
              <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
                {goalsList.map((g, i) => (
                  <div
                    key={g}
                    className="flex items-start gap-4 rounded-xl bg-white p-5 ring-1 ring-black/5"
                  >
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#003366] font-bold text-white">
                      {i + 1}
                    </div>
                    <p className="text-sm leading-relaxed text-[#0b1226]/80">{g}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </PublicShell>
  );
}
