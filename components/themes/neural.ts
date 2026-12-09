/**
 * Scène du fond Neural : un vrai réseau (mlp.ts) qui apprend en continu à séparer deux classes de points.
 * Les points se rangent d'eux-mêmes : roses à gauche, bleus à droite. Un clic en ajoute un et inverse
 * la couleur de tous les autres, qui traversent alors l'écran ; le réseau doit suivre.
 * Le pointeur sert de sonde : sa position est l'entrée du réseau, les activations s'allument couche par couche
 * et des impulsions suivent les synapses qui portent le plus de signal. Pur, testable sans DOM.
 */
import { createMlp, forward, predict, trainStep, type Mlp, type Sample } from "./mlp";

export const SIZES = [2, 8, 8, 6, 1] as const;
export const MAX_SAMPLES = 80;
export const MAX_PULSES = 40;
const BATCH = 16;

/** Exemple d'entraînement qui glisse horizontalement vers `tx`, sur le côté de sa couleur. */
export type Dot = Sample & { tx: number };

/** Côté de chaque couleur : rose (0) à gauche, bleu (1) à droite, dans les marges (|x| ≥ 0,6). */
export function sideTarget(label: 0 | 1, rand: () => number): number {
  const x = 0.6 + rand() * 0.35;
  return label ? x : -x;
}

/** Impulsion sur la synapse (couche l, neurone i → neurone o). t ∈ [0,1). */
export type Pulse = { l: number; i: number; o: number; t: number; speed: number; sign: 1 | -1 };

export type Scene = {
  mlp: Mlp;
  data: Dot[];
  /** Entrée courante du réseau, dans [-1,1]². */
  probe: { x: number; y: number };
  acts: Float64Array[];
  pulses: Pulse[];
  spawnIn: number;
  steps: number;
  /** Perte lissée (moyenne mobile). */
  loss: number;
  time: number;
};

export function createScene(rand: () => number): Scene {
  const mlp = createMlp(SIZES, rand);
  const probe = { x: 0, y: 0 };
  const data: Dot[] = Array.from({ length: 40 }, (_, k) => {
    const label = (k % 2) as 0 | 1;
    const x = sideTarget(label, rand);
    return { x, tx: x, y: (rand() * 2 - 1) * 0.9, label };
  });
  return { mlp, data, probe, acts: forward(mlp, [0, 0]), pulses: [], spawnIn: 0, steps: 0, loss: Math.LN2, time: 0 };
}

function train(scene: Scene, steps: number, rand: () => number) {
  const { data } = scene;
  if (!data.length) return;
  for (let k = 0; k < steps; k++) {
    const batch = Array.from({ length: Math.min(BATCH, data.length) }, () => data[Math.floor(rand() * data.length)]!);
    const l = trainStep(scene.mlp, batch);
    scene.loss = scene.loss * 0.97 + l * 0.03;
    scene.steps++;
  }
}

/** Entraîne d'un coup (mouvement réduit, ou après un clic sans animation). */
export function settle(scene: Scene, rand: () => number, steps = 600) {
  train(scene, steps, rand);
  scene.acts = forward(scene.mlp, [scene.probe.x, scene.probe.y]);
}

/**
 * Clic : ajoute un point à cet endroit, de la couleur contraire à ce que le réseau prédit là,
 * et inverse la couleur de tous les points existants. Chacun repart vers le côté de sa nouvelle couleur.
 * Les plus anciens partent au-delà de MAX_SAMPLES.
 */
export function poke(scene: Scene, x: number, y: number, rand: () => number): Dot {
  for (const d of scene.data) {
    d.label = (1 - d.label) as 0 | 1;
    d.tx = -d.tx; // même distance au centre, de l'autre côté
  }
  const label: 0 | 1 = predict(scene.mlp, x, y) > 0.5 ? 0 : 1;
  const dot: Dot = { x, y, label, tx: sideTarget(label, rand) };
  scene.data.push(dot);
  if (scene.data.length > MAX_SAMPLES) scene.data.splice(0, scene.data.length - MAX_SAMPLES);
  return dot;
}

/** Fait glisser les points vers leur côté (dt = Infinity : arrivée immédiate, sans animation). */
export function moveDots(scene: Scene, dt: number) {
  const k = Math.min(1, dt * 1.2);
  for (const d of scene.data) d.x += (d.tx - d.x) * k;
}

/**
 * Avance d'un pas : entraînement, sonde (pointeur ou trajectoire lente), passe avant, impulsions.
 * `pointer` est dans [-1,1]², ou null quand personne ne pilote la sonde.
 */
export function stepScene(scene: Scene, dt: number, pointer: { x: number; y: number } | null, rand: () => number, trainSteps = 4) {
  scene.time += dt;
  moveDots(scene, dt);
  train(scene, trainSteps, rand);

  const t = scene.time;
  const target = pointer ?? { x: 0.75 * Math.sin(t * 0.31), y: 0.7 * Math.sin(t * 0.23 + 1) };
  const k = Math.min(1, dt * 10); // la sonde rejoint sa cible en douceur
  scene.probe.x += (target.x - scene.probe.x) * k;
  scene.probe.y += (target.y - scene.probe.y) * k;
  scene.acts = forward(scene.mlp, [scene.probe.x, scene.probe.y]);

  for (const p of scene.pulses) p.t += p.speed * dt;
  scene.pulses = scene.pulses.filter((p) => p.t < 1);

  scene.spawnIn -= dt;
  while (scene.spawnIn <= 0 && scene.pulses.length < MAX_PULSES) {
    const p = pickPulse(scene, rand);
    if (p) scene.pulses.push(p);
    scene.spawnIn += 0.03 + rand() * 0.06;
  }
  if (scene.spawnIn < 0) scene.spawnIn = 0;
}

/** Tire une synapse au hasard, proportionnellement au signal qu'elle transporte : |poids × activation|. */
function pickPulse(scene: Scene, rand: () => number): Pulse | null {
  const { mlp, acts } = scene;
  const l = Math.floor(rand() * (mlp.sizes.length - 1));
  const nin = mlp.sizes[l]!;
  const W = mlp.W[l]!;
  let total = 0;
  for (let k = 0; k < W.length; k++) total += Math.abs(W[k]! * acts[l]![k % nin]!);
  if (!(total > 1e-6)) return null;
  let r = rand() * total;
  for (let k = 0; k < W.length; k++) {
    const c = W[k]! * acts[l]![k % nin]!;
    r -= Math.abs(c);
    if (r <= 0) return { l, i: k % nin, o: Math.floor(k / nin), t: 0, speed: 0.9 + rand() * 0.8, sign: c >= 0 ? 1 : -1 };
  }
  return null;
}

export type Box = { x: number; y: number; w: number; h: number };

/**
 * Position à l'écran de chaque neurone, dans la zone `box` (par défaut tout l'écran) :
 * entrées à gauche, sortie à droite, couches cachées entre les deux.
 */
export function layout(sizes: readonly number[], w: number, h: number, box: Box = { x: 0, y: 0, w, h }): { x: number; y: number }[][] {
  const L = sizes.length;
  const left = box.x + box.w * 0.07;
  const span = box.w * 0.86;
  const cy = box.y + box.h / 2;
  return sizes.map((n, l) => {
    const gap = Math.min(box.h * 0.085, (box.h * 0.7) / Math.max(1, n - 1));
    return Array.from({ length: n }, (_, j) => ({ x: left + (span * l) / (L - 1), y: cy + (j - (n - 1) / 2) * gap }));
  });
}

/** Marge libre à gauche de la fenêtre assez large : le réseau s'y place en entier, bien visible. Sinon, tout l'écran. */
export function networkBox(w: number, h: number, marginLeft: number): Box | undefined {
  return marginLeft >= 300 ? { x: 24, y: h * 0.18, w: marginLeft - 48, h: h * 0.6 } : undefined;
}

/** Écran ↔ espace d'entrée du réseau ([-1,1]² couvre toute la fenêtre). */
export const toInput = (px: number, py: number, w: number, h: number) => ({ x: (px / w) * 2 - 1, y: (py / h) * 2 - 1 });
export const toScreen = (x: number, y: number, w: number, h: number) => ({ x: ((x + 1) / 2) * w, y: ((y + 1) / 2) * h });
