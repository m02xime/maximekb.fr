/**
 * Petit perceptron multicouche, écrit à la main : tanh dans les couches cachées,
 * sigmoïde en sortie, entropie croisée binaire, optimiseur Adam.
 * C'est lui qui apprend en direct dans le fond du thème Neural. Pur, testable sans DOM.
 */

export type Sample = { x: number; y: number; label: 0 | 1 };

export type Mlp = {
  sizes: readonly number[];
  /** W[l][o * entrées + i] : poids de la couche l (entre les couches l et l + 1). */
  W: Float64Array[];
  b: Float64Array[];
  /** Moments d'Adam. */
  mW: Float64Array[];
  vW: Float64Array[];
  mb: Float64Array[];
  vb: Float64Array[];
  t: number;
};

export function createMlp(sizes: readonly number[], rand: () => number): Mlp {
  const W: Float64Array[] = [];
  const b: Float64Array[] = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const nin = sizes[l]!;
    const nout = sizes[l + 1]!;
    const limit = Math.sqrt(6 / (nin + nout)); // initialisation de Glorot
    W.push(Float64Array.from({ length: nin * nout }, () => (rand() * 2 - 1) * limit));
    b.push(new Float64Array(nout));
  }
  const zeros = (a: Float64Array[]) => a.map((x) => new Float64Array(x.length));
  return { sizes, W, b, mW: zeros(W), vW: zeros(W), mb: zeros(b), vb: zeros(b), t: 0 };
}

/** Activations de chaque couche, entrée comprise. La dernière contient la probabilité de la classe 1. */
export function forward(net: Mlp, input: readonly number[]): Float64Array[] {
  const acts = [Float64Array.from(input)];
  const last = net.sizes.length - 2;
  for (let l = 0; l <= last; l++) {
    const prev = acts[l]!;
    const nin = net.sizes[l]!;
    const nout = net.sizes[l + 1]!;
    const W = net.W[l]!;
    const out = new Float64Array(nout);
    for (let o = 0; o < nout; o++) {
      let z = net.b[l]![o]!;
      for (let i = 0; i < nin; i++) z += W[o * nin + i]! * prev[i]!;
      out[o] = l === last ? 1 / (1 + Math.exp(-z)) : Math.tanh(z);
    }
    acts.push(out);
  }
  return acts;
}

export function predict(net: Mlp, x: number, y: number): number {
  return forward(net, [x, y]).at(-1)![0]!;
}

/** Une étape de descente de gradient (Adam) sur un mini-lot. Renvoie la perte moyenne avant la mise à jour. */
export function trainStep(net: Mlp, batch: readonly Sample[], lr = 0.02): number {
  if (batch.length === 0) return 0;
  const L = net.sizes.length - 1;
  const gW = net.W.map((w) => new Float64Array(w.length));
  const gb = net.b.map((b) => new Float64Array(b.length));
  let loss = 0;

  for (const s of batch) {
    const acts = forward(net, [s.x, s.y]);
    const p = acts[L]![0]!;
    const eps = 1e-9;
    loss -= s.label * Math.log(p + eps) + (1 - s.label) * Math.log(1 - p + eps);
    // sigmoïde + entropie croisée : le gradient en sortie se réduit à p − y
    let delta = Float64Array.of(p - s.label);
    for (let l = L - 1; l >= 0; l--) {
      const nin = net.sizes[l]!;
      const nout = net.sizes[l + 1]!;
      const prev = acts[l]!;
      const W = net.W[l]!;
      for (let o = 0; o < nout; o++) {
        gb[l]![o]! += delta[o]!;
        for (let i = 0; i < nin; i++) gW[l]![o * nin + i]! += delta[o]! * prev[i]!;
      }
      if (l > 0) {
        const next = new Float64Array(nin);
        for (let i = 0; i < nin; i++) {
          let sum = 0;
          for (let o = 0; o < nout; o++) sum += W[o * nin + i]! * delta[o]!;
          next[i] = sum * (1 - prev[i]! * prev[i]!); // dérivée de tanh
        }
        delta = next;
      }
    }
  }

  net.t++;
  const b1 = 0.9;
  const b2 = 0.999;
  const c1 = 1 - b1 ** net.t;
  const c2 = 1 - b2 ** net.t;
  const n = batch.length;
  const adam = (p: Float64Array, g: Float64Array, m: Float64Array, v: Float64Array) => {
    for (let k = 0; k < p.length; k++) {
      const gk = g[k]! / n;
      m[k] = b1 * m[k]! + (1 - b1) * gk;
      v[k] = b2 * v[k]! + (1 - b2) * gk * gk;
      p[k]! -= (lr * (m[k]! / c1)) / (Math.sqrt(v[k]! / c2) + 1e-8);
    }
  };
  for (let l = 0; l < L; l++) {
    adam(net.W[l]!, gW[l]!, net.mW[l]!, net.vW[l]!);
    adam(net.b[l]!, gb[l]!, net.mb[l]!, net.vb[l]!);
  }
  return loss / n;
}

/** Jeu de départ : un « ou exclusif » en quatre nuages, le classique qu'un neurone seul ne sait pas séparer. */
export function xorData(rand: () => number, perBlob = 10): Sample[] {
  const out: Sample[] = [];
  for (const cx of [-0.6, 0.6])
    for (const cy of [-0.55, 0.55])
      for (let k = 0; k < perBlob; k++)
        out.push({
          x: cx + (rand() - 0.5) * 0.36,
          y: cy + (rand() - 0.5) * 0.36,
          label: cx * cy > 0 ? 1 : 0,
        });
  return out;
}
