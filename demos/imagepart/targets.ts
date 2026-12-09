/**
 * Pixels → points cibles, sans DOM : luminance, filtre de Sobel, masque par seuil, échantillonnage.
 * Équivalent navigateur de _sample_field_from_image (shapes.py de particuleArt) : l'original
 * gardait les pixels opaques ou les contours (FIND_EDGES de Pillow) puis tirait 4 000 points au hasard.
 */

/** Image RGBA brute, comme ImageData (data.length = w * h * 4). */
export type Raster = { w: number; h: number; data: ArrayLike<number> };

export type SampleMode = "luma" | "edges";

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0); // NaN → 0

/**
 * Poids de chaque pixel dans [0,1] : luminance multipliée par l'opacité.
 * Si `invert`, c'est la noirceur qui compte (dessin sombre sur fond clair).
 */
export function luminance(r: Raster, invert = false): Float32Array {
  const n = Math.max(0, Math.floor(r.w) * Math.floor(r.h));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const l = clamp01((0.299 * r.data[o] + 0.587 * r.data[o + 1] + 0.114 * r.data[o + 2]) / 255);
    const a = clamp01(r.data[o + 3] / 255);
    out[i] = (invert ? 1 - l : l) * a;
  }
  return out;
}

/** Moyenne de luminance des pixels opaques : sert à deviner si le sujet est clair ou sombre. */
export function meanLuma(r: Raster): number {
  const n = Math.max(0, Math.floor(r.w) * Math.floor(r.h));
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = clamp01(r.data[o + 3] / 255);
    sum += a * clamp01((0.299 * r.data[o] + 0.587 * r.data[o + 1] + 0.114 * r.data[o + 2]) / 255);
    weight += a;
  }
  return weight > 0 ? sum / weight : 0;
}

/** true si l'image a de vraies zones transparentes (logo détouré) : on garde alors la forme opaque. */
export function hasTransparency(r: Raster): boolean {
  const n = Math.max(0, Math.floor(r.w) * Math.floor(r.h));
  let transparent = 0;
  for (let i = 0; i < n; i++) if (r.data[i * 4 + 3] < 128) transparent++;
  return transparent > n * 0.02;
}

/**
 * Magnitude du gradient de Sobel, normalisée par son maximum (résultat dans [0,1]).
 * Les bords sont répétés (clamp). Une image uniforme donne 0 partout.
 */
export function sobel(values: ArrayLike<number>, w: number, h: number): Float32Array {
  const W = Math.max(0, Math.floor(w));
  const H = Math.max(0, Math.floor(h));
  const out = new Float32Array(W * H);
  if (W === 0 || H === 0) return out;
  const at = (x: number, y: number) => {
    const v = values[(y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)];
    return Number.isFinite(v) ? v : 0;
  };
  let max = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const gx = tr + 2 * r + br - tl - 2 * l - bl;
      const gy = bl + 2 * b + br - tl - 2 * t - tr;
      const m = Math.hypot(gx, gy);
      out[y * W + x] = m;
      if (m > max) max = m;
    }
  }
  if (max > 1e-9) for (let i = 0; i < out.length; i++) out[i] /= max;
  else out.fill(0);
  return out;
}

/** Poids prêts à échantillonner pour une image et un mode. */
export function weightsOf(r: Raster, mode: SampleMode, invert: boolean): Float32Array {
  const l = luminance(r, invert);
  return mode === "edges" ? sobel(l, r.w, r.h) : l;
}

/**
 * Poids d'une image chargée par l'utilisateur. Image détourée (transparente) : l'opacité fait la forme.
 * Sinon : luminance, inversée si l'image est surtout claire (sujet sombre sur fond clair).
 */
export function imageWeights(r: Raster, mode: SampleMode): Float32Array {
  let base: Float32Array;
  if (hasTransparency(r)) {
    const n = Math.max(0, Math.floor(r.w) * Math.floor(r.h));
    base = new Float32Array(n);
    for (let i = 0; i < n; i++) base[i] = clamp01(r.data[i * 4 + 3] / 255);
  } else base = luminance(r, meanLuma(r) > 0.5);
  return mode === "edges" ? sobel(base, r.w, r.h) : base;
}

/**
 * Tire `count` points parmi les pixels dont le poids dépasse `threshold` (tirage avec remise,
 * position aléatoire dans le pixel). Renvoie [x0, y0, x1, y1, …] en coordonnées image,
 * toujours dans [0, w) × [0, h). Tableau vide si aucun pixel ne passe le seuil.
 */
export function sampleTargets(
  weights: ArrayLike<number>,
  w: number,
  h: number,
  threshold: number,
  count: number,
  rng: () => number,
): Float32Array {
  const W = Math.max(0, Math.floor(w));
  const H = Math.max(0, Math.floor(h));
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const th = Number.isFinite(threshold) ? threshold : 0.5;
  const candidates: number[] = [];
  for (let i = 0; i < W * H; i++) {
    const v = weights[i];
    if (Number.isFinite(v) && v > th) candidates.push(i);
  }
  if (candidates.length === 0 || n === 0) return new Float32Array(0);
  const out = new Float32Array(n * 2);
  const unit = () => {
    const v = rng();
    return Number.isFinite(v) ? Math.min(Math.max(v, 0), 0.999) : 0.5;
  };
  for (let k = 0; k < n; k++) {
    const idx = candidates[Math.floor(unit() * candidates.length)];
    const px = idx % W;
    const py = (idx - px) / W;
    // Le stockage en float32 peut arrondir vers le haut : on retombe alors sur le coin du pixel.
    const x = Math.fround(px + unit());
    const y = Math.fround(py + unit());
    out[2 * k] = x < W ? x : px;
    out[2 * k + 1] = y < H ? y : py;
  }
  return out;
}

/** Repli quand le seuil ne laisse rien passer : un anneau au centre de l'image. */
export function ringTargets(w: number, h: number, count: number): Float32Array {
  const n = Math.max(0, Math.floor(count));
  const out = new Float32Array(n * 2);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.3;
  for (let k = 0; k < n; k++) {
    const a = (k / Math.max(n, 1)) * Math.PI * 2;
    out[2 * k] = cx + Math.cos(a) * r;
    out[2 * k + 1] = cy + Math.sin(a) * r;
  }
  return out;
}

/** Centre de gravité d'une liste de points [x, y, …] (centre (0,0) si vide). */
export function centroid(points: ArrayLike<number>, n = Math.floor(points.length / 2)): [number, number] {
  let sx = 0;
  let sy = 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const x = points[2 * i];
    const y = points[2 * i + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    sx += x;
    sy += y;
    k++;
  }
  return k > 0 ? [sx / k, sy / k] : [0, 0];
}

/**
 * Attribue une cible à chacune des `n` particules (positions [x, y, …] dans n'importe quel repère).
 * Particules et cibles sont triées par angle autour de leur centre puis appariées par rang :
 * chaque particule rejoint une cible « du même côté », d'où une transition fluide entre deux formes.
 * Renvoie exactement n cibles [x, y, …] prises dans `targets` (ou (0,0) si `targets` est vide).
 */
export function assignTargets(positions: ArrayLike<number>, n: number, targets: ArrayLike<number>): Float32Array {
  const N = Math.max(0, Math.floor(n));
  const out = new Float32Array(N * 2);
  const m = Math.floor(targets.length / 2);
  if (N === 0 || m === 0) return out;
  const [pcx, pcy] = centroid(positions, N);
  const [tcx, tcy] = centroid(targets, m);
  const angle = (x: number, y: number, cx: number, cy: number) => {
    const a = Math.atan2(y - cy, x - cx);
    return Number.isFinite(a) ? a : 0;
  };
  const pKey = new Float64Array(N);
  for (let i = 0; i < N; i++) pKey[i] = angle(positions[2 * i], positions[2 * i + 1], pcx, pcy);
  const tKey = new Float64Array(m);
  for (let j = 0; j < m; j++) tKey[j] = angle(targets[2 * j], targets[2 * j + 1], tcx, tcy);
  const pOrder = Array.from({ length: N }, (_, i) => i).sort((a, b) => pKey[a] - pKey[b]);
  const tOrder = Array.from({ length: m }, (_, j) => j).sort((a, b) => tKey[a] - tKey[b]);
  for (let rank = 0; rank < N; rank++) {
    const i = pOrder[rank];
    const j = tOrder[Math.min(m - 1, Math.floor((rank * m) / N))];
    out[2 * i] = targets[2 * j];
    out[2 * i + 1] = targets[2 * j + 1];
  }
  return out;
}

/** Placement « contain » d'une image w×h dans une zone W×H avec une marge (fraction). */
export function fitTransform(w: number, h: number, W: number, H: number, margin = 0.08) {
  const sw = Math.max(1, w);
  const sh = Math.max(1, h);
  const k = 1 - 2 * Math.min(Math.max(margin, 0), 0.45);
  const raw = Math.min((Math.max(W, 1) * k) / sw, (Math.max(H, 1) * k) / sh);
  const scale = Number.isFinite(raw) && raw > 0 ? raw : 1;
  return { scale, ox: (W - sw * scale) / 2, oy: (H - sh * scale) / 2 };
}
