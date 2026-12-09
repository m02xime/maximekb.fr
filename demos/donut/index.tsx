"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Locale } from "@/lib/i18n";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import { readThemeColors, useAnimationFrame, useReducedMotion, useResponsiveCanvas, type ThemeColors } from "../_shared/hooks";
import type { DemoProps } from "../_shared/types";
import { CHANNELS, type Channel } from "./pheromones";
import { Renderer, computeView } from "./render";
import { TICKS_PER_SECOND, addFood, addMites, createWorld, getStats, step, worldOptionsFor, type World, type WorldStats } from "./sim";

const SPEEDS = [1, 4, 16] as const;
type Speed = (typeof SPEEDS)[number];
/** Garde-fous du pas fixe : au-delà, on abandonne le retard plutôt que de geler l'onglet. */
const MAX_STEPS_PER_FRAME = 64;
const FRAME_BUDGET_MS = 12;
const FIRST_SEED = 20_240_611;

const TXT = {
  fr: {
    play: "Lecture",
    pause: "Pause",
    speed: "Vitesse de simulation",
    pher: "Phéromones",
    channel: "Canal",
    mites: "Placer des mites",
    reset: "Réinitialiser",
    ants: "fourmis",
    miteCount: "mites",
    stock: "réserve",
    time: "temps",
    canvas:
      "Simulation fourmis contre mites. Clic : déposer de la nourriture ; Maj+clic : ajouter des mites. Au clavier : Entrée ajoute de la nourriture, Maj+Entrée des mites.",
    channels: {
      trail: "piste",
      home: "nid",
      alarm: "alarme",
      territory: "territoire",
      recruitment: "recrutement",
      aggression: "agression",
      sex: "sexuelle",
      death: "mort",
    },
  },
  en: {
    play: "Play",
    pause: "Pause",
    speed: "Simulation speed",
    pher: "Pheromones",
    channel: "Channel",
    mites: "Place mites",
    reset: "Reset",
    ants: "ants",
    miteCount: "mites",
    stock: "stock",
    time: "time",
    canvas:
      "Ants versus mites simulation. Click: drop food; Shift+click: add mites. Keyboard: Enter adds food, Shift+Enter adds mites.",
    channels: {
      trail: "trail",
      home: "home",
      alarm: "alarm",
      territory: "territory",
      recruitment: "recruitment",
      aggression: "aggression",
      sex: "sex",
      death: "death",
    },
  },
} satisfies Record<Locale, { channels: Record<Channel, string> } & Record<string, unknown>>;

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang];
  const reduced = useReducedMotion();
  const [userRunning, setUserRunning] = useState<boolean | null>(null);
  const running = userRunning ?? !reduced;
  const [speed, setSpeed] = useState<Speed>(1);
  const [showPher, setShowPher] = useState(true);
  const [channel, setChannel] = useState<Channel>("trail");
  const [miteMode, setMiteMode] = useState(false);
  const [stats, setStats] = useState<WorldStats | null>(null);

  const worldRef = useRef<World | null>(null);
  const sizeRef = useRef<{ w: number; h: number; dpr: number } | null>(null);
  const colorsRef = useRef<ThemeColors | null>(null);
  const fontRef = useRef("monospace");
  const rendererRef = useRef<Renderer | null>(null);
  const accRef = useRef(0);
  const lastStatsRef = useRef(0);

  const drawRef = useRef<() => void>(() => {});

  const makeWorld = (cssW: number, cssH: number, seed: number) => {
    const o = worldOptionsFor(cssW, cssH);
    return createWorld({ ...o, seed });
  };

  const canvasRef = useResponsiveCanvas((w, h, dpr) => {
    sizeRef.current = { w, h, dpr };
    if (!worldRef.current && w > 0 && h > 0) {
      worldRef.current = makeWorld(w, h, FIRST_SEED);
      setStats(getStats(worldRef.current));
    }
    drawRef.current();
  });

  const draw = () => {
    const w = worldRef.current;
    const size = sizeRef.current;
    const canvas = canvasRef.current;
    const colors = colorsRef.current;
    const renderer = rendererRef.current;
    if (!w || !size || !canvas || !colors || !renderer) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const view = computeView(size.w, size.h, w.width, w.height);
    renderer.draw(ctx, w, colors, view, size.dpr, { channel: showPher ? channel : null, font: fontRef.current });
  };
  useEffect(() => {
    drawRef.current = draw;
  });

  // Couleurs et police du thème, relues quand le thème change ; nettoyage complet au démontage.
  useEffect(() => {
    const refresh = () => {
      colorsRef.current = readThemeColors();
      const canvas = canvasRef.current;
      if (canvas) fontRef.current = getComputedStyle(canvas).fontFamily || "monospace";
      drawRef.current();
    };
    rendererRef.current = new Renderer();
    refresh();
    const mo = new MutationObserver(refresh);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", refresh);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", refresh);
      rendererRef.current?.dispose();
      rendererRef.current = null;
      worldRef.current = null;
    };
  }, [canvasRef]);

  // Redessine quand l'affichage change alors que la simulation est en pause.
  useEffect(() => {
    drawRef.current();
  }, [showPher, channel]);

  useAnimationFrame((dt, now) => {
    const w = worldRef.current;
    if (!w) return;
    accRef.current += dt * TICKS_PER_SECOND * speed;
    const n = Math.min(Math.floor(accRef.current), MAX_STEPS_PER_FRAME);
    accRef.current -= n;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      step(w);
      if (performance.now() - t0 > FRAME_BUDGET_MS) break;
    }
    accRef.current = Math.min(accRef.current, 1);
    drawRef.current();
    if (now - lastStatsRef.current > 0.25) {
      lastStatsRef.current = now;
      setStats(getStats(w));
    }
  }, running);

  const place = (x: number, y: number, mites: boolean) => {
    const w = worldRef.current;
    if (!w) return;
    if (mites) addMites(w, x, y, 6);
    else addFood(w, x, y);
    drawRef.current();
    setStats(getStats(w));
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const w = worldRef.current;
    if (!w) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const view = computeView(rect.width, rect.height, w.width, w.height);
    const x = (e.clientX - rect.left - view.offX) / view.scale;
    const y = (e.clientY - rect.top - view.offY) / view.scale;
    if (x < 0 || y < 0 || x > w.width || y > w.height) return;
    place(x, y, e.shiftKey || miteMode);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== "Enter") return;
    const w = worldRef.current;
    if (!w) return;
    e.preventDefault();
    place(w.width * (0.2 + 0.6 * Math.random()), w.height * (0.15 + 0.7 * Math.random()), e.shiftKey || miteMode);
  };

  const reset = () => {
    const size = sizeRef.current;
    if (!size) return;
    worldRef.current = makeWorld(size.w, size.h, Math.floor(Math.random() * 2 ** 32));
    accRef.current = 0;
    drawRef.current();
    setStats(getStats(worldRef.current));
  };

  const nextSpeed = () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        className="d-canvas"
        tabIndex={0}
        role="application"
        aria-label={t.canvas}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        style={{ cursor: "crosshair" }}
      />
      <DemoToolbar>
        <DemoButton onClick={() => setUserRunning(!running)} pressed={!running}>
          {running ? t.pause : t.play}
        </DemoButton>
        <DemoButton onClick={nextSpeed} label={`${t.speed} : ×${speed}`}>
          ×{speed}
        </DemoButton>
        <DemoButton onClick={() => setShowPher((v) => !v)} pressed={showPher}>
          {t.pher}
        </DemoButton>
        <label>
          {t.channel}
          <select className="d-btn" value={channel} disabled={!showPher} onChange={(e) => setChannel(e.target.value as Channel)}>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {t.channels[c]}
              </option>
            ))}
          </select>
        </label>
        <DemoButton onClick={() => setMiteMode((v) => !v)} pressed={miteMode}>
          {t.mites}
        </DemoButton>
        <DemoButton onClick={reset}>{t.reset}</DemoButton>
        <DemoStat label={t.ants} value={stats ? stats.ants : "–"} />
        <DemoStat label={t.miteCount} value={stats ? stats.mites : "–"} />
        <DemoStat label={t.stock} value={stats ? stats.stock : "–"} />
        <DemoStat label={t.time} value={stats ? formatTime(stats.seconds) : "–"} />
      </DemoToolbar>
    </div>
  );
}
