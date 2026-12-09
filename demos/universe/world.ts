/**
 * Universe : outils purs (aucun import Three.js) — bornes du monde, hasard déterministe, horloge.
 * Porté de D:\games\Universe\src\sim\world.ts (qui travaillait sur des THREE.Vector3).
 */

export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export const BOUNDS: Bounds = { minX: -85, maxX: 85, minZ: -85, maxZ: 85 };

/** Un cycle jour/nuit complet dure 240 s réelles à x1, comme dans l'original. */
export const CYCLE_SECONDS = 240;
export const HOURS_PER_SECOND = 24 / CYCLE_SECONDS;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** État du générateur : un simple entier 32 bits (sérialisable, copiable). */
export type RngState = { s: number };

/** mulberry32 : rapide, déterministe à graine égale (déjà utilisé par l'original pour les textures). */
export function nextRandom(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(r: RngState, min: number, max: number): number {
  return min + nextRandom(r) * (max - min);
}

/** Ramène une heure quelconque dans [0, 24). */
export function wrapHour(h: number): number {
  if (!Number.isFinite(h)) return 0;
  const m = h % 24;
  const w = m < 0 ? m + 24 : m;
  return w >= 24 ? 0 : w;
}

/** Hauteur du soleil dans [-1, 1] : lever à 6 h, zénith à 12 h, coucher à 18 h. */
export function sunAltitude(hour: number): number {
  return Math.sin(((hour / 24) - 0.25) * Math.PI * 2);
}

/** 0 la nuit, 1 en plein jour (même formule que l'original). */
export function dayFactor(hour: number): number {
  return clamp((sunAltitude(hour) + 0.05) / 1.05, 0, 1);
}

/** Saisons sur une année courte de 120 jours : la végétation pousse moins en hiver. */
export function growthMultiplier(day: number, hour: number): number {
  const yearDays = 120;
  const yearT = ((day % yearDays) + hour / 24) / yearDays;
  return clamp(0.35 + (Math.sin(yearT * Math.PI * 2) * 0.5 + 0.5) * 0.95, 0.25, 1.3);
}

export function inBounds(x: number, z: number, b: Bounds = BOUNDS): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}
