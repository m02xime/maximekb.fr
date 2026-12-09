/**
 * Grille de phéromones à 8 canaux (stigmergie) : dépôt local, diffusion 8-voisins, évaporation
 * exponentielle propre à chaque canal. Module pur, sans DOM.
 */
export const CHANNELS = ["trail", "home", "alarm", "territory", "recruitment", "aggression", "sex", "death"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Persistance par pas (1 - évaporation), reprise telle quelle du modèle d'origine. */
export const DECAY: Readonly<Record<Channel, number>> = {
  trail: 0.988,
  home: 0.992,
  alarm: 0.975,
  territory: 0.995,
  recruitment: 0.98,
  aggression: 0.97,
  sex: 0.985,
  death: 0.965,
};

/** Saturation d'une cellule. */
export const PHEROMONE_MAX = 8;
/** Part d'une cellule qui diffuse vers ses voisines à chaque pas. */
const DIFFUSION = 0.22;
/** Poids relatifs orthogonal / diagonal de l'original (0,22 et 0,06), normalisés pour conserver la masse. */
const W_ORTHO = 0.22 / 1.12;
const W_DIAG = 0.06 / 1.12;
/** En dessous, la cellule s'évapore complètement (comme l'original). */
const FLOOR = 0.001;

const INDEX: Readonly<Record<Channel, number>> = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<Channel, number>;

export type Dir = { x: number; y: number };

const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export class PheromoneGrid {
  readonly cols: number;
  readonly rows: number;
  private cur: Float32Array[];
  private nxt: Float32Array[];

  constructor(
    readonly width: number,
    readonly height: number,
    readonly cellSize: number,
  ) {
    this.cols = Math.max(1, Math.ceil(width / cellSize));
    this.rows = Math.max(1, Math.ceil(height / cellSize));
    const n = this.cols * this.rows;
    this.cur = CHANNELS.map(() => new Float32Array(n));
    this.nxt = CHANNELS.map(() => new Float32Array(n));
  }

  private cell(x: number, y: number): number {
    const gx = Math.floor(x / this.cellSize);
    const gy = Math.floor(y / this.cellSize);
    if (!(gx >= 0 && gy >= 0 && gx < this.cols && gy < this.rows)) return -1;
    return gx + gy * this.cols;
  }

  deposit(channel: Channel, x: number, y: number, amount: number): void {
    if (!(amount > 0)) return;
    const i = this.cell(x, y);
    if (i < 0) return;
    const g = this.cur[INDEX[channel]];
    g[i] = Math.min(g[i] + amount, PHEROMONE_MAX);
  }

  sample(channel: Channel, x: number, y: number): number {
    const i = this.cell(x, y);
    return i < 0 ? 0 : this.cur[INDEX[channel]][i];
  }

  /** Direction (unitaire) vers la voisine la plus chargée, ou null sous le seuil de détection. */
  direction(channel: Channel, x: number, y: number): Dir | null {
    const gx = Math.floor(x / this.cellSize);
    const gy = Math.floor(y / this.cellSize);
    const g = this.cur[INDEX[channel]];
    let best = 0;
    let bx = 0;
    let by = 0;
    for (const [dx, dy] of NEIGHBOURS) {
      const sx = gx + dx;
      const sy = gy + dy;
      if (sx < 0 || sy < 0 || sx >= this.cols || sy >= this.rows) continue;
      const v = g[sx + sy * this.cols];
      if (v > best) {
        best = v;
        bx = dx;
        by = dy;
      }
    }
    if (best <= 0.02) return null;
    const l = Math.hypot(bx, by);
    return { x: bx / l, y: by / l };
  }

  /** Valeurs brutes d'un canal (lecture seule, pour le rendu et les tests). */
  values(channel: Channel): Float32Array {
    return this.cur[INDEX[channel]];
  }

  /** Un pas : évaporation puis diffusion, pour les 8 canaux. Pas de perte aux bords. */
  step(): void {
    for (let c = 0; c < CHANNELS.length; c++) {
      this.diffuse(this.cur[c], this.nxt[c], DECAY[CHANNELS[c]]);
      const tmp = this.cur[c];
      this.cur[c] = this.nxt[c];
      this.nxt[c] = tmp;
    }
  }

  private diffuse(src: Float32Array, dst: Float32Array, decay: number): void {
    const { cols, rows } = this;
    dst.fill(0);
    const ko = DIFFUSION * W_ORTHO;
    const kd = DIFFUSION * W_DIAG;
    for (let y = 0; y < rows; y++) {
      const edgeRow = y === 0 || y === rows - 1;
      for (let x = 0; x < cols; x++) {
        const i = x + y * cols;
        const base = src[i] * decay;
        if (base <= FLOOR) continue;
        const o = base * ko;
        const d = base * kd;
        if (!edgeRow && x > 0 && x < cols - 1) {
          // Cellule intérieure : chemin rapide sans test de bord.
          dst[i] += base - base * DIFFUSION;
          dst[i - 1] += o;
          dst[i + 1] += o;
          dst[i - cols] += o;
          dst[i + cols] += o;
          dst[i - cols - 1] += d;
          dst[i - cols + 1] += d;
          dst[i + cols - 1] += d;
          dst[i + cols + 1] += d;
          continue;
        }
        const left = x > 0;
        const right = x < cols - 1;
        const top = y > 0;
        const bottom = y < rows - 1;
        let keep = base - base * DIFFUSION;
        if (left) dst[i - 1] += o; else keep += o;
        if (right) dst[i + 1] += o; else keep += o;
        if (top) dst[i - cols] += o; else keep += o;
        if (bottom) dst[i + cols] += o; else keep += o;
        if (left && top) dst[i - cols - 1] += d; else keep += d;
        if (right && top) dst[i - cols + 1] += d; else keep += d;
        if (left && bottom) dst[i + cols - 1] += d; else keep += d;
        if (right && bottom) dst[i + cols + 1] += d; else keep += d;
        dst[i] += keep;
      }
    }
  }
}
