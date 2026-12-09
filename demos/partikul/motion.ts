/**
 * Pas de simulation des particules (pur, sans DOM) : 8 algorithmes de mouvement pilotés par les bandes.
 * Positions en pixels CSS, vitesses en px/s. Les tableaux sont alloués une fois, rien n'est créé par image.
 */

import { clamp01 } from "./analysis";

export const MODES = ["flow", "orbits", "burst", "vortex", "swarm", "wave", "upfall", "pulse"] as const;
export type ModeId = (typeof MODES)[number];
export const MODE_COUNT = MODES.length;

export type Particles = {
  cap: number;
  n: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  /** Graine fixe par particule dans [0,1) : variété de rayon, sens, voie… */
  seed: Float32Array;
};

/** Ce qui pilote le mouvement, tout dans [0,1] (assaini à l'entrée). */
export type Drive = { sub: number; bass: number; mid: number; air: number; energy: number; impulse: number };

export type Rng = () => number;

const TAU = Math.PI * 2;
const fin = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);
const rnd = (rng: Rng) => {
  const r = rng();
  return r >= 0 && r < 1 ? r : 0.5;
};

export function createParticles(cap: number, w: number, h: number, rng: Rng): Particles {
  const c = Math.max(1, Math.floor(fin(cap, 1)));
  const p: Particles = {
    cap: c,
    n: c,
    x: new Float32Array(c),
    y: new Float32Array(c),
    vx: new Float32Array(c),
    vy: new Float32Array(c),
    seed: new Float32Array(c),
  };
  const W = Math.max(1, fin(w, 1));
  const H = Math.max(1, fin(h, 1));
  for (let i = 0; i < c; i++) {
    p.x[i] = rnd(rng) * W;
    p.y[i] = rnd(rng) * H;
    p.seed[i] = rnd(rng);
  }
  return p;
}

function respawn(p: Particles, i: number, W: number, H: number, rng: Rng, where: "any" | "center" | "edge" | "bottom") {
  const cx = W / 2;
  const cy = H / 2;
  if (where === "center") {
    const a = rnd(rng) * TAU;
    const r = rnd(rng) * Math.min(W, H) * 0.04;
    p.x[i] = cx + Math.cos(a) * r;
    p.y[i] = cy + Math.sin(a) * r;
  } else if (where === "edge") {
    const a = rnd(rng) * TAU;
    const r = Math.hypot(W, H) * 0.5;
    p.x[i] = Math.min(W, Math.max(0, cx + Math.cos(a) * r));
    p.y[i] = Math.min(H, Math.max(0, cy + Math.sin(a) * r));
  } else if (where === "bottom") {
    p.x[i] = rnd(rng) * W;
    p.y[i] = H + rnd(rng) * 20;
  } else {
    p.x[i] = rnd(rng) * W;
    p.y[i] = rnd(rng) * H;
  }
  p.vx[i] = 0;
  p.vy[i] = 0;
}

/**
 * Avance toutes les particules actives de `dt` secondes selon `mode`.
 * Invariant : aucune coordonnée ni vitesse ne devient NaN / infinie, quelles que soient les entrées.
 */
export function stepParticles(p: Particles, mode: number, drive: Drive, dt: number, t: number, w: number, h: number, rng: Rng) {
  const W = Math.max(1, Math.min(1e5, fin(w, 1)));
  const H = Math.max(1, Math.min(1e5, fin(h, 1)));
  const d = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  if (d === 0) return;
  const time = fin(t, 0) % 10000;
  const sub = clamp01(drive.sub);
  const bass = clamp01(drive.bass);
  const mid = clamp01(drive.mid);
  const air = clamp01(drive.air);
  const energy = clamp01(drive.energy);
  const impulse = clamp01(drive.impulse);
  const m = ((Math.floor(fin(mode, 0)) % MODE_COUNT) + MODE_COUNT) % MODE_COUNT;
  const s = Math.min(W, H) / 500; // échelle : même allure quelle que soit la taille
  const cx = W / 2;
  const cy = H / 2;
  const minWH = Math.min(W, H);
  const vmax = (420 + 700 * energy + 900 * impulse) * s + 1;
  const damp = Math.exp(-1.6 * d);
  const margin = 12;

  // Attracteurs mobiles (essaim), calculés une fois par image.
  const a0x = cx + Math.cos(time * 0.43) * W * 0.3;
  const a0y = cy + Math.sin(time * 0.61) * H * 0.3;
  const a1x = cx + Math.cos(time * 0.37 + 2.1) * W * 0.32;
  const a1y = cy + Math.sin(time * 0.53 + 1.3) * H * 0.28;
  const a2x = cx + Math.cos(time * 0.29 + 4.2) * W * 0.25;
  const a2y = cy + Math.sin(time * 0.47 + 3.7) * H * 0.33;

  const n = Math.min(p.n, p.cap);
  for (let i = 0; i < n; i++) {
    let x = p.x[i];
    let y = p.y[i];
    let vx = p.vx[i];
    let vy = p.vy[i];
    const sd = p.seed[i];
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy) + 1e-3;
    const ux = dx / r; // radial unitaire
    const uy = dy / r;
    let ax = 0;
    let ay = 0;
    let steer = 0; // si > 0 : on oriente la vitesse vers (tx, ty) avec ce gain
    let tx = 0;
    let ty = 0;

    switch (m) {
      case 0: {
        // flow field : angle issu d'un champ de sinus qui dérive dans le temps
        const ang = (Math.sin(x * 0.006 + time * 0.3 + sd) + Math.cos(y * 0.007 - time * 0.25)) * Math.PI;
        const sp = (50 + 230 * mid + 160 * bass) * s;
        tx = Math.cos(ang) * sp;
        ty = Math.sin(ang) * sp;
        steer = 3;
        break;
      }
      case 1: {
        // orbites : anneaux concentriques, rayon qui respire avec la basse
        const R = (0.12 + 0.3 * sd + 0.1 * bass) * minWH;
        const dir = sd > 0.5 ? 1 : -1;
        const sp = (60 + 260 * mid + 120 * sub) * s * dir;
        tx = -uy * sp + ux * (R - r) * 2.5;
        ty = ux * sp + uy * (R - r) * 2.5;
        steer = 4;
        break;
      }
      case 2: {
        // explosion radiale : poussée depuis le centre, renaissance au centre
        const push = (60 + 1100 * bass * bass + 500 * sub) * s;
        ax = ux * push - uy * 60 * s;
        ay = uy * push + ux * 60 * s;
        break;
      }
      case 3: {
        // tourbillon : spirale vers le centre, renaissance au bord
        const sp = (90 + 380 * energy) * s;
        const inward = (50 + 140 * mid) * s;
        tx = -uy * sp - ux * inward;
        ty = ux * sp - uy * inward;
        steer = 3.5;
        break;
      }
      case 4: {
        // essaim : chaque tiers suit un attracteur mobile, agitation par les aigus
        const k = i % 3;
        const gx = k === 0 ? a0x : k === 1 ? a1x : a2x;
        const gy = k === 0 ? a0y : k === 1 ? a1y : a2y;
        const ex = gx - x;
        const ey = gy - y;
        const dist = Math.hypot(ex, ey) + 1e-3;
        const pull = (260 + 900 * bass) * s;
        ax = (ex / dist) * pull + (rnd(rng) - 0.5) * (200 + 2400 * air) * s;
        ay = (ey / dist) * pull + (rnd(rng) - 0.5) * (200 + 2400 * air) * s;
        break;
      }
      case 5: {
        // vague : chaque particule suit une onde dont l'amplitude vient de la basse
        const lane = (((sd * 7.31) % 1) - 0.5) * (30 + 60 * air) * s;
        const wy = cy + Math.sin(x * 0.012 * (0.6 + mid) - time * 2.4 + sd * 0.6) * (0.08 + 0.32 * bass) * H + lane;
        tx = (70 + 180 * mid) * s;
        ty = (wy - y) * 6;
        steer = 5;
        break;
      }
      case 6: {
        // pluie inverse : montée plus rapide quand les aigus s'allument
        tx = Math.sin(time * 1.3 + sd * 20) * (30 + 90 * mid) * s;
        ty = -(50 + 320 * air * (0.4 + sd) + 200 * bass) * s;
        steer = 2.5;
        break;
      }
      default: {
        // gravité variable : la basse repousse, le creux attire
        const g = (bass + 0.5 * sub - 0.55) * 1500 * s;
        ax = ux * g - uy * (40 + 120 * mid) * s;
        ay = uy * g + ux * (40 + 120 * mid) * s;
        break;
      }
    }

    // drop : souffle radial commun à tous les modes
    if (impulse > 0) {
      ax += ux * impulse * 2600 * s;
      ay += uy * impulse * 2600 * s;
    }
    if (steer > 0) {
      const g = 1 - Math.exp(-steer * d);
      vx += (tx - vx) * g;
      vy += (ty - vy) * g;
    }
    vx = (vx + ax * d) * damp;
    vy = (vy + ay * d) * damp;
    const sp = Math.hypot(vx, vy);
    if (sp > vmax) {
      vx *= vmax / sp;
      vy *= vmax / sp;
    }
    x += vx * d;
    y += vy * d;

    // bords : renaissance pour l'explosion et le tourbillon, sinon on boucle
    if (m === 2 && (x < -margin || x > W + margin || y < -margin || y > H + margin)) {
      respawn(p, i, W, H, rng, "center");
      continue;
    }
    if (m === 3 && r < 6 * s + 2) {
      respawn(p, i, W, H, rng, "edge");
      continue;
    }
    if (m === 6 && y < -margin) {
      respawn(p, i, W, H, rng, "bottom");
      continue;
    }
    if (x < -margin) x += W + 2 * margin;
    else if (x > W + margin) x -= W + 2 * margin;
    if (y < -margin) y += H + 2 * margin;
    else if (y > H + margin) y -= H + 2 * margin;

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(vx) || !Number.isFinite(vy) || x < -W || x > 2 * W || y < -H || y > 2 * H) {
      respawn(p, i, W, H, rng, "any");
      continue;
    }
    p.x[i] = x;
    p.y[i] = y;
    p.vx[i] = vx;
    p.vy[i] = vy;
  }
}

/** Nombre de particules visé selon la surface affichée (px CSS) et la densité de pixels. */
export function particleBudget(w: number, h: number, dpr: number): number {
  const area = Math.max(0, fin(w, 0)) * Math.max(0, fin(h, 0));
  const density = Math.max(1, fin(dpr, 1));
  const n = Math.round(area / (150 * (density > 1.5 ? 1.25 : 1)));
  return Math.max(400, Math.min(4000, n));
}
