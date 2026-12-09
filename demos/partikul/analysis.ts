/**
 * Analyse audio pure (sans DOM) : spectre → bandes sub/bass/mid/air, normalisation adaptative,
 * détecteur de drop, et signal simulé pour le mode « visuel seul ».
 * Inspiré de AudioData / DropDetector de partikul.py, adapté à une analyse en temps réel.
 */

export type Bands = { sub: number; bass: number; mid: number; air: number };
export const BAND_KEYS = ["sub", "bass", "mid", "air"] as const;

/** Bornes de chaque bande, en Hz. */
export const BAND_EDGES: Record<keyof Bands, readonly [number, number]> = {
  sub: [20, 60],
  bass: [60, 250],
  mid: [250, 4000],
  air: [4000, 16000],
};

export const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0); // NaN → 0
export const zeroBands = (): Bands => ({ sub: 0, bass: 0, mid: 0, air: 0 });

/**
 * Moyenne de chaque bande à partir d'un tableau de fréquences façon AnalyserNode.getByteFrequencyData
 * (valeurs 0..255, `freq.length` = fftSize / 2, de 0 Hz à sampleRate / 2). Résultat dans [0,1].
 */
export function computeRawBands(freq: ArrayLike<number>, sampleRate: number): Bands {
  const out = zeroBands();
  const n = freq.length;
  const nyquist = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate / 2 : 22050;
  if (n === 0) return out;
  const binHz = nyquist / n;
  for (const key of BAND_KEYS) {
    const [lo, hi] = BAND_EDGES[key];
    const from = Math.max(0, Math.floor(lo / binHz));
    const to = Math.min(n, Math.max(from + 1, Math.ceil(hi / binHz)));
    let sum = 0;
    let count = 0;
    for (let i = from; i < to; i++) {
      sum += clamp01(freq[i] / 255);
      count++;
    }
    out[key] = count > 0 ? clamp01(sum / count) : 0;
  }
  return out;
}

/** Énergie globale pondérée vers le bas du spectre (c'est là que les drops se voient). */
export function energyOf(b: Bands): number {
  return clamp01(0.4 * clamp01(b.sub) + 0.35 * clamp01(b.bass) + 0.17 * clamp01(b.mid) + 0.08 * clamp01(b.air));
}

const safeDt = (dt: number) => (Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0);

/**
 * Normalisation adaptative par bande : suit un plancher (qui remonte lentement) et un pic
 * (qui redescend lentement), puis lisse avec une attaque rapide et un relâchement plus lent.
 * Équivalent temps réel du « percentile 97 » calculé sur tout le morceau dans l'original.
 */
export class BandNormalizer {
  private floor = zeroBands();
  private peak: Bands = { sub: 0.3, bass: 0.3, mid: 0.3, air: 0.3 };
  private value = zeroBands();
  private primed = false;

  update(raw: Bands, dt: number): Bands {
    const d = safeDt(dt);
    for (const k of BAND_KEYS) {
      const r = clamp01(raw[k]);
      if (!this.primed) this.floor[k] = r;
      this.floor[k] = Math.min(r, this.floor[k] + 0.03 * d);
      this.peak[k] = Math.max(r, this.peak[k] - 0.06 * d, this.floor[k] + 0.1);
      const target = clamp01((r - this.floor[k]) / Math.max(this.peak[k] - this.floor[k], 0.1));
      const tau = target > this.value[k] ? 0.025 : 0.14;
      const a = 1 - Math.exp(-d / tau);
      this.value[k] = clamp01(this.value[k] + (target - this.value[k]) * a);
    }
    this.primed = true;
    return { ...this.value };
  }
}

export type DropOptions = {
  /** Délai minimal entre deux drops, en secondes. */
  refractory: number;
  /** Le niveau court doit dépasser `ratio × moyenne glissante + margin`. */
  ratio: number;
  margin: number;
  /** Niveau court minimal pour qu'un drop compte. */
  minEnergy: number;
  /** Constantes de temps des moyennes courte et longue, en secondes. */
  fastTau: number;
  slowTau: number;
  /** Pas de drop pendant les premières secondes (moyennes pas encore stables). */
  warmup: number;
};

export const DEFAULT_DROP: DropOptions = {
  refractory: 3,
  ratio: 1.3,
  margin: 0.06,
  minEnergy: 0.3,
  fastTau: 0.3,
  slowTau: 4,
  warmup: 1.5,
};

/**
 * Détecteur de drop : l'énergie lissée court-terme dépasse nettement la moyenne glissante longue
 * (typiquement : les basses reviennent après une montée sans kick). Période réfractaire garantie.
 */
export class DropDetector {
  readonly opts: DropOptions;
  fast = 0;
  slow = 0;
  lastDrop = -Infinity;
  private start = NaN;
  private lastT = NaN;

  constructor(opts: Partial<DropOptions> = {}) {
    this.opts = { ...DEFAULT_DROP, ...opts };
  }

  /** `t` en secondes (croissant). Renvoie true à l'instant d'un drop. */
  update(energy: number, t: number): boolean {
    if (!Number.isFinite(t)) return false;
    const e = clamp01(energy);
    if (Number.isNaN(this.start)) {
      this.start = t;
      this.lastT = t;
      this.fast = e;
      this.slow = e;
      return false;
    }
    const dt = Math.max(0, t - this.lastT);
    this.lastT = Math.max(this.lastT, t);
    const o = this.opts;
    this.fast += (e - this.fast) * (1 - Math.exp(-dt / o.fastTau));
    this.slow += (e - this.slow) * (1 - Math.exp(-dt / o.slowTau));
    const now = this.lastT;
    if (now - this.start < o.warmup) return false;
    if (now - this.lastDrop < o.refractory) return false;
    if (this.fast >= o.minEnergy && this.fast > this.slow * o.ratio + o.margin) {
      this.lastDrop = now;
      return true;
    }
    return false;
  }
}

/** Tempo et structure du morceau généré, partagés par le séquenceur et le signal simulé. */
export const SONG = {
  bpm: 124,
  stepsPerBar: 16,
  barsPerCycle: 16,
  /** Les 4 dernières mesures du cycle : montée sans kick ni basse. */
  buildFrom: 12,
  /** Le morceau commence à cette mesure, pour arriver vite au premier drop. */
  startBar: 8,
} as const;

export const beatSeconds = () => 60 / SONG.bpm;
export const barSeconds = () => 4 * beatSeconds();

/** Position dans le morceau à l'instant t (secondes depuis le début de la lecture). */
export function songPosition(t: number) {
  const time = Number.isFinite(t) && t > 0 ? t : 0;
  const barF = time / barSeconds() + SONG.startBar;
  const bar = Math.floor(barF);
  const cycleBar = bar % SONG.barsPerCycle;
  const build = cycleBar >= SONG.buildFrom;
  const buildProgress = build ? (cycleBar - SONG.buildFrom + (barF - bar)) / (SONG.barsPerCycle - SONG.buildFrom) : 0;
  const beatPhase = (time / beatSeconds()) % 1;
  return { bar, cycleBar, build, buildProgress, beatPhase };
}

/**
 * Bandes simulées (déjà dans [0,1]) qui suivent la structure du morceau généré :
 * kicks sur les temps, montée, puis drop. Sert quand le son n'est pas lancé.
 */
export function simulateBands(t: number): Bands {
  const { build, buildProgress, beatPhase, cycleBar } = songPosition(t);
  const time = Number.isFinite(t) ? t : 0;
  const kick = build ? 0 : Math.exp(-beatPhase * 2.5);
  const off = build ? 0 : Math.exp(-((beatPhase + 0.5) % 1) * 5);
  const hot = !build && cycleBar < 8 ? 1 : 0.7; // les 8 mesures après le drop sont plus chargées
  return {
    sub: clamp01(build ? 0.08 : 0.15 + 0.85 * kick * hot),
    bass: clamp01(build ? 0.1 : 0.22 + 0.5 * kick * hot + 0.25 * off),
    mid: clamp01(0.38 + 0.1 * Math.sin(time * 0.9) + 0.15 * buildProgress),
    air: clamp01(0.18 + 0.2 * off + 0.5 * buildProgress * buildProgress),
  };
}
