import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GraduationCap, BookOpen, Award, Users, ArrowUpRight } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/programs-info")({
  component: ProgramsPage,
  head: () => ({
    meta: [
      { title: "Programs — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Explore undergraduate, master's, doctoral, and professional certificate programs at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "Programs at PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Undergraduate, master's, doctoral, and professional certificate programs.",
      },
    ],
  }),
});

const tiers = [
  { icon: GraduationCap, key: "undergrad" },
  { icon: BookOpen, key: "master" },
  { icon: Award, key: "doctorate" },
  { icon: Users, key: "certificates" },
] as const;

function ProgramsPage() {
  const { t } = useTranslation();
  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.programs")}
        title={t("programsInfo.title")}
        subtitle={t("programsInfo.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {tiers.map(({ icon: Icon, key }) => (
              <div
                key={key}
                className="flex flex-col rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#003366] text-white">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold">{t(`landing.${key}`)}</h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-[#0b1226]/70">
                  {t(`landing.${key}Body`)}
                </p>
                <ul className="mt-5 space-y-1 text-sm text-[#0b1226]/80">
                  {(t(`programsInfo.${key}List`, { returnObjects: true }) as string[]).map((li) => (
                    <li key={li} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#CC0000]" />
                      {li}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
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
