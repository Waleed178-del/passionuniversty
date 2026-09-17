import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import AccordionGallery from "@/components/public/AccordionGallery";
import type { ProgramLevel } from "@/lib/program-filters";
import { useDirection } from "@/hooks/useDirection";
import patternCommunity from "@/assets/pattern-community.jpg";
import patternCampus from "@/assets/pattern-campus.jpg";
import patternLeadership from "@/assets/pattern-leadership.jpg";
import patternResearch from "@/assets/pattern-research.jpg";

type MatrixRow = { name: string; credits: string; duration: string; note: string };

/**
 * Four study tracks (preparatory diploma, bachelor's, master's, doctorate)
 * with the published credit-hour and duration facts from
 * `piu.programs.matrix`. The credit meter is decorative; the numbers are
 * always printed as text. Meter values use each tab's first row's
 * upper-bound credit count (Academic Doctorate has no fixed credit number,
 * so the doctorate tab uses its Professional Doctorate row instead); the
 * meter normalizes against the Bachelor's max (140) rather than a fixed 120.
 *
 * Rows are matched by their stable English name, not by array position —
 * `piu.programs.matrix` is localized (row names are Arabic when the site is
 * in Arabic) and has already been reordered/resized once since this was
 * first built, silently breaking a previous index-based mapping. Matching by
 * name means a future reorder is harmless; only a rename of these English
 * labels in en.json requires updating the constants below.
 */
const METER_MAX = 140;

const TABS: {
  id: "diploma" | "bachelor" | "master" | "doctorate";
  rowNames: string[];
  level: ProgramLevel;
  meter: number;
  image: string;
}[] = [
  {
    id: "diploma",
    rowNames: ["Preliminary Diploma"],
    level: "undergraduate",
    meter: 15,
    image: patternCommunity,
  },
  {
    id: "bachelor",
    rowNames: ["Bachelor's"],
    level: "undergraduate",
    meter: 140,
    image: patternCampus,
  },
  {
    id: "master",
    rowNames: ["Professional Master's", "Academic Master's"],
    level: "masters",
    meter: 30,
    image: patternLeadership,
  },
  {
    id: "doctorate",
    rowNames: ["Professional Doctorate", "Academic Doctorate"],
    level: "doctorate",
    meter: 30,
    image: patternResearch,
  },
];

export function PathwayNavigator() {
  const { t, i18n } = useTranslation();
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  // Stable reference used only to resolve each row's position by name — the
  // displayed content below always comes from the active-locale `matrix`.
  const enMatrix = i18n.getFixedT("en")("piu.programs.matrix", {
    returnObjects: true,
  }) as MatrixRow[];
  const { rtl } = useDirection();

  const items = TABS.map((tab) => {
    const rows = tab.rowNames
      .map((name) => enMatrix.findIndex((r) => r.name === name))
      .map((i) => matrix[i])
      .filter(Boolean);
    const meterPct = Math.round((tab.meter / METER_MAX) * 100);
    return {
      image: tab.image,
      alt: t(`navigator.tabs.${tab.id}`),
      content: (
        <div className="bg-gradient-to-t from-brand-ink from-0% via-brand-ink/85 via-40% to-transparent px-6 pb-6 pt-20">
          <h3 className="text-2xl font-bold text-white">{t(`navigator.tabs.${tab.id}`)}</h3>

          <div className="mt-3 space-y-2">
            {rows.map((row) => (
              <div key={row.name}>
                <p className="text-sm font-semibold text-white">{row.name}</p>
                <p className="text-xs text-white/75">
                  {row.credits} · {row.duration}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-white/70">
              <span>{t("navigator.meterLabel")}</span>
              <span className="tabular-nums text-white">
                {new Intl.NumberFormat(rtl ? "ar-SY" : "en-US").format(tab.meter)}{" "}
                {t("navigator.creditHours")}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-crimson transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${meterPct}%` }}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild variant="brand">
              <Link to="/programs-info" search={{ level: tab.level }}>
                {t("landing.seePrograms")}
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="brandOutline">
              <Link to="/apply" search={{ level: tab.level }}>
                {t("landing.applyNow")}
              </Link>
            </Button>
          </div>
        </div>
      ),
    };
  });

  return (
    <section aria-labelledby="pathway-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="max-w-3xl">
          <h2 id="pathway-heading" className="site-h2 text-brand-ink">
            {t("landing.pathsTitle")}
          </h2>
          <p className="site-body-lg mt-4 text-ink">{t("landing.pathsSub")}</p>
        </div>

        <div className="mt-10">
          <AccordionGallery
            items={items}
            defaultIndex={1}
            accentColor="#CC0000"
            overlayColor="#003366"
            textColor="#ffffff"
            height={420}
            duration={0.5}
            expandRatio={0.55}
            showLabels={false}
          />
        </div>
      </div>
    </section>
  );
}
