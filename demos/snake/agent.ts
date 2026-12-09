/**
 * Agent Q-learning tabulaire + boucle d'entraînement, sans DOM.
 * L'original (IASERP) entraîne un DQN TensorFlow ; ici une table Q de 288 × 3 valeurs suffit
 * parce que l'état est déjà compact, et elle apprend en quelques secondes dans le navigateur.
 */
import { N_STATES, createGame, mulberry32, stateIndex, step, type Action, type Game, type Rng } from "./engine";

export type AgentParams = {
  alpha: number;
  gamma: number;
  epsilon: number;
  epsilonMin: number;
  epsilonDecay: number;
};

export const DEFAULT_PARAMS: AgentParams = {
  alpha: 0.2,
  gamma: 0.9,
  epsilon: 1,
  epsilonMin: 0.005,
  epsilonDecay: 0.97,
};

export type Agent = AgentParams & { q: Float32Array };

export function createAgent(params: Partial<AgentParams> = {}): Agent {
  return { ...DEFAULT_PARAMS, ...params, q: new Float32Array(N_STATES * 3) };
}

function greedy(a: Agent, s: number): Action {
  const o = s * 3;
  let best: Action = 0;
  if (a.q[o + 1] > a.q[o + best]) best = 1;
  if (a.q[o + 2] > a.q[o + best]) best = 2;
  return best;
}

/** Epsilon-greedy : explore au hasard avec la probabilité epsilon, sinon prend la meilleure action connue. */
export function chooseAction(a: Agent, s: number, rng: Rng, explore = true): Action {
  if (explore && rng() < a.epsilon) return Math.floor(rng() * 3) as Action;
  return greedy(a, s);
}

/** Mise à jour de Bellman : Q(s,a) += alpha · (r + gamma · max Q(s') − Q(s,a)). */
export function learn(a: Agent, s: number, act: Action, r: number, s2: number, done: boolean) {
  const o2 = s2 * 3;
  const target = done ? r : r + a.gamma * Math.max(a.q[o2], a.q[o2 + 1], a.q[o2 + 2]);
  const i = s * 3 + act;
  a.q[i] += a.alpha * (target - a.q[i]);
}

export function endEpisode(a: Agent) {
  a.epsilon = Math.max(a.epsilonMin, a.epsilon * a.epsilonDecay);
}

export const AVG_WINDOW = 50;
/** Taille maximale de l'historique de la courbe : au-delà, les points sont fusionnés deux à deux. */
export const HISTORY_MAX = 2048;

/** Une séance d'entraînement : partie en cours, agent, historique des scores. */
export type Trainer = {
  w: number;
  h: number;
  rng: Rng;
  agent: Agent;
  game: Game;
  episode: number; // épisodes terminés
  /** Historique de la courbe (borné à HISTORY_MAX) : un point = `stride` épisodes moyennés. */
  scores: number[];
  /** Moyenne glissante des AVG_WINDOW derniers scores, à la fin de chaque point. */
  avgs: number[];
  stride: number;
  pending: { sum: number; count: number };
  /** Les AVG_WINDOW derniers scores bruts, pour la moyenne glissante. */
  recent: number[];
  best: number;
  windowSum: number;
};

export function createTrainer(seed: number, w = 20, h = 20, params: Partial<AgentParams> = {}): Trainer {
  const rng = mulberry32(seed);
  return {
    w,
    h,
    rng,
    agent: createAgent(params),
    game: createGame(w, h, rng),
    episode: 0,
    scores: [],
    avgs: [],
    stride: 1,
    pending: { sum: 0, count: 0 },
    recent: [],
    best: 0,
    windowSum: 0,
  };
}

/** Un pas de jeu + une mise à jour Q. Renvoie true si l'épisode vient de se terminer (une nouvelle partie commence). */
export function trainStep(t: Trainer): boolean {
  const g = t.game;
  const s = stateIndex(g);
  const act = chooseAction(t.agent, s, t.rng);
  const r = step(g, act, t.rng);
  learn(t.agent, s, act, r, g.done ? s : stateIndex(g), g.done);
  if (!g.done) return false;
  recordEpisode(t, g.score);
  endEpisode(t.agent);
  t.game = createGame(t.w, t.h, t.rng);
  return true;
}

/** Enregistre la fin d'un épisode (exporté pour les tests). */
export function recordEpisode(t: Trainer, score: number) {
  t.recent.push(score);
  t.windowSum += score;
  if (t.recent.length > AVG_WINDOW) t.windowSum -= t.recent.shift()!;
  const avg = t.windowSum / t.recent.length;
  t.best = Math.max(t.best, score);
  t.episode++;

  t.pending.sum += score;
  t.pending.count++;
  if (t.pending.count < t.stride) return;
  t.scores.push(t.pending.sum / t.pending.count);
  t.avgs.push(avg);
  t.pending = { sum: 0, count: 0 };
  if (t.scores.length >= HISTORY_MAX) compress(t);
}

/** Divise l'historique par deux : la mémoire et le coût du dessin restent bornés même après des heures. */
function compress(t: Trainer) {
  const scores: number[] = [];
  const avgs: number[] = [];
  for (let i = 0; i + 1 < t.scores.length; i += 2) {
    scores.push((t.scores[i]! + t.scores[i + 1]!) / 2);
    avgs.push(t.avgs[i + 1]!);
  }
  t.scores = scores;
  t.avgs = avgs;
  t.stride *= 2;
}

/** Joue jusqu'à la fin de l'épisode en cours (borné par sécurité). */
export function trainEpisode(t: Trainer, maxSteps = 200_000) {
  for (let i = 0; i < maxSteps; i++) if (trainStep(t)) return;
}

export function lastAverage(t: Trainer): number {
  return t.recent.length ? t.windowSum / t.recent.length : 0;
}
