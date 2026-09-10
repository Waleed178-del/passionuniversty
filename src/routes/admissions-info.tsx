import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { isAdmissionsOpen, SCHOLARSHIP_POLICY } from "@/lib/public-links";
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
          "Three-step admission, age-based Bachelor tracks, admission cycles, and scholarship information at PIU Syria & Gulf.",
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
  // Evaluated after mount so SSR and client agree regardless of clock skew.
  const [cycleOpen, setCycleOpen] = useState(false);
  useEffect(() => {
    setCycleOpen(isAdmissionsOpen());
  }, []);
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
        <section className="bg-paper py-20 text-brand-ink md:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-ink" value={cms.body} />
          </div>
        </section>
      ) : (
        <>
          <section className="bg-paper py-20 text-brand-ink md:py-28">
            <div className="mx-auto max-w-6xl px-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {steps.map((s, i) => (
                  <div key={s.title} className="rounded-2xl bg-surface p-6 ring-1 ring-black/5">
                    <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand font-bold text-white">
                      {i + 1}
                    </div>
                    <h3 className="text-lg font-bold">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink">{s.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-surface py-20 text-brand-ink md:py-28">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-2">
              <div>
                <h2 className="site-h2">{t("piu.admissions.tracksTitle")}</h2>
                <p className="mt-3 text-ink">{t("piu.admissions.tracksIntro")}</p>
                <div className="mt-6 overflow-hidden rounded-xl bg-paper ring-1 ring-black/5">
                  <table className="w-full text-sm">
                    <thead className="bg-brand text-white">
                      <tr>
                        <th className="px-4 py-3 text-start">{t("admissionsInfo.colAge")}</th>
                        <th className="px-4 py-3 text-start">{t("admissionsInfo.colDuration")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tracks.map((r, i) => (
                        <tr key={`${r.age}-${i}`} className={i % 2 ? "bg-surface" : ""}>
                          <td className="px-4 py-3 font-medium">{r.age}</td>
                          <td className="px-4 py-3 text-ink">{r.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-6">
                {/* Cycle state is derived from ADMISSIONS_CYCLE (gate G4), never a hardcoded year. */}
                <div className="rounded-2xl bg-brand p-8 text-white">
                  <h3 className="text-xl font-bold text-white">
                    {t("piu.admissions.cycleTitle")}
                  </h3>
                  <p className="mt-3 text-white/90">
                    {cycleOpen
                      ? t("piu.admissions.cycleOpenBody")
                      : t("piu.admissions.cycleClosedBody")}
                  </p>
                </div>
                {/* Scholarship percentages render only once policy gate G2 is approved. */}
                <div className="rounded-2xl border-s-4 border-crimson bg-paper p-8 text-brand-ink ring-1 ring-line">
                  <h3 className="text-xl font-bold">{t("piu.admissions.scholarshipTitle")}</h3>
                  <p className="mt-3 text-ink">
                    {SCHOLARSHIP_POLICY.approved
                      ? t("piu.admissions.scholarshipBody")
                      : t("piu.admissions.scholarshipNeutralBody")}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Apply CTA stays visible whether the copy is bundled or CMS-authored. */}
      <section className="border-t border-line bg-surface py-14">
        <div className="mx-auto flex max-w-5xl justify-center px-6">
          <Button asChild size="lg" variant="brand" className="px-8">
            <Link to="/apply">
              {t("admissionsInfo.startApp")} <ArrowUpRight className="ms-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </PublicShell>
  );
}
