import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/admissions-info")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdmissionsPage,
  head: () => ({
    meta: [
      { title: "Admissions — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Three-step admission, age-based Bachelor tracks, FA25/FAL25 cycles, and scholarships at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "Admissions at PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Steps, tracks, cycles, and scholarships for prospective students.",
      },
    ],
  }),
});

type Step = { title: string; body: string };
type Track = { age: string; duration: string };

function AdmissionsPage() {
  const { t } = useTranslation();
  // CMS wins when an editor has published the "admissions" page; the bundled
  // copy is the fallback so an unauthored CMS never leaves a blank page.
  const cms = useCmsPage("admissions");
  const steps = t("piu.admissions.steps", { returnObjects: true }) as Step[];
  const tracks = t("piu.admissions.tracks", { returnObjects: true }) as Track[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.admissions")}
        title={cms.title ?? t("piu.admissions.title")}
        subtitle={cms.excerpt ?? t("piu.admissions.sub")}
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
            <div className="mx-auto max-w-6xl px-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {steps.map((s, i) => (
                  <div key={s.title} className="rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5">
                    <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#003366] font-bold text-white">
                      {i + 1}
                    </div>
                    <h3 className="text-lg font-bold">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#0b1226]/70">{s.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-2">
              <div>
                <h2 className="text-3xl font-bold md:text-4xl">{t("piu.admissions.tracksTitle")}</h2>
                <p className="mt-3 text-[#0b1226]/70">{t("piu.admissions.tracksIntro")}</p>
                <div className="mt-6 overflow-hidden rounded-xl bg-white ring-1 ring-black/5">
                  <table className="w-full text-sm">
                    <thead className="bg-[#0b1226] text-white">
                      <tr>
                        <th className="px-4 py-3 text-start">{t("admissionsInfo.colAge")}</th>
                        <th className="px-4 py-3 text-start">{t("admissionsInfo.colDuration")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tracks.map((r, i) => (
                        <tr key={`${r.age}-${i}`} className={i % 2 ? "bg-[#f6f4ef]" : ""}>
                          <td className="px-4 py-3 font-medium">{r.age}</td>
                          <td className="px-4 py-3 text-[#0b1226]/75">{r.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-2xl bg-[#0b1226] p-8 text-white">
                  <h3 className="text-xl font-bold text-[#c9a84c]">
                    {t("piu.admissions.cycleTitle")}
                  </h3>
                  <p className="mt-3 text-white/80">{t("piu.admissions.cycleBody")}</p>
                </div>
                <div className="rounded-2xl bg-[#c9a84c] p-8 text-[#0b1226]">
                  <h3 className="text-xl font-bold">{t("piu.admissions.scholarshipTitle")}</h3>
                  <p className="mt-3 text-[#0b1226]/80">{t("piu.admissions.scholarshipBody")}</p>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Apply CTA stays visible whether the copy is bundled or CMS-authored. */}
      <section className="bg-[#0b1226] py-14">
        <div className="mx-auto flex max-w-5xl justify-center px-6">
          <Button
            asChild
            size="lg"
            className="rounded-full bg-[#c9a84c] px-8 text-[#0b1226] hover:bg-[#d8b862]"
          >
            <Link to="/apply">
              {t("admissionsInfo.startApp")} <ArrowUpRight className="ms-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </PublicShell>
  );
}
