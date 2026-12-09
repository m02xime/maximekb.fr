/**
 * Moteur Snake pur (sans DOM), porté de IASERP/src/snake_game.py.
 * Mêmes règles : grille fermée, 3 actions relatives (tout droit / droite / gauche),
 * récompenses +10 pomme, -10 collision, -5 faim, +0,1 par pas survécu.
 * Les positions sont des index de case : i = y * w + x.
 */

export type Rng = () => number;

/** Générateur pseudo-aléatoire déterministe (mulberry32) : même seed, même partie. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 haut, 1 droite, 2 bas, 3 gauche (sens horaire, comme DIRECTIONS dans IASERP). */
export type Dir = 0 | 1 | 2 | 3;
/** 0 tout droit, 1 tourner à droite, 2 tourner à gauche. */
export type Action = 0 | 1 | 2;
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export const REWARD = { food: 10, death: -10, hunger: -5, alive: 0.1 } as const;

export type EndCause = "wall" | "self" | "hunger" | "win";

export type Game = {
  w: number;
  h: number;
  /** Corps, tête en premier. */
  body: number[];
  /** Occupation des cases par le corps (1 = occupée). */
  occ: Uint8Array;
  dir: Dir;
  food: number;
  score: number;
  done: boolean;
  cause: EndCause | null;
  stepsSinceFood: number;
  steps: number;
};

/** Limite de faim : comme starvation_limit d'IASERP, mais qui grandit avec le serpent. */
export function hungerLimit(g: Game): number {
  return 100 + 2 * g.body.length;
}

export function createGame(w: number, h: number, rng: Rng): Game {
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const body = [cy * w + cx, cy * w + cx - 1, cy * w + cx - 2];
  const occ = new Uint8Array(w * h);
  for (const c of body) occ[c] = 1;
  const g: Game = { w, h, body, occ, dir: 1, food: -1, score: 0, done: false, cause: null, stepsSinceFood: 0, steps: 0 };
  g.food = spawnFood(g, rng);
  return g;
}

/** Case libre tirée au hasard, ou -1 si la grille est pleine. */
function spawnFood(g: Game, rng: Rng): number {
  const free = g.w * g.h - g.body.length;
  if (free <= 0) return -1;
  let k = Math.floor(rng() * free);
  for (let i = 0; i < g.occ.length; i++) {
    if (g.occ[i]) continue;
    if (k === 0) return i;
    k--;
  }
  return -1;
}

export function turn(dir: Dir, action: Action): Dir {
  return ((dir + (action === 1 ? 1 : action === 2 ? 3 : 0)) % 4) as Dir;
}

/** Action relative qui mène vers une direction absolue (demi-tour impossible : on continue tout droit). */
export function actionToward(dir: Dir, target: Dir): Action {
  const d = (target - dir + 4) % 4;
  return d === 1 ? 1 : d === 3 ? 2 : 0;
}

/** Case voisine de `cell` dans la direction `dir`, ou -1 hors grille. */
export function neighbor(g: Game, cell: number, dir: Dir): number {
  const x = (cell % g.w) + DX[dir];
  const y = Math.floor(cell / g.w) + DY[dir];
  if (x < 0 || x >= g.w || y < 0 || y >= g.h) return -1;
  return y * g.w + x;
}

/** Collision en avançant dans `dir` (la queue, qui va bouger, ne compte pas : comme snake[:-1]). */
export function isDanger(g: Game, dir: Dir): boolean {
  const n = neighbor(g, g.body[0], dir);
  if (n < 0) return true;
  return g.occ[n] === 1 && n !== g.body[g.body.length - 1];
}

/** Avance d'un pas. Renvoie la récompense (0 si la partie est déjà finie). */
export function step(g: Game, action: Action, rng: Rng): number {
  if (g.done) return 0;
  g.dir = turn(g.dir, action);
  g.steps++;
  const next = neighbor(g, g.body[0], g.dir);
  const eats = next === g.food;
  const tail = g.body[g.body.length - 1];
  if (next < 0 || (g.occ[next] === 1 && (eats || next !== tail))) {
    g.done = true;
    g.cause = next < 0 ? "wall" : "self";
    return REWARD.death;
  }
  if (!eats) {
    g.body.pop();
    g.occ[tail] = 0;
  }
  g.body.unshift(next);
  g.occ[next] = 1;
  if (eats) {
    g.score++;
    g.stepsSinceFood = 0;
    g.food = spawnFood(g, rng);
    if (g.food < 0) {
      g.done = true;
      g.cause = "win";
    }
    return REWARD.food;
  }
  g.stepsSinceFood++;
  if (g.stepsSinceFood > hungerLimit(g)) {
    g.done = true;
    g.cause = "hunger";
    return REWARD.hunger;
  }
  return REWARD.alive;
}

/** Nombre d'états compacts : 8 combinaisons de danger × 4 directions × 3 × 3 positions relatives de la pomme. */
export const N_STATES = 8 * 4 * 3 * 3;

/**
 * État compact, mêmes features qu'IASERP (src/features.py) :
 * danger devant / à droite / à gauche, direction, pomme à gauche-droite et en haut-bas.
 */
export function stateIndex(g: Game): number {
  const danger =
    (isDanger(g, g.dir) ? 4 : 0) | (isDanger(g, turn(g.dir, 1)) ? 2 : 0) | (isDanger(g, turn(g.dir, 2)) ? 1 : 0);
  const head = g.body[0];
  const hx = head % g.w;
  const hy = Math.floor(head / g.w);
  const food = g.food < 0 ? head : g.food;
  const fx = food % g.w;
  const fy = Math.floor(food / g.w);
  const sx = fx < hx ? 0 : fx === hx ? 1 : 2;
  const sy = fy < hy ? 0 : fy === hy ? 1 : 2;
  return ((danger * 4 + g.dir) * 3 + sx) * 3 + sy;
}
