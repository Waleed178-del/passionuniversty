import { useEffect, useRef, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";

/**
 * Wraps page content so every route gets:
 *  - a soft fade/lift entrance when the path changes (keyed remount), and
 *  - automatic scroll reveals for its direct children, staggered.
 *
 * SSR-safe: the markup renders fully visible; reveal classes are only attached
 * after hydration, so no-JS visitors and crawlers always see the content.
 * `prefers-reduced-motion` is honoured by the `.reveal` / `.page-enter`
 * utilities in styles.css. Opt a child out with `data-no-reveal`.
 */
export function PageTransition({
  children,
  className,
  stagger = 70,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <AutoReveal key={pathname} className={className} stagger={stagger}>
      {children}
    </AutoReveal>
  );
}

function AutoReveal({
  children,
  className,
  stagger,
}: {
  children: ReactNode;
  className?: string;
  stagger: number;
}) {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = Array.from(root.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.hasAttribute("data-no-reveal") &&
        // Sticky / fixed elements break when transformed.
        !/(^|\s)(sticky|fixed)(\s|$)/.test(el.className),
    );
    if (!targets.length) return;

    const timers: number[] = [];
    targets.forEach((el) => el.classList.add("reveal"));

    const show = (el: HTMLElement, index: number) => {
      const delay = Math.min(index, 6) * stagger;
      timers.push(
        window.setTimeout(() => {
          el.classList.add("reveal-in");
          // Drop the classes once the transition is done so no lingering
          // transform interferes with descendants (dropdowns, sticky bars).
          timers.push(
            window.setTimeout(() => el.classList.remove("reveal", "reveal-in"), 800),
          );
        }, delay),
      );
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          show(el, targets.indexOf(el));
          io.unobserve(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    targets.forEach((el) => io.observe(el));

    return () => {
      io.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
      targets.forEach((el) => el.classList.remove("reveal", "reveal-in"));
    };
  }, [stagger]);

  return (
    <div ref={host} className={["page-enter", className].filter(Boolean).join(" ")}>
      {children}
    </div>
  );
}
