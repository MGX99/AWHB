"use client";

import { useEffect, useRef } from "react";

/**
 * Simple, Vercel-friendly polling hook.
 * - Skips polling when the tab is hidden.
 * - Uses the latest `fn` via ref.
 */
export function usePolling(fn, opts = {}) {
  const { enabled = true, interval = 15000, immediate = true } = opts;

  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return;

    let stopped = false;

    const tick = async () => {
      if (stopped) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        await fnRef.current();
      } catch {
        // ignore
      }
    };

    if (immediate) tick();
    const t = setInterval(tick, interval);

    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [enabled, interval, immediate]);
}
