import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

/**
 * Counts from 0 up to `value` the first time it scrolls into view, using the
 * active locale's digits. Falls back to the final value instantly when motion
 * is reduced or IntersectionObserver is unavailable.
 */
export function AnimatedNumber({
  value,
  durationMs = 900,
  suffix = "",
  className,
}: {
  value: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState(value);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined" || !Number.isFinite(value)) {
      setShown(value);
      return;
    }
    started.current = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || started.current) return;
        started.current = true;
        io.disconnect();
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / durationMs);
          const eased = 1 - Math.pow(1 - p, 3);
          setShown(Math.round(value * eased));
          if (p < 1) requestAnimationFrame(tick);
        };
        setShown(0);
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value, durationMs]);

  const fmt = new Intl.NumberFormat(i18n.language.startsWith("ar") ? "ar-SY" : "en-US");
  return (
    <span ref={ref} className={["tabular-nums", className].filter(Boolean).join(" ")}>
      {fmt.format(shown)}
      {suffix}
    </span>
  );
}
