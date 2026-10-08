import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Clock3, Layers3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import type { ProgramLevel } from "@/lib/program-filters";
import { useDirection } from "@/hooks/useDirection";
import { cn } from "@/lib/utils";
import { blockOfType } from "@/lib/cms-blocks";
import { useMediaByIds } from "@/lib/media";

type MatrixRow = { name: string; credits: string; duration: string; note: string };

/**
 * Four study tracks (preparatory diploma, bachelor's, master's, doctorate)
 * with the published credit-hour and duration facts from
 * `piu.programs.matrix`. The credit meter is decorative; the numbers are
 * always printed as text.
 */
const TABS: {
  id: "diploma" | "bachelor" | "master" | "doctorate";
  rows: number[];
  level: ProgramLevel;
  meter: number;
}[] = [
  { id: "diploma", rows: [0], level: "undergraduate", meter: 15 },
  { id: "bachelor", rows: [1], level: "undergraduate", meter: 120 },
  { id: "master", rows: [2, 3], level: "masters", meter: 42 },
  { id: "doctorate", rows: [4, 5], level: "doctorate", meter: 42 },
];

export function PathwayNavigator({ blocks }: { blocks?: unknown }) {
  const { t, i18n } = useTranslation();
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  const { rtl } = useDirection();
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("bachelor");
  const authored = blockOfType(blocks, "study_tracks");
  const mediaIds =
    authored?.tracks.flatMap((track) => (track.media_id ? [track.media_id] : [])) ?? [];
  const { data: media = {} } = useMediaByIds(mediaIds);
  const isAr = i18n.language.startsWith("ar");
  const pick = (ar: string, en: string) => (isAr ? ar || en : en || ar);

  return (
    <section aria-labelledby="pathway-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="max-w-3xl">
          <h2 id="pathway-heading" className="site-h2 text-brand-ink">
            {t("landing.pathsTitle")}
          </h2>
          <p className="site-body-lg mt-4 text-ink">{t("landing.pathsSub")}</p>
        </div>

        <div className="mt-10 flex flex-col gap-3 lg:h-[420px] lg:flex-row">
          {TABS.map((x) => {
            const open = active === x.id;
            const customTrack = authored?.tracks.find((track) => track.id === x.id);
            const customItems = customTrack?.items.filter(
              (item) => (item.name_ar || item.name_en).trim().length > 0,
            );
            // Fall back to the translation matrix when the track has no usable items.
            const custom = customItems && customItems.length > 0 ? customItems : null;
            const customImage = customTrack?.media_id ? media[customTrack.media_id]?.url : null;
            return (
              <div
                key={x.id}
                onMouseEnter={() => setActive(x.id)}
                onFocus={() => setActive(x.id)}
                className={cn(
                  "relative min-w-0 overflow-hidden rounded-2xl transition-[flex-grow,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:basis-0",
                  open
                    ? "bg-surface ring-1 ring-line lg:grow-[4] lg:overflow-y-auto"
                    : "bg-brand lg:grow",
                )}
              >
                {customImage ? (
                  <img
                    src={customImage}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover opacity-20"
                  />
                ) : null}
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`pathway-panel-${x.id}`}
                  onClick={() => setActive(x.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 p-5 text-start font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-crimson",
                    open ? "text-brand-ink" : "text-white lg:absolute lg:inset-0 lg:justify-center",
                  )}
                >
                  <span
                    className={cn(
                      !open && "lg:[writing-mode:vertical-rl] lg:rotate-180 lg:rtl:rotate-0",
                    )}
                  >
                    {t(`navigator.tabs.${x.id}`)}
                  </span>
                </button>
                <div
                  id={`pathway-panel-${x.id}`}
                  hidden={!open}
                  className="px-5 pb-6 animate-fade-in lg:min-w-[520px]"
                >
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {(custom
                      ? custom.map((item, i) => {
                          // Blank detail fields fall back to the published
                          // matrix facts so a partially edited track never
                          // shows empty "Credits"/"Duration" values.
                          const fallback = matrix[x.rows[i]];
                          return {
                            id: item.id,
                            name: pick(item.name_ar, item.name_en),
                            credits:
                              pick(item.credits_ar, item.credits_en) || fallback?.credits || "",
                            duration:
                              pick(item.duration_ar, item.duration_en) ||
                              fallback?.duration ||
                              "",
                            note: pick(item.note_ar, item.note_en),
                          };
                        })
                      : x.rows.map((i) => matrix[i]).filter(Boolean)
                    ).map((display, i) => {
                      if (!display) return null;
                      return (
                        <article
                          key={custom ? ((display as { id?: string }).id ?? i) : x.rows[i]}
                          className="relative rounded-xl border border-line bg-paper p-5"
                        >
                          <h3 className="text-lg font-bold text-brand-ink">{display.name}</h3>
                          <dl className="mt-3 space-y-3 text-sm">
                            <div className="flex items-start gap-3">
                              <DualToneIcon icon={Layers3} size="sm" />
                              <div>
                                <dt className="text-xs text-ink/80">{t("navigator.credits")}</dt>
                                <dd className="font-semibold text-ink">{display.credits}</dd>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <DualToneIcon icon={Clock3} size="sm" />
                              <div>
                                <dt className="text-xs text-ink/80">{t("navigator.duration")}</dt>
                                <dd className="font-semibold text-ink">{display.duration}</dd>
                              </div>
                            </div>
                          </dl>
                          <p className="mt-3 line-clamp-3 text-sm leading-6 text-ink">
                            {display.note}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <span className="me-auto text-2xl font-extrabold tabular-nums text-brand-ink">
                      {new Intl.NumberFormat(rtl ? "ar-SY" : "en-US").format(x.meter)}
                      <span className="ms-2 text-sm font-semibold text-ink">
                        {t("navigator.creditHours")}
                      </span>
                    </span>
                    <Button asChild variant="brand">
                      <Link to="/programs-info" search={{ level: x.level }}>
                        {t("landing.seePrograms")}
                        <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                      </Link>
                    </Button>
                    <Button asChild variant="brandOutline">
                      <Link to="/apply" search={{ level: x.level }}>
                        {t("landing.applyNow")}
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
