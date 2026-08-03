/**
 * Browser-side proctoring watcher.
 *
 * What a web page can actually do: request fullscreen and notice when it is
 * exited, notice the tab losing focus or being hidden, and intercept clipboard,
 * right-click, print and the usual devtools shortcuts. It cannot stop the
 * student switching apps, recording the screen, or using a second device — so
 * this is a deterrent with an audit trail, not a guarantee.
 *
 * Every event is reported to the server, which decides the count and whether
 * the attempt locks. Nothing here is trusted.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ViolationKind } from "@/lib/exam-integrity";
import { countsTowardLock } from "@/lib/exam-integrity";

export type ProctorReport = { count: number; threshold: number; locked: boolean };

export type UseProctorOptions = {
  /** Off until the attempt is actually open. */
  active: boolean;
  requireFullscreen: boolean;
  threshold: number;
  /** Reports one event; resolves with the server's authoritative verdict. */
  report: (kind: ViolationKind, detail?: Record<string, unknown>) => Promise<ProctorReport>;
  onLocked: (kind: ViolationKind) => void;
};

export type ProctorState = {
  /** Violations counted so far (server value once a report has come back). */
  count: number;
  threshold: number;
  locked: boolean;
  /** The most recent event, for the on-screen warning. */
  lastKind: ViolationKind | null;
  isFullscreen: boolean;
  /** True when this browser/embedding refuses fullscreen. */
  fullscreenBlocked: boolean;
  requestFullscreen: () => Promise<void>;
};

function isDevtoolsShortcut(e: KeyboardEvent): boolean {
  if (e.key === "F12") return true;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(k)) return true;
  if ((e.ctrlKey || e.metaKey) && k === "u") return true;
  return false;
}

export function useProctor(options: UseProctorOptions): ProctorState {
  const { active, requireFullscreen, threshold, report, onLocked } = options;

  const [count, setCount] = useState(0);
  const [serverThreshold, setServerThreshold] = useState(threshold);
  const [locked, setLocked] = useState(false);
  const [lastKind, setLastKind] = useState<ViolationKind | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);

  // Refs keep the DOM listeners stable while still seeing fresh callbacks.
  const reportRef = useRef(report);
  const lockedRef = useRef(onLocked);
  reportRef.current = report;
  lockedRef.current = onLocked;
  const inFlight = useRef(false);
  const isLocked = useRef(false);

  const raise = useCallback(async (kind: ViolationKind, detail?: Record<string, unknown>) => {
    if (isLocked.current) return;
    setLastKind(kind);
    // Optimistic local bump so the warning is instant; the server value wins.
    if (countsTowardLock(kind)) setCount((c) => c + 1);
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const verdict = await reportRef.current(kind, detail);
      setCount(verdict.count);
      if (verdict.threshold) setServerThreshold(verdict.threshold);
      if (verdict.locked) {
        isLocked.current = true;
        setLocked(true);
        lockedRef.current(kind);
      }
    } catch {
      // A failed report must not hand the student a free pass, but it also must
      // not end their exam: the local counter already moved.
    } finally {
      inFlight.current = false;
    }
  }, []);

  const requestFullscreen = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
      setFullscreenBlocked(false);
    } catch {
      setFullscreenBlocked(true);
    }
  }, []);

  useEffect(() => {
    if (!active) return;

    const onFullscreenChange = () => {
      const on = !!document.fullscreenElement;
      setIsFullscreen(on);
      if (!on && requireFullscreen) void raise("fullscreen_exit");
    };
    const onBlur = () => void raise("tab_blur");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void raise("visibility_hidden");
    };
    const onCopy = () => void raise("copy");
    const onPaste = () => void raise("paste");
    const onCut = () => void raise("cut");
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      void raise("context_menu");
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isDevtoolsShortcut(e)) {
        e.preventDefault();
        void raise("devtools", { key: e.key });
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        void raise("print");
      }
    };
    const onBeforePrint = () => void raise("print");

    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    document.addEventListener("cut", onCut);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeprint", onBeforePrint);

    setIsFullscreen(!!document.fullscreenElement);
    if (requireFullscreen && !document.fullscreenElement) void requestFullscreen();

    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeprint", onBeforePrint);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [active, requireFullscreen, raise, requestFullscreen]);

  return {
    count,
    threshold: serverThreshold,
    locked,
    lastKind,
    isFullscreen,
    fullscreenBlocked,
    requestFullscreen,
  };
}
