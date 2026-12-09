/**
 * Simulation des particules, sans DOM : ressort vers la cible + amortissement + bruit,
 * répulsion du pointeur, « explosion » radiale sur les temps forts.
 * Les cibles sont en coordonnées image ; `view` les place sur le canvas (échelle + décalage).
 */

export const MAX_PARTICLES = 6000;
export const MIN_PARTICLES = 1500;

export type Particles = {
  cap: number;
  n: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  /** Cible de chaque particule, en coordonnées image. */
  ux: Float32Array;
  uy: Float32Array;
  /** Valeur fixe dans [0,1) : taille, couleur, raideur propre. */
  seed: Float32Array;
};

export type View = { scale: number; ox: number; oy: number };

export type StepOptions = {
  view: View;
  /** Centre de la forme, en coordonnées image (point d'origine de la pulsation). */
  cx: number;
  cy: number;
  /** Agrandissement radial temporaire de la forme (0 = au repos). */
  swell: number;
  stiffness: number;
  damping: number;
  noise: number;
  pointer: { x: number; y: number; radius: number; strength: number } | null;
};

export const DEFAULT_STEP: Omit<StepOptions, "view" | "cx" | "cy" | "swell" | "pointer"> = {
  stiffness: 38,
  damping: 7.5,
  noise: 40,
};

const fin = (v: number, fallback = 0) => (Number.isFinite(v) ? v : fallback);
/** Borne de sécurité : tout reste représentable en float32, loin de l'infini. */
const LIMIT = 1e6;
const bound = (v: number) => (v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : v);

/** Nombre de particules selon la surface CSS et la densité d'écran, borné à [1 500, 6 000]. */
export function particleBudget(w: number, h: number, dpr: number): number {
  const area = Math.max(0, fin(w)) * Math.max(0, fin(h)) * Math.min(Math.max(fin(dpr, 1), 1), 2);
  return Math.round(Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, area / 110)));
}

export function createParticles(cap: number, w: number, h: number, rng: () => number): Particles {
  const c = Math.max(1, Math.floor(cap));
  const p: Particles = {
    cap: c,
    n: c,
    x: new Float32Array(c),
    y: new Float32Array(c),
    vx: new Float32Array(c),
    vy: new Float32Array(c),
    ux: new Float32Array(c),
    uy: new Float32Array(c),
    seed: new Float32Array(c),
  };
  for (let i = 0; i < c; i++) {
    p.x[i] = fin(rng()) * w;
    p.y[i] = fin(rng()) * h;
    p.seed[i] = Math.min(Math.max(fin(rng(), 0.5), 0), 0.999);
  }
  return p;
}

/** Copie des cibles [x, y, …] (déjà attribuées, une par particule) dans ux/uy. */
export function setTargets(p: Particles, assigned: ArrayLike<number>) {
  const n = Math.min(p.cap, Math.floor(assigned.length / 2));
  for (let i = 0; i < n; i++) {
    p.ux[i] = fin(assigned[2 * i]);
    p.uy[i] = fin(assigned[2 * i + 1]);
  }
}

/** Positions courantes [x, y, …] des `cap` particules, ramenées en coordonnées image. */
export function positionsInImage(p: Particles, view: View): Float32Array {
  const out = new Float32Array(p.cap * 2);
  const s = view.scale > 0 ? view.scale : 1;
  for (let i = 0; i < p.cap; i++) {
    out[2 * i] = (p.x[i] - view.ox) / s;
    out[2 * i + 1] = (p.y[i] - view.oy) / s;
  }
  return out;
}

/** Place chaque particule sur sa cible, immobile (image formée, utile en pause). */
export function snapToTargets(p: Particles, view: View) {
  for (let i = 0; i < p.cap; i++) {
    p.x[i] = view.ox + p.ux[i] * view.scale;
    p.y[i] = view.oy + p.uy[i] * view.scale;
    p.vx[i] = 0;
    p.vy[i] = 0;
  }
}

/** Impulsion radiale depuis (cx, cy) en px canvas : la forme « explose » puis se reforme. */
export function burst(p: Particles, cx: number, cy: number, strength: number, rng: () => number) {
  const s = Math.max(0, fin(strength));
  if (s === 0) return;
  for (let i = 0; i < p.n; i++) {
    let dx = fin(p.x[i] - cx);
    let dy = fin(p.y[i] - cy);
    let d = Math.hypot(dx, dy);
    if (!(d > 1e-3)) {
      const a = fin(rng()) * Math.PI * 2;
      dx = Math.cos(a);
      dy = Math.sin(a);
      d = 1;
    }
    const k = (Math.min(s, LIMIT) * (0.5 + p.seed[i])) / d;
    p.vx[i] = bound(fin(p.vx[i] + dx * k));
    p.vy[i] = bound(fin(p.vy[i] + dy * k));
  }
}

const MAX_SUBSTEP = 1 / 60;

/** Avance la simulation de `dt` secondes (sous-pas fixes, dt invalide → rien). Jamais de NaN. */
export function stepParticles(p: Particles, dt: number, o: StepOptions, rng: () => number) {
  let remaining = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const scale = fin(o.view.scale, 1) > 0 ? Math.min(fin(o.view.scale, 1), 1e3) : 1;
  const ox = bound(fin(o.view.ox));
  const oy = bound(fin(o.view.oy));
  const cx = bound(fin(o.cx));
  const cy = bound(fin(o.cy));
  const grow = 1 + Math.min(Math.max(fin(o.swell), -0.5), 1);
  const k0 = Math.max(0, fin(o.stiffness));
  const c = Math.max(0, fin(o.damping));
  const noise = Math.max(0, fin(o.noise));
  const ptr = o.pointer;
  const px = ptr ? fin(ptr.x, NaN) : NaN;
  const py = ptr ? fin(ptr.y, NaN) : NaN;
  const pr = ptr ? Math.max(0, fin(ptr.radius)) : 0;
  const ps = ptr ? Math.max(0, fin(ptr.strength)) : 0;
  const usePtr = Number.isFinite(px) && Number.isFinite(py) && pr > 0 && ps > 0;
  const n = Math.min(p.n, p.cap);

  // Valeurs corrompues (venues de l'extérieur) : remises sur la cible, même sans avancer le temps.
  for (let i = 0; i < p.cap; i++) {
    if (Number.isFinite(p.x[i]) && Number.isFinite(p.y[i]) && Number.isFinite(p.vx[i]) && Number.isFinite(p.vy[i])) continue;
    p.x[i] = bound(fin(ox + p.ux[i] * scale));
    p.y[i] = bound(fin(oy + p.uy[i] * scale));
    p.vx[i] = 0;
    p.vy[i] = 0;
  }

  while (remaining > 1e-6) {
    const h = Math.min(remaining, MAX_SUBSTEP);
    remaining -= h;
    for (let i = 0; i < n; i++) {
      const tx = bound(ox + (cx + (p.ux[i] - cx) * grow) * scale);
      const ty = bound(oy + (cy + (p.uy[i] - cy) * grow) * scale);
      let x = p.x[i];
      let y = p.y[i];
      let vx = p.vx[i];
      let vy = p.vy[i];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(vx) || !Number.isFinite(vy)) {
        x = Number.isFinite(tx) ? tx : 0;
        y = Number.isFinite(ty) ? ty : 0;
        vx = 0;
        vy = 0;
      }
      const k = k0 * (0.7 + 0.6 * p.seed[i]);
      let ax = k * (tx - x) - c * vx + noise * (fin(rng(), 0.5) - 0.5);
      let ay = k * (ty - y) - c * vy + noise * (fin(rng(), 0.5) - 0.5);
      if (usePtr) {
        const dx = x - px;
        const dy = y - py;
        const d = Math.hypot(dx, dy);
        if (d < pr && d > 1e-3) {
          const f = (1 - d / pr) ** 2 * ps;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
      }
      vx += ax * h;
      vy += ay * h;
      x += vx * h;
      y += vy * h;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(vx) || !Number.isFinite(vy)) {
        x = Number.isFinite(tx) ? tx : 0;
        y = Number.isFinite(ty) ? ty : 0;
        vx = 0;
        vy = 0;
      }
      p.x[i] = bound(x);
      p.y[i] = bound(y);
      p.vx[i] = bound(vx);
      p.vy[i] = bound(vy);
    }
  }
}
