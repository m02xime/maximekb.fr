"use client";

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import type { DemoProps } from "../_shared/types";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import { readThemeColors, useAnimationFrame, useReducedMotion, useResponsiveCanvas, type ThemeColors } from "../_shared/hooks";
import { AudioEngine } from "./audio";
import { BeatDetector, breath, lowEnergy, simulatedBeat } from "./beats";
import {
  DEFAULT_STEP,
  MAX_PARTICLES,
  MIN_PARTICLES,
  burst,
  createParticles,
  particleBudget,
  positionsInImage,
  setTargets,
  snapToTargets,
  stepParticles,
  type Particles,
  type View,
} from "./physics";
import { SHAPES, loadImageFile, renderShape, type ShapeId } from "./raster";
import {
  assignTargets,
  centroid,
  fitTransform,
  imageWeights,
  ringTargets,
  sampleTargets,
  weightsOf,
  type Raster,
} from "./targets";

const TXT = {
  fr: {
    shape: "Forme",
    imgEdges: "Image : contours (Sobel)",
    imgLuma: "Image : luminance",
    loadImage: "Charger une image",
    loadAudio: "Charger un audio",
    privacy: "Le fichier est lu localement, rien n'est envoyé.",
    threshold: "Seuil",
    start: "▶ Lancer le son",
    soundOn: "Couper le son",
    heartbeat: "Revenir au battement",
    pause: "Pause",
    play: "Lecture",
    particles: "particules",
    fps: "fps",
    beats: "temps forts",
    source: "pulsation",
    srcSim: "simulée",
    srcHeart: "battement généré",
    srcFile: "fichier local",
    canvas:
      "Nuage de particules qui dessine une forme ou une image et pulse sur les temps forts du son ; le pointeur repousse les particules.",
    noAudio: "Web Audio indisponible dans ce navigateur : pulsation simulée.",
    badImage: "Image illisible : choisissez un fichier image (png, jpg, webp, svg…).",
    badAudio: "Fichier illisible : choisissez un fichier audio (mp3, wav, ogg…).",
    playFail: "Lecture refusée par le navigateur : cliquez à nouveau sur « Lancer le son ».",
    empty: "Aucun pixel au-dessus du seuil : baissez-le.",
  },
  en: {
    shape: "Shape",
    imgEdges: "Image: edges (Sobel)",
    imgLuma: "Image: brightness",
    loadImage: "Load an image",
    loadAudio: "Load audio",
    privacy: "The file is read locally, nothing is uploaded.",
    threshold: "Threshold",
    start: "▶ Start sound",
    soundOn: "Stop sound",
    heartbeat: "Back to heartbeat",
    pause: "Pause",
    play: "Play",
    particles: "particles",
    fps: "fps",
    beats: "beats",
    source: "pulse",
    srcSim: "simulated",
    srcHeart: "generated heartbeat",
    srcFile: "local file",
    canvas:
      "A particle cloud draws a shape or an image and pulses on the sound's strong beats; the pointer pushes particles away.",
    noAudio: "Web Audio is unavailable in this browser: simulated pulse.",
    badImage: "Unreadable image: pick an image file (png, jpg, webp, svg…).",
    badAudio: "Unreadable file: pick an audio file (mp3, wav, ogg…).",
    playFail: "Playback blocked by the browser: click “Start sound” again.",
    empty: "No pixel above the threshold: lower it.",
  },
} as const;

const SHAPE_LABEL: Record<ShapeId, { fr: string; en: string }> = {
  name: { fr: "Texte « MAXIME »", en: "“MAXIME” text" },
  heart: { fr: "Cœur", en: "Heart" },
  neurons: { fr: "Cercle de neurones", en: "Neuron ring" },
  logo: { fr: "Monogramme", en: "Monogram" },
};

type Choice = ShapeId | "img-edges" | "img-luma";
type Stats = { n: number; fps: number; beats: number };
const PALETTE: readonly (keyof ThemeColors)[] = ["coral", "violet", "blue"];

type Sim = {
  p: Particles;
  w: number;
  h: number;
  colors: ThemeColors;
  /** Taille de l'image source des cibles (coordonnées image). */
  rw: number;
  rh: number;
  view: View;
  cx: number;
  cy: number;
  shapes: Partial<Record<ShapeId, Raster | null>>;
  image: Raster | null;
  detector: BeatDetector;
  t: number;
  swell: number;
  beats: number;
  pointer: { x: number; y: number } | null;
  frames: number;
  fpsSince: number;
  fps: number;
  slowWindows: number;
};

function makeSim(w: number, h: number, dpr: number): Sim {
  const p = createParticles(MAX_PARTICLES, w, h, Math.random);
  p.n = particleBudget(w, h, dpr);
  return {
    p,
    w,
    h,
    colors: readThemeColors(),
    rw: 1,
    rh: 1,
    view: { scale: 1, ox: 0, oy: 0 },
    cx: 0,
    cy: 0,
    shapes: {},
    image: null,
    detector: new BeatDetector(),
    t: 0,
    swell: 0,
    beats: 0,
    pointer: null,
    frames: 0,
    fpsSince: NaN,
    fps: 0,
    slowWindows: 0,
  };
}

function updateView(sim: Sim) {
  sim.view = fitTransform(sim.rw, sim.rh, sim.w, sim.h, 0.07);
}

/** Recalcule les cibles pour la forme choisie et les réattribue. Renvoie false si le seuil ne laisse rien. */
function retarget(sim: Sim, choice: Choice, threshold: number): boolean {
  let raster: Raster | null;
  let weights: Float32Array;
  if (choice === "img-edges" || choice === "img-luma") {
    raster = sim.image;
    if (!raster) return true;
    weights = imageWeights(raster, choice === "img-edges" ? "edges" : "luma");
  } else {
    if (!(choice in sim.shapes)) sim.shapes[choice] = renderShape(choice);
    raster = sim.shapes[choice] ?? null;
    if (!raster) return true;
    weights = weightsOf(raster, "luma", false);
  }
  let targets = sampleTargets(weights, raster.w, raster.h, threshold, sim.p.cap, Math.random);
  const found = targets.length > 0;
  if (!found) targets = ringTargets(raster.w, raster.h, sim.p.cap);
  sim.rw = raster.w;
  sim.rh = raster.h;
  updateView(sim);
  [sim.cx, sim.cy] = centroid(targets);
  setTargets(sim.p, assignTargets(positionsInImage(sim.p, sim.view), sim.p.cap, targets));
  return found;
}

function paint(canvas: HTMLCanvasElement | null, sim: Sim, dpr: number) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;
  const { w, h, colors, p } = sim;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.85;
  for (let k = 0; k < PALETTE.length; k++) {
    ctx.fillStyle = colors[PALETTE[k]];
    for (let i = k; i < p.n; i += PALETTE.length) {
      const s = 1.1 + p.seed[i] * 1.5;
      ctx.fillRect(p.x[i] - s / 2, p.y[i] - s / 2, s, s);
    }
  }
  ctx.globalAlpha = 1;
}

const currentDpr = () => Math.min(window.devicePixelRatio || 1, 2);

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang];
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState<boolean | null>(null);
  const running = !(paused ?? reduced);
  const [choice, setChoice] = useState<Choice>("name");
  const [threshold, setThreshold] = useState(0.35);
  const [hasImage, setHasImage] = useState(false);
  const [sound, setSound] = useState(false);
  const [started, setStarted] = useState(false);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const [stats, setStats] = useState<Stats>({ n: 0, fps: 0, beats: 0 });
  const simRef = useRef<Sim | null>(null);
  const engineRef = useRef<AudioEngine | null>(null);
  const urlsRef = useRef({ urls: new Set<string>() });
  const imageInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);

  const canvasRef = useResponsiveCanvas((w, h, dpr) => {
    let sim = simRef.current;
    if (!sim) {
      sim = makeSim(w, h, dpr);
      simRef.current = sim;
      setEmpty(!retarget(sim, choice, threshold));
      // Mouvement réduit : l'image est déjà formée, immobile.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) snapToTargets(sim.p, sim.view);
    } else {
      sim.w = w;
      sim.h = h;
      sim.p.n = particleBudget(w, h, dpr);
      sim.slowWindows = 0;
      const before = sim.view;
      updateView(sim);
      // En pause, la forme suit le redimensionnement sans attendre la simulation.
      if (!running) {
        for (let i = 0; i < sim.p.cap; i++) {
          sim.p.x[i] = sim.view.ox + ((sim.p.x[i] - before.ox) / before.scale) * sim.view.scale;
          sim.p.y[i] = sim.view.oy + ((sim.p.y[i] - before.oy) / before.scale) * sim.view.scale;
        }
      }
    }
    // Seulement si le nombre change : un rendu à chaque redimensionnement pouvait relancer
    // une boucle mise en page → barre de défilement → redimensionnement.
    const n = sim.p.n;
    setStats((s) => (s.n === n ? s : { ...s, n }));
  });

  // Une image fixe après chaque redimensionnement (utile en pause) ; passe après l'observateur du hook.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => {
      if (simRef.current) paint(canvas, simRef.current, currentDpr());
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasRef]);

  // Démontage : AudioContext fermé, fichier audio coupé, object URLs en attente révoquées.
  useEffect(() => {
    const pending = urlsRef.current;
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      for (const url of pending.urls) URL.revokeObjectURL(url);
      pending.urls.clear();
    };
  }, []);

  useAnimationFrame((dt, now) => {
    const sim = simRef.current;
    if (!sim) return;
    const prevT = sim.t;
    sim.t += dt;
    const engine = engineRef.current;
    let beat: boolean;
    if (sound && engine) beat = sim.detector.update(lowEnergy(engine.frequencies(), engine.sampleRate), sim.t);
    else beat = simulatedBeat(prevT, sim.t);
    const s = sim.view.scale;
    if (beat) {
      sim.beats++;
      sim.swell = Math.min(0.12, sim.swell + 0.07);
      burst(sim.p, sim.view.ox + sim.cx * s, sim.view.oy + sim.cy * s, (reduced ? 60 : 170) * Math.sqrt(s), Math.random);
    }
    sim.swell *= Math.exp(-5 * dt);
    const radius = Math.min(sim.w, sim.h) * 0.12 + 30;
    stepParticles(
      sim.p,
      dt,
      {
        ...DEFAULT_STEP,
        view: sim.view,
        cx: sim.cx,
        cy: sim.cy,
        swell: sim.swell + (sound ? 0 : breath(sim.t)),
        pointer: sim.pointer ? { ...sim.pointer, radius, strength: 5200 } : null,
      },
      Math.random,
    );
    paint(canvasRef.current, sim, currentDpr());

    // fps, baisse automatique du nombre de particules sous 45 fps, stats (4 fois par seconde)
    sim.frames++;
    if (Number.isNaN(sim.fpsSince)) sim.fpsSince = now;
    const span = now - sim.fpsSince;
    if (span >= 0.25) {
      sim.fps = Math.round(sim.frames / span);
      sim.frames = 0;
      sim.fpsSince = now;
      sim.slowWindows = sim.fps < 45 ? sim.slowWindows + 1 : 0;
      if (sim.slowWindows >= 8 && sim.p.n > MIN_PARTICLES) {
        sim.p.n = Math.max(MIN_PARTICLES, Math.floor(sim.p.n * 0.8));
        sim.slowWindows = 0;
      }
      setStats({ n: sim.p.n, fps: sim.fps, beats: sim.beats });
    }
  }, running);

  /** Nouvelles cibles ; en pause, on forme l'image tout de suite et on la redessine. */
  const applyShape = (next: Choice, th: number) => {
    const sim = simRef.current;
    if (!sim) return;
    setEmpty(!retarget(sim, next, th));
    if (!running) {
      snapToTargets(sim.p, sim.view);
      paint(canvasRef.current, sim, currentDpr());
    }
  };

  const onChoice = (e: ChangeEvent<HTMLSelectElement>) => {
    const next = e.target.value as Choice;
    setChoice(next);
    applyShape(next, threshold);
  };

  const onThreshold = (e: ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    setThreshold(v);
    applyShape(choice, v);
  };

  const onImage = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(file.name)) {
      setError(t.badImage);
      return;
    }
    loadImageFile(file, urlsRef.current)
      .then((raster) => {
        const sim = simRef.current;
        if (!sim) return;
        sim.image = raster;
        setHasImage(true);
        setError(null);
        const next: Choice = choice === "img-luma" ? "img-luma" : "img-edges";
        setChoice(next);
        applyShape(next, threshold);
      })
      .catch(() => setError(t.badImage));
  };

  const ensureEngine = (): AudioEngine | null => {
    if (engineRef.current) return engineRef.current;
    const engine = AudioEngine.create();
    if (!engine) {
      setError(t.noAudio);
      return null;
    }
    engineRef.current = engine;
    return engine;
  };

  const resetDetector = () => {
    if (simRef.current) simRef.current.detector = new BeatDetector();
  };

  const toggleSound = () => {
    if (sound) {
      setSound(false);
      engineRef.current?.off().catch(() => {});
      return;
    }
    const engine = ensureEngine();
    if (!engine) return;
    resetDetector();
    setSound(true);
    setStarted(true);
    setError(null);
    engine.on().catch(() => {
      setSound(false);
      setError(t.playFail);
    });
  };

  const onAudio = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|weba|webm)$/i.test(file.name)) {
      setError(t.badAudio);
      return;
    }
    const engine = ensureEngine();
    if (!engine) return;
    resetDetector();
    setAudioName(file.name);
    setSound(true);
    setStarted(true);
    setError(null);
    let unreadable = false;
    engine
      .playFile(file, () => {
        unreadable = true;
        setError(t.badAudio);
      })
      .catch(() => {
        engine.useHeartbeat();
        setAudioName(null);
        setSound(false);
        if (!unreadable) setError(t.playFail);
      });
  };

  const backToHeartbeat = () => {
    engineRef.current?.useHeartbeat();
    resetDetector();
    setAudioName(null);
    setError(null);
  };

  const setPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (!sim) return;
    const r = e.currentTarget.getBoundingClientRect();
    sim.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const clearPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.type === "pointerup" && e.pointerType === "mouse") return;
    if (simRef.current) simRef.current.pointer = null;
  };

  const source = !sound ? t.srcSim : audioName ? t.srcFile : t.srcHeart;

  return (
    <div>
      <div style={{ position: "relative" }}>
        <canvas
          ref={canvasRef}
          className="d-canvas"
          role="img"
          aria-label={t.canvas}
          onPointerMove={setPointer}
          onPointerDown={setPointer}
          onPointerUp={clearPointer}
          onPointerCancel={clearPointer}
          onPointerLeave={clearPointer}
        />
        {!sound && !started && (
          <button
            type="button"
            className="d-btn"
            onClick={toggleSound}
            style={{
              position: "absolute",
              right: 12,
              bottom: 12,
              background: "var(--panel)",
              padding: "6px 14px",
              fontSize: 13,
            }}
          >
            {t.start}
          </button>
        )}
      </div>
      <DemoToolbar>
        <label>
          {t.shape}
          <select className="d-btn" value={choice} onChange={onChoice}>
            {SHAPES.map((id) => (
              <option key={id} value={id}>
                {SHAPE_LABEL[id][lang]}
              </option>
            ))}
            {hasImage && <option value="img-edges">{t.imgEdges}</option>}
            {hasImage && <option value="img-luma">{t.imgLuma}</option>}
          </select>
        </label>
        <DemoButton onClick={() => imageInput.current?.click()} label={`${t.loadImage}. ${t.privacy}`}>
          {t.loadImage}
        </DemoButton>
        <input ref={imageInput} type="file" accept="image/*" hidden onChange={onImage} />
        <label>
          {t.threshold}
          <input type="range" min={0.05} max={0.95} step={0.01} value={threshold} onChange={onThreshold} />
          <span className="num">{threshold.toFixed(2)}</span>
        </label>
        <DemoButton onClick={toggleSound} pressed={sound}>
          {sound ? t.soundOn : t.start}
        </DemoButton>
        <DemoButton onClick={() => audioInput.current?.click()} label={`${t.loadAudio}. ${t.privacy}`}>
          {t.loadAudio}
        </DemoButton>
        <input ref={audioInput} type="file" accept="audio/*" hidden onChange={onAudio} />
        {audioName && sound && <DemoButton onClick={backToHeartbeat}>{t.heartbeat}</DemoButton>}
        <DemoButton onClick={() => setPaused(running)} pressed={!running}>
          {running ? t.pause : t.play}
        </DemoButton>
        <DemoStat label={t.particles} value={stats.n} />
        <DemoStat label={t.fps} value={running ? stats.fps : "—"} />
        <DemoStat label={t.beats} value={stats.beats} />
        <DemoStat label={t.source} value={source} />
        {/* Zone toujours présente : les lecteurs d'écran annoncent un changement de contenu, pas une zone qui apparaît déjà remplie. */}
        <span className="d-stat" role="status" aria-live="polite">
          {error ?? (empty ? t.empty : "")}
        </span>
      </DemoToolbar>
    </div>
  );
}
