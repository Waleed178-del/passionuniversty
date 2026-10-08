import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { useAutoCycle } from "@/hooks/useAutoCycle";
import { cn } from "@/lib/utils";

export type DeckItem = {
  icon: LucideIcon;
  title: string;
  body: string;
  cta: string;
  to: "/about" | "/programs-info" | "/admission-policy" | "/degrees/bachelor" | "/degrees/master";
};

/**
 * "The PIU difference" as a stacked deck: the front card is full size, cards
 * behind step back in scale/opacity. Copy beside the deck swaps on the same
 * 500ms beat. Everything is clipped to the deck box.
 */
export function DifferenceDeck({ items }: { items: DeckItem[] }) {
  const { t } = useTranslation();
  const { index, go, next, prev, pauseProps } = useAutoCycle(items.length, 6000);
  const active = items[index];
  const n = items.length;

  return (
    <div {...pauseProps} className="mt-14 grid items-center gap-10 lg:grid-cols-2">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-lg overflow-hidden rounded-3xl p-6">
        {items.map((it, i) => {
          const pos = (i - index + n) % n; // 0 = front
          const Icon = it.icon;
          return (
            <button
              key={it.title}
              type="button"
              tabIndex={pos === 0 ? 0 : -1}
              aria-hidden={pos !== 0}
              onClick={() => go(i)}
              style={{
                transform: `translateY(${pos * -14}px) scale(${1 - pos * 0.06})`,
                opacity: pos > 3 ? 0 : 1 - pos * 0.22,
                zIndex: n - pos,
              }}
              className="absolute inset-6 top-12 flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-paper shadow-[var(--shadow-brand-md)] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            >
              <span className="grid aspect-[4/3] w-2/5 place-items-center rounded-xl bg-surface">
                <Icon className="h-1/2 w-1/2 text-brand" strokeWidth={1.25} aria-hidden />
              </span>
              <span className="px-6 text-center text-base font-bold text-brand-ink">
                {it.title}
              </span>
            </button>
          );
        })}
      </div>

      <div className="min-h-[260px]">
        <div key={index} className="animate-fade-in">
          <DualToneIcon icon={active.icon} size="lg" />
          <h3 className="site-h3 mt-5 text-brand-ink">{active.title}</h3>
          <p className="mt-3 text-base leading-8 text-ink">{active.body}</p>
          <Link
            to={active.to}
            className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-crimson hover:underline"
          >
            {active.cta}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>
        <div className="mt-8 flex items-center gap-3">
          <Button
            type="button"
            variant="brandOutline"
            size="icon"
            onClick={prev}
            aria-label={t("carousel.prev")}
          >
            <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="brandOutline"
            size="icon"
            onClick={next}
            aria-label={t("carousel.next")}
          >
            <ChevronRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Button>
          <div className="flex gap-2">
            {items.map((it, i) => (
              <button
                key={it.title}
                type="button"
                onClick={() => go(i)}
                aria-label={t("carousel.slide", { n: i + 1 })}
                aria-current={i === index}
                className={cn(
                  "h-2 rounded-full transition-all duration-500",
                  i === index ? "w-8 bg-brand" : "w-2 bg-line",
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
