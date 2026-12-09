/**
 * Temps forts, sans DOM. L'original (audio_sync.py) lissait l'enveloppe du morceau entier puis
 * cherchait des pics au-dessus d'un seuil, espacés d'un écart minimal ; ici la même idée en flux :
 * moyenne et variance glissantes, pic montant au-dessus de moyenne + k·écart-type, écart minimal.
 */

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0); // NaN → 0

/**
 * Énergie des graves (≈ 20–180 Hz) à partir d'un spectre façon AnalyserNode.getByteFrequencyData
 * (valeurs 0..255, de 0 Hz à sampleRate / 2). Résultat dans [0,1].
 */
export function lowEnergy(freq: ArrayLike<number>, sampleRate: number, lo = 20, hi = 180): number {
  const n = freq.length;
  if (n === 0) return 0;
  const nyquist = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate / 2 : 22050;
  const binHz = nyquist / n;
  const from = Math.max(0, Math.floor(lo / binHz));
  const to = Math.min(n, Math.max(from + 1, Math.ceil(hi / binHz)));
  let sum = 0;
  for (let i = from; i < to; i++) sum += clamp01(freq[i] / 255);
  return clamp01(sum / Math.max(1, to - from));
}

export type BeatOptions = { minGap: number; sensitivity: number; floor: number; tau: number };

export class BeatDetector {
  private mean = 0;
  private variance = 0;
  private prev = 0;
  private lastBeat = -Infinity;
  private lastT = NaN;
  private primed = false;
  private readonly o: BeatOptions;

  constructor(opts: Partial<BeatOptions> = {}) {
    this.o = { minGap: 0.22, sensitivity: 1.4, floor: 0.06, tau: 1.2, ...opts };
  }

  /** Ajoute un échantillon d'énergie (dans [0,1]) au temps t (s). Renvoie true sur un temps fort. */
  update(energy: number, t: number): boolean {
    const e = clamp01(energy);
    if (!Number.isFinite(t)) return false;
    const dt = Number.isFinite(this.lastT) ? Math.min(Math.max(t - this.lastT, 0), 0.5) : 0;
    this.lastT = t;
    if (!this.primed) {
      // Premier échantillon : il fixe la référence, il ne peut pas être un temps fort.
      this.primed = true;
      this.mean = e;
      this.prev = e;
      return false;
    }
    const std = Math.sqrt(Math.max(this.variance, 0));
    const rising = e > this.prev;
    const beat =
      rising &&
      e > this.o.floor &&
      e > this.mean + this.o.sensitivity * Math.max(std, 0.02) &&
      t - this.lastBeat >= this.o.minGap;
    if (beat) this.lastBeat = t;
    const a = dt > 0 ? 1 - Math.exp(-dt / this.o.tau) : 0;
    const d = e - this.mean;
    this.mean += a * d;
    this.variance = (1 - a) * (this.variance + a * d * d);
    this.prev = e;
    return beat;
  }
}

/** Pulsation simulée sans son : un temps fort toutes les `period` secondes (passage d'un multiple). */
export function simulatedBeat(prevT: number, t: number, period = 2.4): boolean {
  if (!Number.isFinite(prevT) || !Number.isFinite(t) || !(period > 0) || t <= prevT) return false;
  return Math.floor(t / period) > Math.floor(prevT / period);
}

/** Respiration lente simulée (agrandissement de la forme) quand aucun son ne joue. */
export function breath(t: number, period = 2.4): number {
  if (!Number.isFinite(t)) return 0;
  return 0.012 * Math.sin((t / period) * Math.PI * 2);
}
