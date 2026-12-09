"use client";

import { useEffect, useEffectEvent, useReducer, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import type { DemoProps } from "../_shared/types";
import { readThemeColors, useAnimationFrame, useReducedMotion, useResponsiveCanvas } from "../_shared/hooks";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import { actionToward, createGame, mulberry32, step, type Dir, type Game, type Rng } from "./engine";
import { createTrainer, lastAverage, trainStep, type Trainer } from "./agent";
import { drawCurve, drawGrid, type Palette } from "./draw";

const W = 20;
const H = 20;
const AI_STEPS_PER_SEC = 15; // x1 ; x10 = 150 pas/s
const HUMAN_STEPS_PER_SEC = 8;
const TURBO_BUDGET_MS = 8; // x100 : on entraîne ~8 ms par frame sans dessiner chaque pas

type Speed = 1 | 10 | 100;
type Mode = "ai" | "human";
type Human = { game: Game; rng: Rng; queue: Dir[]; status: "ready" | "playing" | "over"; best: number };
type Stats = { episode: number; score: number; best: number; avg: number; eps: number; human: number; humanBest: number };

const ZERO: Stats = { episode: 0, score: 0, best: 0, avg: 0, eps: 1, human: 0, humanBest: 0 };

const TXT = {
  fr: {
    region: "Démo Snake IA : un agent Q-learning apprend en direct",
    grid: "Grille du serpent",
    curve: "Courbe d'apprentissage : score moyen par épisode",
    pause: "Pause",
    play: "Lecture",
    reset: "Rejouer depuis zéro",
    ai: "Laisser l'IA",
    me: "Jouer moi-même",
    speed: "Vitesse",
    episode: "Épisode",
    score: "Score",
    best: "Meilleur",
    avg: "Moy. 50",
    eps: "ε",
    curveTitle: "Score moyen (50 derniers épisodes)",
    legendRaw: "gris : score brut",
    empty: "La courbe apparaît après le premier épisode.",
    ep: "épisode",
    ready: "Flèches ou swipe\npour commencer",
    over: (s: number) => `Perdu, score ${s}\nFlèche ou swipe pour rejouer`,
    paused: "En pause",
  },
  en: {
    region: "Snake AI demo: a Q-learning agent learns live",
    grid: "Snake grid",
    curve: "Learning curve: average score per episode",
    pause: "Pause",
    play: "Play",
    reset: "Restart from scratch",
    ai: "Let the AI play",
    me: "Play myself",
    speed: "Speed",
    episode: "Episode",
    score: "Score",
    best: "Best",
    avg: "Avg 50",
    eps: "ε",
    curveTitle: "Average score (last 50 episodes)",
    legendRaw: "grey: raw score",
    empty: "The curve appears after the first episode.",
    ep: "episode",
    ready: "Arrow keys or swipe\nto start",
    over: (s: number) => `Game over, score ${s}\nArrow or swipe to play again`,
    paused: "Paused",
  },
} as const;

const KEY_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };

function newSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

function newHumanGame(best: number): Human {
  const rng = mulberry32(newSeed());
  return { game: createGame(W, H, rng), rng, queue: [], status: "ready", best };
}

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang === "fr" ? "fr" : "en"];
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState<boolean | null>(null);
  const running = playing ?? !reduced; // prefers-reduced-motion : on démarre en pause
  const [speed, setSpeed] = useState<Speed>(1);
  const [mode, setMode] = useState<Mode>("ai");
  const [stats, setStats] = useState<Stats>(ZERO);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const rootRef = useRef<HTMLDivElement>(null);
  const trainerRef = useRef<Trainer | null>(null);
  const humanRef = useRef<Human | null>(null);
  const paletteRef = useRef<Palette | null>(null);
  const accRef = useRef(0);
  const statsAtRef = useRef(0);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const gridRef = useResponsiveCanvas(() => bump());
  const curveRef = useResponsiveCanvas(() => bump());

  function trainer(): Trainer {
    trainerRef.current ??= createTrainer(newSeed(), W, H);
    return trainerRef.current;
  }
  function human(): Human {
    humanRef.current ??= newHumanGame(0);
    return humanRef.current;
  }
  function palette(): Palette {
    if (!paletteRef.current) {
      const font = rootRef.current ? getComputedStyle(rootRef.current).fontFamily : "";
      paletteRef.current = { ...readThemeColors(), font: font || "sans-serif" };
    }
    return paletteRef.current;
  }

  function snapshot(): Stats {
    const tr = trainer();
    const hu = human();
    return {
      episode: tr.episode,
      score: tr.game.score,
      best: tr.best,
      avg: lastAverage(tr),
      eps: tr.agent.epsilon,
      human: hu.game.score,
      humanBest: hu.best,
    };
  }

  function paint() {
    const grid = gridRef.current;
    const curve = curveRef.current;
    const p = palette();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tr = trainer();
    if (grid) {
      if (mode === "ai") {
        drawGrid(grid, tr.game, p, dpr, running ? null : t.paused);
      } else {
        const hu = human();
        const msg = hu.status === "ready" ? t.ready : hu.status === "over" ? t.over(hu.game.score) : running ? null : t.paused;
        drawGrid(grid, hu.game, p, dpr, msg);
      }
    }
    if (curve) {
      drawCurve(curve, tr.scores, tr.avgs, p, dpr, {
        title: t.curveTitle,
        legendRaw: t.legendRaw,
        empty: t.empty,
        episode: t.ep,
      });
    }
  }

  function humanTick() {
    const hu = human();
    if (hu.status !== "playing") return;
    const g = hu.game;
    const target = hu.queue.shift();
    step(g, target === undefined ? 0 : actionToward(g.dir, target), hu.rng);
    if (g.done) {
      hu.status = "over";
      hu.best = Math.max(hu.best, g.score);
    }
  }

  useAnimationFrame((dt) => {
    if (mode === "ai") {
      const tr = trainer();
      if (speed === 100) {
        const end = performance.now() + TURBO_BUDGET_MS;
        do for (let i = 0; i < 250; i++) trainStep(tr);
        while (performance.now() < end);
      } else {
        accRef.current += dt * AI_STEPS_PER_SEC * speed;
        while (accRef.current >= 1) {
          accRef.current -= 1;
          trainStep(tr);
        }
      }
    } else {
      accRef.current += dt * HUMAN_STEPS_PER_SEC;
      while (accRef.current >= 1) {
        accRef.current -= 1;
        humanTick();
      }
    }
    paint();
    const now = performance.now();
    if (now - statsAtRef.current > 100) {
      statsAtRef.current = now;
      setStats(snapshot());
    }
  }, running);

  // Redessine après chaque rendu (redimensionnement, changement de mode, pause, langue).
  useEffect(() => {
    paint();
  });

  // Changement de thème (attribut data-theme sur <html>) : relire les couleurs.
  const onThemeChange = useEffectEvent(() => {
    paletteRef.current = null;
    bump();
  });
  useEffect(() => {
    const mo = new MutationObserver(() => onThemeChange());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => onThemeChange();
    mq.addEventListener("change", onScheme);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", onScheme);
    };
  }, []);

  function restart() {
    accRef.current = 0;
    if (mode === "ai") trainerRef.current = createTrainer(newSeed(), W, H);
    else humanRef.current = newHumanGame(human().best);
    setStats(snapshot());
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    accRef.current = 0;
    if (next === "human") {
      humanRef.current = newHumanGame(human().best);
      rootRef.current?.focus();
    }
    setMode(next);
    setStats(snapshot());
  }

  function steer(dir: Dir) {
    const hu = human();
    if (hu.status === "over") {
      humanRef.current = newHumanGame(hu.best);
      return steer(dir);
    }
    hu.status = "playing";
    const last = hu.queue.length ? hu.queue[hu.queue.length - 1] : hu.game.dir;
    if (dir !== last && hu.queue.length < 3) hu.queue.push(dir);
    if (!running) setPlaying(true);
    bump();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const dir = KEY_DIR[e.key];
    if (dir !== undefined && mode === "human") {
      e.preventDefault(); // pas de scroll de page tant que la démo a le focus
      steer(dir);
    } else if (e.key === " " && e.target === e.currentTarget) {
      e.preventDefault();
      setPlaying(!running);
    }
  }

  function onTouchStart(e: TouchEvent<HTMLCanvasElement>) {
    const p = e.touches[0];
    if (p) touchRef.current = { x: p.clientX, y: p.clientY };
  }
  function onTouchEnd(e: TouchEvent<HTMLCanvasElement>) {
    const start = touchRef.current;
    const p = e.changedTouches[0];
    touchRef.current = null;
    if (!start || !p || mode !== "human") return;
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
  }

  return (
    <div ref={rootRef} tabIndex={0} role="group" aria-label={t.region} onKeyDown={onKeyDown} style={{ outlineOffset: -2 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
          gap: 1,
          background: "var(--line)",
        }}
      >
        <canvas
          ref={gridRef}
          className="d-canvas"
          role="img"
          aria-label={t.grid}
          style={{ aspectRatio: "1 / 1", minWidth: 0, touchAction: mode === "human" ? "none" : "pan-y" }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        />
        <div style={{ position: "relative", minHeight: 170, minWidth: 0 }}>
          <canvas
            ref={curveRef}
            className="d-canvas"
            role="img"
            aria-label={t.curve}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", aspectRatio: "auto", maxHeight: "none" }}
          />
        </div>
      </div>
      <DemoToolbar>
        <DemoButton onClick={() => setPlaying(!running)} pressed={!running}>
          {running ? t.pause : t.play}
        </DemoButton>
        {mode === "ai" &&
          ([1, 10, 100] as const).map((s) => (
            <DemoButton key={s} onClick={() => setSpeed(s)} pressed={speed === s} label={`${t.speed} x${s}`}>
              x{s}
            </DemoButton>
          ))}
        <DemoButton onClick={restart}>{t.reset}</DemoButton>
        <DemoButton onClick={() => switchMode("ai")} pressed={mode === "ai"}>
          {t.ai}
        </DemoButton>
        <DemoButton onClick={() => switchMode("human")} pressed={mode === "human"}>
          {t.me}
        </DemoButton>
        {mode === "ai" ? (
          <>
            <DemoStat label={t.episode} value={stats.episode} />
            <DemoStat label={t.score} value={stats.score} />
            <DemoStat label={t.best} value={stats.best} />
            <DemoStat label={t.avg} value={stats.avg.toFixed(1)} />
            <DemoStat label={t.eps} value={stats.eps.toFixed(3)} />
          </>
        ) : (
          <>
            <DemoStat label={t.score} value={stats.human} />
            <DemoStat label={t.best} value={stats.humanBest} />
          </>
        )}
      </DemoToolbar>
    </div>
  );
}
