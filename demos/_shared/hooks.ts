"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

/** true si l'utilisateur demande moins d'animations : les démos démarrent alors en pause. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/**
 * Boucle requestAnimationFrame. `step(dt, t)` reçoit le temps écoulé en secondes (borné à 0,1 s).
 * S'arrête quand `running` est faux, quand l'onglet est caché, et au démontage.
 */
export function useAnimationFrame(step: (dt: number, t: number) => void, running: boolean) {
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      stepRef.current(dt, now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** Lit les couleurs du thème actif (tokens CSS sur <html>), pour dessiner dans un canvas. */
export function readThemeColors() {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: v("--window", "#0f0f12"),
    panel: v("--panel", "#131317"),
    line: v("--line", "#2a2a31"),
    ink: v("--ink", "#eceae6"),
    muted: v("--muted", "#9a9aa5"),
    coral: v("--coral", "#e07a5f"),
    violet: v("--violet", "#a98bf5"),
    blue: v("--blue", "#5b9bea"),
    green: v("--green", "#4cc38a"),
    err: v("--err", "#ef6b6b"),
  };
}
export type ThemeColors = ReturnType<typeof readThemeColors>;

/**
 * Canvas net sur écran haute densité, redimensionné avec son conteneur.
 * Renvoie la taille CSS courante via onResize(width, height, dpr).
 */
export function useResponsiveCanvas(onResize?: (w: number, h: number, dpr: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cbRef = useRef(onResize);
  useEffect(() => {
    cbRef.current = onResize;
  });
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      cbRef.current?.(width, height, dpr);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);
  return ref;
}
