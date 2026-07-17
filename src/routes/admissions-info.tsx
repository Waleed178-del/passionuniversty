import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admissions-info")({
  component: AdmissionsPage,
  head: () => ({
    meta: [
      { title: "Admissions — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "How to apply to PIU Syria & Gulf: requirements, steps, deadlines, and tuition information.",
      },
      { property: "og:title", content: "Admissions at PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Requirements, steps, deadlines, and tuition for prospective students.",
      },
    ],
  }),
});

function AdmissionsPage() {
  const { t } = useTranslation();
  const steps = t("admissionsInfo.steps", { returnObjects: true }) as { title: string; body: string }[];
  const requirements = t("admissionsInfo.requirements", { returnObjects: true }) as string[];

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.admissions")}
        title={t("admissionsInfo.title")}
        subtitle={t("admissionsInfo.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-3xl font-bold md:text-4xl">{t("admissionsInfo.stepsTitle")}</h2>
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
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
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold md:text-4xl">{t("admissionsInfo.reqTitle")}</h2>
            <ul className="mt-6 space-y-3">
              {requirements.map((r) => (
                <li key={r} className="flex items-start gap-3 text-[#0b1226]/80">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#CC0000]" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-[#0b1226] p-8 text-white">
            <h3 className="text-xl font-bold">{t("admissionsInfo.tuitionTitle")}</h3>
            <p className="mt-3 text-white/70">{t("admissionsInfo.tuitionBody")}</p>
            <div className="mt-6 border-t border-white/10 pt-6">
              <h4 className="font-semibold text-[#c9a84c]">{t("admissionsInfo.deadlinesTitle")}</h4>
              <p className="mt-2 text-sm text-white/70">{t("admissionsInfo.deadlinesBody")}</p>
            </div>
            <Button
              asChild
              size="lg"
              className="mt-8 w-full rounded-full bg-[#c9a84c] text-[#0b1226] hover:bg-[#d8b862]"
            >
              <Link to="/auth">
                {t("admissionsInfo.startApp")} <ArrowUpRight className="ms-1 h-4 w-4" />
              </Link>
            </Button>
            <p className="mt-3 text-center text-xs text-white/50">{t("admissionsInfo.accountNote")}</p>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
