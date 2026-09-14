import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { approvedAccreditations, SCHOLARSHIP_POLICY } from "@/lib/public-links";
import { FACULTY_CODE_TO_SLUG } from "@/lib/program-filters";

/**
 * The official FA25 colleges only. The `faculties` table still contains the
 * retired Tourism & Hospitality college, so counting every row would show 8
 * instead of the correct 7.
 */
const PUBLIC_FACULTY_CODES = Object.keys(FACULTY_CODE_TO_SLUG);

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
        supabase
          .from("faculties")
          .select("id", { count: "exact", head: true })
          .in("code", PUBLIC_FACULTY_CODES),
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

/**
 * One metric tile. `numeric` renders a live count; `value` renders a static,
 * non-numeric statement. When neither is available (count still loading or
 * the query failed) a neutral dash is shown — never a bundled fallback number.
 */
function Metric({
  value,
  label,
  body,
  numeric,
  loading,
}: {
  value?: string;
  label: string;
  body: string;
  numeric?: { target: number; suffix?: string };
  loading?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.language.startsWith("ar") ? "ar-SY" : "en-US");
  const counter = useCountUp(numeric?.target ?? 0);
  const unavailable = !numeric && !value;
  return (
    <div ref={counter.ref} className="min-w-0 px-2 py-6 md:px-6" aria-busy={loading || undefined}>
      <div className="text-4xl font-extrabold tabular-nums text-brand-ink md:text-5xl">
        {numeric ? (
          `${fmt.format(counter.value)}${numeric.suffix ?? ""}`
        ) : unavailable ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t("metrics.unavailable")}</span>
          </>
        ) : (
          value
        )}
      </div>
      <div className="mt-2 text-base font-semibold text-brand-ink">{label}</div>
      <p className="mt-1 text-sm leading-6 text-ink">{body}</p>
    </div>
  );
}

export function MetricsStrip() {
  const { t } = useTranslation();
  const stats = useCatalogStats();
  const asic = approvedAccreditations().find((c) => c.id === "asic");
  // Scholarship ranges are a gated claim (G2); until approved the blended-model
  // tile carries a neutral, non-regulated statement instead.
  const scholarshipApproved = SCHOLARSHIP_POLICY.approved;

  // Approved order: blended learning first, then the seven colleges, then the
  // programme count. Column count matches the tile count exactly so the strip
  // never ends with an empty half-width cell (the old trailing-gap defect).
  const tiles = [
    scholarshipApproved ? (
      <Metric
        key="scholarship"
        value={t("landing.stat3Value")}
        label={t("landing.stat3Label")}
        body={t("landing.stat3Body")}
      />
    ) : (
      <Metric
        key="blended"
        value={t("metrics.blendedValue")}
        label={t("metrics.blendedLabel")}
        body={t("metrics.blendedBody")}
      />
    ),
    <Metric
      key="colleges"
      numeric={stats.data ? { target: stats.data.colleges } : undefined}
      loading={stats.isPending}
      label={t("landing.stat1Label")}
      body={t("landing.stat1Body")}
    />,
    <Metric
      key="programs"
      numeric={stats.data ? { target: stats.data.programs, suffix: "+" } : undefined}
      loading={stats.isPending}
      label={t("landing.stat2Label")}
      body={t("landing.stat2Body")}
    />,
    ...(asic
      ? [
          <Metric
            key="asic"
            value={t("accreditationClaims.asic.metricValue")}
            label={t("accreditationClaims.asic.metricLabel")}
            body={t("accreditationClaims.asic.statement")}
          />,
        ]
      : []),
  ];

  const cols = tiles.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3";

  return (
    <section aria-labelledby="metrics-heading" className="border-y border-line bg-surface">
      <h2 id="metrics-heading" className="sr-only">
        {t("metrics.heading")}
      </h2>
      <div
        className={`site-container grid grid-cols-1 divide-y divide-line sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse ${cols}`}
      >
        {tiles}
      </div>
    </section>
  );
}
