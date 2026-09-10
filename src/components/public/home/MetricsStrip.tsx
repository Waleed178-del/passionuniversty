import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { approvedAccreditations } from "@/lib/public-links";

/**
 * Live counts of public catalogue entities. Both tables carry an anon-readable
 * SELECT policy, so head-only count queries are safe on the landing page.
 */
export function useCatalogStats() {
  return useQuery({
    queryKey: ["public-catalog-stats"],
    staleTime: 300_000,
    queryFn: async () => {
      const [faculties, programs] = await Promise.all([
        supabase.from("faculties").select("id", { count: "exact", head: true }),
        supabase.from("programs").select("id", { count: "exact", head: true }),
      ]);
      if (faculties.error) throw faculties.error;
      if (programs.error) throw programs.error;
      return { colleges: faculties.count ?? 0, programs: programs.count ?? 0 };
    },
  });
}

/** Counts from 0 to `target` once the element scrolls into view. */
function useCountUp(target: number, durationMs = 900) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [value, setValue] = useState(target);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || started.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) {
      setValue(target);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || started.current) return;
        started.current = true;
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / durationMs);
          const eased = 1 - Math.pow(1 - p, 3);
          setValue(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(tick);
        };
        setValue(0);
        requestAnimationFrame(tick);
        io.disconnect();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [target, durationMs]);

  return { ref, value };
}

function Metric({
  value,
  label,
  body,
  numeric,
}: {
  value: string | number;
  label: string;
  body: string;
  numeric?: { target: number; suffix?: string };
}) {
  const { i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.language.startsWith("ar") ? "ar-SY" : "en-US");
  const counter = useCountUp(numeric?.target ?? 0);
  return (
    <div ref={counter.ref} className="min-w-0 px-2 py-6 md:px-6">
      <div className="text-4xl font-extrabold tabular-nums text-brand md:text-5xl">
        {numeric ? `${fmt.format(counter.value)}${numeric.suffix ?? ""}` : value}
      </div>
      <div className="mt-2 text-base font-semibold text-brand">{label}</div>
      <p className="mt-1 text-sm leading-6 text-ink">{body}</p>
    </div>
  );
}

export function MetricsStrip() {
  const { t } = useTranslation();
  const stats = useCatalogStats();
  const asic = approvedAccreditations().find((c) => c.id === "asic");
  const cols = asic ? "lg:grid-cols-4" : "lg:grid-cols-3";

  return (
    <section aria-labelledby="metrics-heading" className="border-y border-line bg-surface">
      <h2 id="metrics-heading" className="sr-only">
        {t("metrics.heading")}
      </h2>
      <div
        className={`site-container grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse ${cols}`}
      >
        <Metric
          value={t("landing.stat1Value")}
          numeric={stats.data ? { target: stats.data.colleges } : undefined}
          label={t("landing.stat1Label")}
          body={t("landing.stat1Body")}
        />
        <Metric
          value={t("landing.stat2Value")}
          numeric={stats.data ? { target: stats.data.programs, suffix: "+" } : undefined}
          label={t("landing.stat2Label")}
          body={t("landing.stat2Body")}
        />
        <Metric
          value={t("landing.stat3Value")}
          label={t("landing.stat3Label")}
          body={t("landing.stat3Body")}
        />
        {asic && (
          <Metric
            value={t("accreditationClaims.asic.metricValue")}
            label={t("accreditationClaims.asic.metricLabel")}
            body={t("accreditationClaims.asic.statement")}
          />
        )}
      </div>
    </section>
  );
}
