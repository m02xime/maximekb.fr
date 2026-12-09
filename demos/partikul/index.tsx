"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { DemoProps } from "../_shared/types";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import { readThemeColors, useAnimationFrame, useReducedMotion, useResponsiveCanvas, type ThemeColors } from "../_shared/hooks";
import { BandNormalizer, BAND_KEYS, DropDetector, computeRawBands, energyOf, simulateBands, zeroBands, type Bands } from "./analysis";
import { Director } from "./director";
import { MODES, createParticles, particleBudget, stepParticles, type ModeId, type Particles } from "./motion";
import { AudioEngine } from "./audio";

const TXT = {
  fr: {
    start: "▶ Lancer le son",
    soundOn: "Couper le son",
    soundMuted: "Activer le son",
    pause: "Pause",
    play: "Lecture",
    volume: "Volume",
    mode: "Mode",
    auto: "Auto (directeur)",
    load: "Charger un fichier audio",
    synth: "Revenir au morceau généré",
    fps: "fps",
    particles: "particules",
    drops: "drops",
    source: "source",
    srcSim: "signal simulé",
    srcSynth: "morceau généré",
    srcFile: "fichier local",
    bands: "Niveaux des bandes",
    canvas: "Particules animées par la musique : chaque algorithme de mouvement réagit aux basses, médiums et aigus.",
    noAudio: "Web Audio indisponible dans ce navigateur : mode visuel seul.",
    badFile: "Fichier illisible : choisissez un fichier audio (mp3, wav, ogg…).",
    playFail: "Lecture refusée par le navigateur : cliquez sur « Activer le son ».",
    privacy: "Le fichier est lu localement, rien n'est envoyé.",
  },
  en: {
    start: "▶ Start sound",
    soundOn: "Mute sound",
    soundMuted: "Unmute sound",
    pause: "Pause",
    play: "Play",
    volume: "Volume",
    mode: "Mode",
    auto: "Auto (director)",
    load: "Load an audio file",
    synth: "Back to generated track",
    fps: "fps",
    particles: "particles",
    drops: "drops",
    source: "source",
    srcSim: "simulated signal",
    srcSynth: "generated track",
    srcFile: "local file",
    bands: "Band levels",
    canvas: "Particles driven by music: each motion algorithm reacts to lows, mids and highs.",
    noAudio: "Web Audio is unavailable in this browser: visual-only mode.",
    badFile: "Unreadable file: pick an audio file (mp3, wav, ogg…).",
    playFail: "Playback blocked by the browser: click “Unmute sound”.",
    privacy: "The file is read locally, nothing is uploaded.",
  },
} as const;

const MODE_LABEL: Record<ModeId, { fr: string; en: string }> = {
  flow: { fr: "Flux", en: "Flow field" },
  orbits: { fr: "Orbites", en: "Orbits" },
  burst: { fr: "Explosion", en: "Burst" },
  vortex: { fr: "Tourbillon", en: "Vortex" },
  swarm: { fr: "Essaim", en: "Swarm" },
  wave: { fr: "Vague", en: "Wave" },
  upfall: { fr: "Pluie inverse", en: "Upfall" },
  pulse: { fr: "Gravité", en: "Push / pull" },
};

/** Palettes : trois teintes prises dans les couleurs du thème, tournées à chaque drop. */
const PALETTES: readonly (readonly (keyof ThemeColors)[])[] = [
  ["coral", "violet", "blue"],
  ["blue", "green", "violet"],
  ["coral", "ink", "violet"],
  ["green", "blue", "coral"],
  ["violet", "coral", "green"],
];

/** Traînée (alpha du voile de fond par image) selon le mode : plus faible = traînées plus longues. */
const FADE: Record<ModeId, number> = {
  flow: 0.12,
  orbits: 0.1,
  burst: 0.18,
  vortex: 0.1,
  swarm: 0.16,
  wave: 0.14,
  upfall: 0.12,
  pulse: 0.14,
};

type Sound = "off" | "on" | "muted";
type Choice = "auto" | number;
type Stats = { fps: number; mode: number; bands: Bands; n: number; drops: number };

type Sim = {
  p: Particles;
  w: number;
  h: number;
  dpr: number;
  colors: ThemeColors;
  normalizer: BandNormalizer;
  detector: DropDetector;
  director: Director;
  t: number;
  mode: number;
  palette: number;
  impulse: number;
  flash: number;
  bands: Bands;
  drops: number;
  clear: boolean;
  frames: number;
  fpsSince: number;
  fps: number;
  slowWindows: number;
};

function makeSim(w: number, h: number, dpr: number): Sim {
  const n = particleBudget(w, h, dpr);
  return {
    p: createParticles(n, w, h, Math.random),
    w,
    h,
    dpr,
    colors: readThemeColors(),
    normalizer: new BandNormalizer(),
    detector: new DropDetector(),
    director: new Director({ paletteCount: PALETTES.length }),
    t: 0,
    mode: 0,
    palette: 0,
    impulse: 0,
    flash: 0,
    bands: zeroBands(),
    drops: 0,
    clear: true,
    frames: 0,
    fpsSince: NaN,
    fps: 0,
    slowWindows: 0,
  };
}

function paint(canvas: HTMLCanvasElement | null, sim: Sim) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr, colors, p, bands } = sim;
  const pal = PALETTES[sim.palette % PALETTES.length];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = colors.bg;
  ctx.globalAlpha = sim.clear ? 1 : FADE[MODES[sim.mode]];
  sim.clear = false;
  ctx.fillRect(0, 0, w, h);
  if (sim.flash > 0.02) {
    ctx.globalAlpha = sim.flash * 0.08;
    ctx.fillStyle = colors[pal[0]];
    ctx.fillRect(0, 0, w, h);
  }
  const levels = [bands.bass, bands.mid, bands.air];
  const n = p.n;
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = colors[pal[k]];
    ctx.globalAlpha = 0.5 + 0.5 * levels[k];
    const grow = 1 + 0.7 * levels[k];
    for (let i = k; i < n; i += 3) {
      const size = (0.9 + p.seed[i] * 1.5) * grow;
      ctx.fillRect(p.x[i] - size / 2, p.y[i] - size / 2, size, size);
    }
  }
  ctx.globalAlpha = 1;
}

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang];
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState<boolean | null>(null);
  const running = !(paused ?? reduced);
  const [sound, setSound] = useState<Sound>("off");
  const [volume, setVolume] = useState(0.6);
  const [choice, setChoice] = useState<Choice>("auto");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats>({ fps: 0, mode: 0, bands: zeroBands(), n: 0, drops: 0 });
  const simRef = useRef<Sim | null>(null);
  const engineRef = useRef<AudioEngine | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useResponsiveCanvas((w, h, dpr) => {
    let sim = simRef.current;
    if (!sim) {
      sim = makeSim(w, h, dpr);
      simRef.current = sim;
    } else {
      const budget = particleBudget(w, h, dpr);
      if (budget > sim.p.cap) sim.p = createParticles(budget, w, h, Math.random);
      sim.p.n = budget;
      sim.w = w;
      sim.h = h;
      sim.dpr = dpr;
      sim.slowWindows = 0;
    }
    sim.clear = true; // le redimensionnement efface le canvas : on repart d'un fond plein
  });

  // Une image fixe après chaque redimensionnement, utile quand l'animation est en pause.
  // (Observateur créé après celui de useResponsiveCanvas : il passe donc après lui.)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => {
      if (simRef.current) paint(canvas, simRef.current);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasRef]);

  // Couleurs : relues quand le thème change (attribut data-theme sur <html>).
  useEffect(() => {
    const mo = new MutationObserver(() => {
      const sim = simRef.current;
      if (!sim) return;
      sim.colors = readThemeColors();
      sim.clear = true;
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    return () => mo.disconnect();
  }, []);

  // Démontage : on coupe tout (séquenceur, fichier, object URL, AudioContext).
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useAnimationFrame((dt, now) => {
    const sim = simRef.current;
    if (!sim) return;
    sim.t += dt;
    const engine = engineRef.current;
    if (sound === "on" && engine) {
      sim.bands = sim.normalizer.update(computeRawBands(engine.frequencies(), engine.sampleRate), dt);
    } else {
      sim.bands = simulateBands(sim.t);
    }
    const energy = energyOf(sim.bands);
    const drop = sim.detector.update(energy, sim.t);
    if (drop) {
      sim.drops++;
      sim.palette = (sim.palette + 1) % PALETTES.length;
      sim.impulse = 1;
      sim.flash = reduced ? 0 : 1;
    }
    if (choice === "auto") {
      sim.director.update(sim.t, sim.bands, drop);
      sim.mode = sim.director.mode;
    } else sim.mode = choice;
    stepParticles(sim.p, sim.mode, { ...sim.bands, energy, impulse: sim.impulse }, dt, sim.t, sim.w, sim.h, Math.random);
    sim.impulse *= Math.exp(-3.5 * dt);
    sim.flash *= Math.exp(-3 * dt);
    paint(canvasRef.current, sim);

    // fps, adaptation du nombre de particules, stats affichées (4 fois par seconde)
    sim.frames++;
    if (Number.isNaN(sim.fpsSince)) sim.fpsSince = now;
    const span = now - sim.fpsSince;
    if (span >= 0.25) {
      sim.fps = Math.round(sim.frames / span);
      sim.frames = 0;
      sim.fpsSince = now;
      sim.slowWindows = sim.fps < 45 ? sim.slowWindows + 1 : 0;
      if (sim.slowWindows >= 8 && sim.p.n > 400) {
        sim.p.n = Math.max(400, Math.floor(sim.p.n * 0.8));
        sim.slowWindows = 0;
      }
      setStats({ fps: sim.fps, mode: sim.mode, bands: { ...sim.bands }, n: sim.p.n, drops: sim.drops });
    }
  }, running);

  const ensureEngine = (): AudioEngine | null => {
    if (engineRef.current) return engineRef.current;
    try {
      engineRef.current = new AudioEngine(volume);
    } catch {
      setError(t.noAudio);
      return null;
    }
    return engineRef.current;
  };

  const toggleSound = () => {
    if (sound === "on") {
      setSound("muted");
      engineRef.current?.off().catch(() => {});
      return;
    }
    const engine = ensureEngine();
    if (!engine) return;
    if (simRef.current) simRef.current.normalizer = new BandNormalizer();
    setSound("on");
    setError(null);
    engine.on().catch(() => {
      // Le navigateur a refusé : on revient à l'état « coupé », dont le bouton dit bien « Activer le son ».
      setSound("muted");
      setError(t.playFail);
    });
  };

  const onVolume = (e: ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    setVolume(v);
    engineRef.current?.setVolume(v);
  };

  const onChoice = (e: ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    const sim = simRef.current;
    if (v === "auto") {
      if (sim) sim.director.takeOver(sim.mode, sim.t);
      setChoice("auto");
    } else setChoice(Number(v));
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|weba|webm)$/i.test(file.name)) {
      setError(t.badFile);
      return;
    }
    const engine = ensureEngine();
    if (!engine) return;
    if (simRef.current) simRef.current.normalizer = new BandNormalizer();
    setFileName(file.name);
    setError(null);
    setSound("on");
    let unreadable = false;
    engine
      .playFile(file, () => {
        unreadable = true;
        setError(t.badFile);
      })
      .catch(() => {
        // Rien ne joue : retour au morceau généré, sans laisser « fichier local » affiché ni le son marqué actif.
        engine.useSynth();
        setFileName(null);
        setSound("muted");
        if (!unreadable) setError(t.playFail); // l'erreur « fichier illisible » arrive avant et reste affichée
      });
  };

  const backToSynth = () => {
    engineRef.current?.useSynth();
    setFileName(null);
    setError(null);
  };

  const source = sound !== "on" ? t.srcSim : fileName ? t.srcFile : t.srcSynth;
  const modeName = MODE_LABEL[MODES[stats.mode]][lang];
  const bandText = BAND_KEYS.map((k) => `${k} ${Math.round(stats.bands[k] * 100)}%`).join(", ");

  return (
    <div>
      <div style={{ position: "relative" }}>
        <canvas ref={canvasRef} className="d-canvas" role="img" aria-label={t.canvas} />
        {sound === "off" && (
          <button
            type="button"
            className="d-btn"
            onClick={toggleSound}
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              background: "var(--panel)",
              padding: "8px 18px",
              fontSize: 14,
            }}
          >
            {t.start}
          </button>
        )}
      </div>
      <DemoToolbar>
        <DemoButton onClick={toggleSound} pressed={sound === "on"}>
          {sound === "off" ? t.start : sound === "on" ? t.soundOn : t.soundMuted}
        </DemoButton>
        <DemoButton onClick={() => setPaused(running)} pressed={!running}>
          {running ? t.pause : t.play}
        </DemoButton>
        <label>
          {t.volume}
          <input type="range" min={0} max={1} step={0.01} value={volume} onChange={onVolume} />
        </label>
        <label>
          {t.mode}
          <select className="d-btn" value={String(choice)} onChange={onChoice}>
            <option value="auto">{t.auto}</option>
            {MODES.map((id, i) => (
              <option key={id} value={String(i)}>
                {MODE_LABEL[id][lang]}
              </option>
            ))}
          </select>
        </label>
        <DemoButton onClick={() => fileRef.current?.click()} label={`${t.load}. ${t.privacy}`}>
          {t.load}
        </DemoButton>
        <input ref={fileRef} type="file" accept="audio/*" hidden onChange={onFile} />
        {fileName && sound !== "off" && <DemoButton onClick={backToSynth}>{t.synth}</DemoButton>}
        <DemoStat label={t.mode} value={choice === "auto" ? `${modeName} · auto` : modeName} />
        <DemoStat label={t.source} value={source} />
        <DemoStat label={t.fps} value={stats.fps} />
        <DemoStat label={t.particles} value={stats.n} />
        <DemoStat label={t.drops} value={stats.drops} />
        <span className="d-stat" role="img" aria-label={`${t.bands} — ${bandText}`} title={bandText}>
          {BAND_KEYS.map((k) => (
            <span
              key={k}
              aria-hidden="true"
              style={{
                display: "inline-block",
                width: 6,
                height: 14,
                marginRight: 3,
                verticalAlign: "middle",
                border: "1px solid var(--line)",
                position: "relative",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: `${Math.round(stats.bands[k] * 100)}%`,
                  background: "var(--c, var(--coral))",
                }}
              />
            </span>
          ))}
        </span>
        {fileName && sound !== "off" && <DemoStat label="♪" value={fileName} />}
        {error && (
          <span className="d-stat" role="status">
            {error}
          </span>
        )}
      </DemoToolbar>
    </div>
  );
}
