import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Clock3, Layers3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import type { ProgramLevel } from "@/lib/program-filters";
import { useDirection } from "@/hooks/useDirection";
import { cn } from "@/lib/utils";

type MatrixRow = { name: string; credits: string; duration: string; note: string };

/**
 * Four study tracks (preparatory diploma, bachelor's, master's, doctorate)
 * with the published credit-hour and duration facts from
 * `piu.programs.matrix`. The credit meter is decorative; the numbers are
 * always printed as text.
 */
const TABS: { id: "diploma" | "bachelor" | "master" | "doctorate"; rows: number[]; level: ProgramLevel; meter: number }[] = [
  { id: "diploma", rows: [0], level: "undergraduate", meter: 15 },
  { id: "bachelor", rows: [1], level: "undergraduate", meter: 120 },
  { id: "master", rows: [2, 3], level: "masters", meter: 42 },
  { id: "doctorate", rows: [4, 5], level: "doctorate", meter: 42 },
];

export function PathwayNavigator() {
  const { t } = useTranslation();
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  const { rtl } = useDirection();
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("bachelor");
  const tab = TABS.find((x) => x.id === active) ?? TABS[1];

  return (
    <section aria-labelledby="pathway-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="max-w-3xl">
          <h2 id="pathway-heading" className="site-h2 text-brand-ink">
            {t("landing.pathsTitle")}
          </h2>
          <p className="site-body-lg mt-4 text-ink">{t("landing.pathsSub")}</p>
        </div>

        <div
          role="tablist"
          aria-label={t("landing.pathsTitle")}
          className="mt-10 flex gap-2 overflow-x-auto border-b border-line pb-px"
        >
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`pathway-tab-${x.id}`}
              aria-selected={active === x.id}
              aria-controls={`pathway-panel-${x.id}`}
              tabIndex={active === x.id ? 0 : -1}
              onClick={() => setActive(x.id)}
              onKeyDown={(e) => {
                const i = TABS.findIndex((y) => y.id === active);
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  const dir = (e.key === "ArrowRight") === !rtl ? 1 : -1;
                  const next = TABS[(i + dir + TABS.length) % TABS.length];
                  setActive(next.id);
                  document.getElementById(`pathway-tab-${next.id}`)?.focus();
                }
              }}
              className={cn(
                "relative shrink-0 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 md:text-base",
                active === x.id ? "text-brand-ink" : "text-ink/80 hover:text-brand-ink",
              )}
            >
              {t(`navigator.tabs.${x.id}`)}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-0 -bottom-px h-0.5 bg-crimson transition-transform",
                  active === x.id ? "scale-x-100" : "scale-x-0",
                )}
              />
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`pathway-panel-${tab.id}`}
          aria-labelledby={`pathway-tab-${tab.id}`}
          className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tab.rows.map((i) => {
              const row = matrix[i];
              if (!row) return null;
              return (
                <article
                  key={i}
                  className="rounded-xl border border-line bg-paper p-6 shadow-[var(--shadow-brand-sm)]"
                >
                  <h3 className="site-h3 text-brand-ink">{row.name}</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-start gap-3">
                      <DualToneIcon icon={Layers3} size="sm" />
                      <div>
                        <dt className="text-xs text-ink/80">{t("navigator.credits")}</dt>
                        <dd className="font-semibold text-ink">{row.credits}</dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <DualToneIcon icon={Clock3} size="sm" />
                      <div>
                        <dt className="text-xs text-ink/80">{t("navigator.duration")}</dt>
                        <dd className="font-semibold text-ink">{row.duration}</dd>
                      </div>
                    </div>
                  </dl>
                  <p className="mt-4 text-sm leading-6 text-ink">{row.note}</p>
                </article>
              );
            })}
          </div>

          <aside className="rounded-xl bg-surface p-6">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
              {t("navigator.meterLabel")}
            </div>
            <div className="mt-3 text-3xl font-extrabold tabular-nums text-brand-ink">
              {new Intl.NumberFormat(rtl ? "ar-SY" : "en-US").format(tab.meter)}
              <span className="ms-2 text-sm font-semibold text-ink">
                {t("navigator.creditHours")}
              </span>
            </div>
            <div
              aria-hidden
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line"
            >
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${Math.round((tab.meter / 120) * 100)}%` }}
              />
            </div>
            <p className="mt-3 text-xs leading-5 text-ink/80">{t("navigator.meterNote")}</p>
            <div className="mt-6 flex flex-col gap-2">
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
          </aside>
        </div>
      </div>
    </section>
  );
}
