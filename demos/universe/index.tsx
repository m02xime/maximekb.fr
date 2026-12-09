"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import type { DemoProps } from "../_shared/types";
import { readThemeColors, useAnimationFrame, useReducedMotion, useResponsiveCanvas } from "../_shared/hooks";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import { countAll, createWorld, setHour, spawnEntity, stepWorld, ENTITY_KINDS, type EntityKind, type World } from "./ecosystem";
import { createView, type UniverseView } from "./scene";

const SEED = 20240611;
const STEP = 1 / 20; // pas fixe de la simulation (secondes simulées)
const MAX_STEPS = 48; // au-delà, on laisse filer plutôt que de geler l'onglet
const SPEEDS = [1, 4, 16] as const;

const TXT = {
  fr: {
    play: "Lecture",
    pause: "Pause",
    speed: "Vitesse du temps",
    hour: "Heure",
    kind: "Clic sur le sol",
    spawn: "Faire apparaître",
    reset: "Réinitialiser",
    humans: "humains",
    animals: "animaux",
    day: "jour",
    fps: "fps",
    full: "plafond atteint",
    kinds: { human: "Humain", deer: "Cerf", wolf: "Loup", bird: "Oiseau" },
    noWebGL: "WebGL 2 n'est pas disponible dans ce navigateur : la scène 3D ne peut pas s'afficher.",
    canvas: "Monde 3D : humains, cerfs, loups et oiseaux autour d'arbres et de buissons. Cliquer sur le sol fait apparaître une créature.",
  },
  en: {
    play: "Play",
    pause: "Pause",
    speed: "Time speed",
    hour: "Time",
    kind: "Click on ground",
    spawn: "Spawn",
    reset: "Reset",
    humans: "humans",
    animals: "animals",
    day: "day",
    fps: "fps",
    full: "limit reached",
    kinds: { human: "Human", deer: "Deer", wolf: "Wolf", bird: "Bird" },
    noWebGL: "WebGL 2 is not available in this browser: the 3D scene cannot be displayed.",
    canvas: "3D world: humans, deer, wolves and birds among trees and bushes. Clicking the ground spawns a creature.",
  },
} as const;

let webglProbe: boolean | undefined;
function hasWebGL(): boolean {
  if (webglProbe === undefined) {
    try {
      webglProbe = !!document.createElement("canvas").getContext("webgl2");
    } catch {
      webglProbe = false;
    }
  }
  return webglProbe;
}
const noSubscribe = () => () => {};

type Stats = { humans: number; animals: number; hour: number; day: number; fps: number };

function readStats(w: World, fps: number): Stats {
  const c = countAll(w);
  return { humans: c.human, animals: c.deer + c.wolf + c.bird, hour: w.hour, day: w.day, fps };
}

function formatHour(h: number): string {
  const total = Math.floor(h * 60);
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang];
  const reduced = useReducedMotion();
  const webgl = useSyncExternalStore(noSubscribe, hasWebGL, () => true);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState<boolean | null>(null); // null : suit prefers-reduced-motion
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [kind, setKind] = useState<EntityKind>("deer");
  const [note, setNote] = useState("");
  const [stats, setStats] = useState<Stats>({ humans: 0, animals: 0, hour: 8, day: 0, fps: 0 });

  const ok = webgl && !failed;
  const isPlaying = playing ?? !reduced;
  const running = ok && isPlaying;

  const worldRef = useRef<World | null>(null);
  const viewRef = useRef<UniverseView | null>(null);
  const runningRef = useRef(running);
  const accRef = useRef(0);
  const fpsRef = useRef({ frames: 0, time: 0, fps: 0 });
  const downRef = useRef<{ x: number; y: number } | null>(null);

  const canvasRef = useResponsiveCanvas((w, h) => {
    const view = viewRef.current;
    if (!view) return;
    view.resize(w, h);
    view.render();
  });

  // Création / destruction de la scène.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webgl) return;
    const world = (worldRef.current ??= createWorld({ seed: SEED }));
    let view: UniverseView;
    try {
      view = createView(canvas, world, readThemeColors());
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    viewRef.current = view;
    view.resize(canvas.clientWidth, canvas.clientHeight);
    view.render();
    const first = setTimeout(() => setStats(readStats(world, 0)), 0);
    const onChange = () => {
      if (!runningRef.current) view.render(); // en pause : l'orbite redessine à la demande
    };
    view.controls.addEventListener("change", onChange);
    return () => {
      clearTimeout(first);
      view.controls.removeEventListener("change", onChange);
      view.dispose();
      viewRef.current = null;
    };
  }, [canvasRef, webgl]);

  // Pause : amortissement coupé (sinon la caméra glisserait sans boucle pour la mettre à jour).
  useEffect(() => {
    runningRef.current = running;
    const view = viewRef.current;
    if (!view) return;
    view.controls.enableDamping = running;
    if (!running) view.render();
  }, [running]);

  useAnimationFrame((dt) => {
    const view = viewRef.current;
    const world = worldRef.current;
    if (!view || !world) return;
    accRef.current = Math.min(accRef.current + dt * speed, STEP * MAX_STEPS);
    while (accRef.current >= STEP) {
      stepWorld(world, STEP);
      accRef.current -= STEP;
    }
    view.controls.update();
    view.sync(world);
    view.render();

    const f = fpsRef.current;
    f.frames++;
    f.time += dt;
    if (f.time >= 0.5) {
      f.fps = Math.round(f.frames / f.time);
      f.frames = 0;
      f.time = 0;
      setStats(readStats(world, f.fps));
    }
  }, running);

  /** Après une action en pause : on redessine une image et on rafraîchit les compteurs. */
  function refresh() {
    const view = viewRef.current;
    const world = worldRef.current;
    if (!view || !world) return;
    view.sync(world);
    if (!runningRef.current) view.render();
    setStats(readStats(world, fpsRef.current.fps));
  }

  function spawn(x?: number, z?: number) {
    const world = worldRef.current;
    if (!world) return;
    setNote(spawnEntity(world, kind, x, z) ? "" : `${t.kinds[kind]} : ${t.full}`);
    refresh();
  }

  function reset() {
    const view = viewRef.current;
    if (!view) return;
    const world = createWorld({ seed: (Math.random() * 2 ** 31) | 0 });
    worldRef.current = world;
    accRef.current = 0;
    view.setWorld(world);
    setNote("");
    refresh();
  }

  function onHour(h: number) {
    const world = worldRef.current;
    if (!world) return;
    setHour(world, h);
    refresh();
  }

  // Un clic (pas un glissé d'orbite) sur le sol fait apparaître la créature choisie.
  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    downRef.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const down = downRef.current;
    downRef.current = null;
    if (!down || (e.clientX - down.x) ** 2 + (e.clientY - down.y) ** 2 > 36) return;
    const p = viewRef.current?.pickGround(e.clientX, e.clientY);
    if (p) spawn(p.x, p.z);
  }

  if (!ok) {
    return (
      <div data-demo-ready="" style={{ ["--c" as string]: "var(--blue)" }}>
        <div className="d-placeholder" role="status">
          {t.noWebGL}
        </div>
      </div>
    );
  }

  return (
    <div data-demo-ready="" style={{ ["--c" as string]: "var(--blue)" }}>
      <canvas
        ref={canvasRef}
        className="d-canvas"
        role="img"
        aria-label={t.canvas}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      />
      <DemoToolbar>
        <DemoButton onClick={() => setPlaying(!isPlaying)} pressed={!isPlaying}>
          {isPlaying ? t.pause : t.play}
        </DemoButton>
        <span role="group" aria-label={t.speed} style={{ display: "inline-flex", gap: 4 }}>
          {SPEEDS.map((s) => (
            <DemoButton key={s} onClick={() => setSpeed(s)} pressed={speed === s} label={`${t.speed} x${s}`}>
              x{s}
            </DemoButton>
          ))}
        </span>
        <label>
          {t.hour}
          <input
            type="range"
            min={0}
            max={23.75}
            step={0.25}
            value={Math.min(23.75, Math.round(stats.hour * 4) / 4)}
            onChange={(e) => onHour(Number(e.target.value))}
          />
        </label>
        <label>
          {t.kind}
          <select className="d-btn" value={kind} onChange={(e) => setKind(e.target.value as EntityKind)}>
            {ENTITY_KINDS.map((k) => (
              <option key={k} value={k}>
                {t.kinds[k]}
              </option>
            ))}
          </select>
        </label>
        <DemoButton onClick={() => spawn()}>{t.spawn}</DemoButton>
        <DemoButton onClick={reset}>{t.reset}</DemoButton>
        <DemoStat label={t.humans} value={stats.humans} />
        <DemoStat label={t.animals} value={stats.animals} />
        <DemoStat label={t.day} value={stats.day + 1} />
        <DemoStat label={t.hour} value={formatHour(stats.hour)} />
        <DemoStat label={t.fps} value={isPlaying ? stats.fps : "—"} />
        {note && (
          <span className="d-stat" role="status">
            {note}
          </span>
        )}
      </DemoToolbar>
    </div>
  );
}
