/**
 * Directeur (pur, sans DOM) : choisit l'algorithme de mouvement selon l'ambiance, change sur les drops
 * et, à défaut, au bout d'un temps maximal. Reprend AudioDirector de partikul.py.
 */

import { clamp01, type Bands } from "./analysis";
import { MODE_COUNT, MODES, type ModeId } from "./motion";

export type Mood = "calm" | "heavy" | "bright" | "groove";

/** Modes candidats par ambiance (indices dans MODES). */
export const MOOD_MODES: Record<Mood, readonly ModeId[]> = {
  calm: ["flow", "wave", "orbits"],
  heavy: ["burst", "pulse", "vortex", "orbits"],
  bright: ["swarm", "upfall", "flow", "wave"],
  groove: ["vortex", "swarm", "wave", "pulse", "flow"],
};

export function moodOf(b: Bands): Mood {
  const sub = clamp01(b.sub);
  const bass = clamp01(b.bass);
  const mid = clamp01(b.mid);
  const air = clamp01(b.air);
  const energy = (sub + bass + mid + air) / 4;
  if (energy < 0.22) return "calm";
  if (sub > 0.6 && bass > 0.55) return "heavy";
  if (air > 0.6 || mid > 0.7) return "bright";
  return "groove";
}

export type DirectorOptions = {
  /** Temps minimal sur un mode avant qu'un drop puisse en changer (s). */
  minHold: number;
  /** Au-delà, on change même sans drop (s). */
  maxHold: number;
  rng: () => number;
  initialMode: number;
  paletteCount: number;
};

export class Director {
  mode: number;
  palette = 0;
  lastSwitch: number;
  private readonly o: DirectorOptions;

  constructor(opts: Partial<DirectorOptions> = {}) {
    this.o = { minHold: 2.5, maxHold: 20, rng: Math.random, initialMode: 0, paletteCount: 1, ...opts };
    this.mode = ((Math.floor(this.o.initialMode) % MODE_COUNT) + MODE_COUNT) % MODE_COUNT;
    this.lastSwitch = -Infinity;
  }

  /** Reprend la main à partir d'un mode choisi à la main. */
  takeOver(mode: number, t: number) {
    this.mode = ((Math.floor(mode) % MODE_COUNT) + MODE_COUNT) % MODE_COUNT;
    this.lastSwitch = Number.isFinite(t) ? t : 0;
  }

  /** Renvoie true si le mode a changé à cet appel. */
  update(t: number, bands: Bands, isDrop: boolean): boolean {
    if (!Number.isFinite(t)) return false;
    if (this.lastSwitch === -Infinity) this.lastSwitch = t;
    const held = t - this.lastSwitch;
    if (!((isDrop && held >= this.o.minHold) || held >= this.o.maxHold)) return false;
    const pool = MOOD_MODES[moodOf(bands)].map((id) => MODES.indexOf(id)).filter((i) => i !== this.mode);
    const r = this.o.rng();
    const u = r >= 0 && r < 1 ? r : 0;
    this.mode = pool[Math.floor(u * pool.length)] ?? (this.mode + 1) % MODE_COUNT;
    this.palette = (this.palette + 1) % Math.max(1, this.o.paletteCount);
    this.lastSwitch = t;
    return true;
  }
}
