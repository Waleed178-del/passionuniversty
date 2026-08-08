import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Award } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsPage } from "@/lib/cms";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/accreditations")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AccreditationsPage,
  head: () => ({
    meta: [
      { title: "Accreditations & Memberships — PIU Syria & Gulf" },
      {
        name: "description",
        content: "ASIC, CHEA, INQAAHE, and AAU accreditations and memberships at PIU Syria & Gulf.",
      },
      { property: "og:title", content: "PIU Accreditations & Memberships" },
      {
        property: "og:description",
        content: "International recognition of academic quality and institutional governance.",
      },
    ],
  }),
});

type Item = { name: string; date: string; body: string };

function AccreditationsPage() {
  const { t } = useTranslation();
  const items = t("piu.accreditations.items", { returnObjects: true }) as Item[];
  const cms = useCmsPage("accreditations");

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("piu.nav.accreditations")}
        title={cms.title ?? t("piu.accreditations.title")}
        subtitle={cms.excerpt ?? t("piu.accreditations.sub")}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-white py-20 text-[#0b1226] md:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-[#0b1226]/85" value={cms.body} />
          </div>
        </section>
      ) : null}

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {items.map((i) => (
              <div key={i.name} className="rounded-2xl bg-[#f6f4ef] p-6 ring-1 ring-black/5">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#c9a84c] text-[#0b1226]">
                    <Award className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-[#003366] px-3 py-1 text-xs font-semibold text-white">
                    {i.date}
                  </span>
                </div>
                <h3 className="text-lg font-bold">{i.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#0b1226]/75">{i.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#0b1226] py-16 text-white">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">{t("piu.accreditations.valueTitle")}</h2>
          <p className="mt-4 text-white/80">{t("piu.accreditations.valueBody")}</p>
        </div>
      </section>
    </PublicShell>
  );
}
