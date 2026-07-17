import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import leadershipImg from "@/assets/leadership.jpg";
import communityImg from "@/assets/community.jpg";
import researchImg from "@/assets/research.jpg";

export const Route = createFileRoute("/about")({
  component: AboutPage,
  head: () => ({
    meta: [
      { title: "About PIU Syria & Gulf — Mission, Vision, Values" },
      {
        name: "description",
        content:
          "Learn about Passion International University Syria & Gulf: our mission, vision, values, and academic leadership.",
      },
      { property: "og:title", content: "About PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Mission, vision, values and leadership of PIU Syria & Gulf.",
      },
    ],
  }),
});

function AboutPage() {
  const { t } = useTranslation();
  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.about")}
        title={t("about.title")}
        subtitle={t("about.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 lg:grid-cols-3">
          <Card img={leadershipImg} title={t("about.missionTitle")} body={t("about.missionBody")} />
          <Card img={communityImg} title={t("about.visionTitle")} body={t("about.visionBody")} />
          <Card img={researchImg} title={t("about.valuesTitle")} body={t("about.valuesBody")} />
        </div>
      </section>

      <section className="bg-[#f6f4ef] py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-3xl font-bold md:text-4xl">{t("about.historyTitle")}</h2>
          <p className="mt-6 text-lg leading-relaxed text-[#0b1226]/80">{t("about.historyBody")}</p>
        </div>
      </section>
    </PublicShell>
  );
}

function Card({ img, title, body }: { img: string; title: string; body: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <img src={img} alt="" loading="lazy" className="h-48 w-full object-cover" />
      <div className="p-6">
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="mt-3 text-sm leading-relaxed text-[#0b1226]/70">{body}</p>
      </div>
    </div>
  );
}
