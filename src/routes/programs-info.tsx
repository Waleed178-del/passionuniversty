import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, GraduationCap } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/programs-info")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProgramsPage,
  head: () => ({
    meta: [
      { title: "Programs — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Seven colleges, dozens of specializations across Diploma, Bachelor's, Master's, and Doctorate at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "Programs at PIU Syria & Gulf" },
      {
        property: "og:description",
        content:
          "Explore seven colleges and full degree tracks — Diploma, Bachelor's, Master's, Doctorate.",
      },
    ],
  }),
});

type College = { name: string; count: number };
type MatrixRow = { name: string; credits: string; duration: string; note: string };

function ProgramsPage() {
  const { t } = useTranslation();
  const colleges = t("piu.programs.colleges", { returnObjects: true }) as College[];
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.programs")}
        title={t("piu.programs.title")}
        subtitle={t("piu.programs.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {colleges.map((c) => (
              <div
                key={c.name}
                className="rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#003366] text-white">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold leading-tight">{c.name}</h3>
                <p className="mt-3 text-sm text-[#0b1226]/70">
                  <span className="font-semibold text-[#CC0000]">{c.count}</span>{" "}
                  {t("piu.programs.specializationsLabel")}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-3xl font-bold md:text-4xl">{t("piu.programs.degreeMatrixTitle")}</h2>
          <div className="mt-8 overflow-hidden rounded-2xl bg-white ring-1 ring-black/5">
            <table className="w-full text-sm">
              <thead className="bg-[#0b1226] text-white">
                <tr className="text-start">
                  <th className="px-4 py-3 text-start">—</th>
                  <th className="px-4 py-3 text-start">Credits</th>
                  <th className="px-4 py-3 text-start">Duration</th>
                  <th className="px-4 py-3 text-start">Notes</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((r, i) => (
                  <tr key={r.name} className={i % 2 ? "bg-[#f6f4ef]" : ""}>
                    <td className="px-4 py-3 font-semibold">{r.name}</td>
                    <td className="px-4 py-3 text-[#0b1226]/75">{r.credits}</td>
                    <td className="px-4 py-3 text-[#0b1226]/75">{r.duration}</td>
                    <td className="px-4 py-3 text-[#0b1226]/60">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="bg-[#0b1226] py-16 text-white">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">{t("programsInfo.ctaTitle")}</h2>
          <p className="max-w-2xl text-white/70">{t("programsInfo.ctaBody")}</p>
          <Button
            asChild
            size="lg"
            className="rounded-full bg-[#c9a84c] px-8 text-[#0b1226] hover:bg-[#d8b862]"
          >
            <Link to="/admissions-info">
              {t("landing.applyNow")} <ArrowUpRight className="ms-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </PublicShell>
  );
}
