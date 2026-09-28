import { useCallback, useEffect, useState } from "react";

/**
 * Index that advances on a timer; pausing (hover/focus) and manual jumps
 * restart the timer so a manual change never gets overridden instantly.
 * Auto-advance is skipped under prefers-reduced-motion.
 */
export function useAutoCycle(count: number, intervalMs: number) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), intervalMs);
    return () => window.clearInterval(id);
  }, [count, paused, intervalMs, tick]);

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  const go = useCallback(
    (i: number) => {
      if (count < 1) return;
      setIndex(((i % count) + count) % count);
      setTick((x) => x + 1);
    },
    [count],
  );

  const pauseProps = {
    onMouseEnter: () => setPaused(true),
    onMouseLeave: () => setPaused(false),
    onFocus: () => setPaused(true),
    onBlur: () => setPaused(false),
  };

  return { index, go, next: () => go(index + 1), prev: () => go(index - 1), pauseProps };
}
