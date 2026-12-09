/** Dessin canvas de la grille et de la courbe d'apprentissage. Couleurs et police viennent du thème. */
import type { ThemeColors } from "../_shared/hooks";
import { hungerLimit, type Game } from "./engine";

export type Palette = ThemeColors & { font: string };

function setFont(ctx: CanvasRenderingContext2D, px: number, p: Palette) {
  ctx.font = `${Math.round(px)}px ${p.font}`;
}

/** Grille centrée dans le canvas, barre de faim en dessous, message éventuel au centre. */
export function drawGrid(canvas: HTMLCanvasElement, g: Game, p: Palette, dpr: number, message: string | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  const pad = 10 * dpr;
  const bar = 4 * dpr;
  const cell = Math.max(1, Math.min((W - 2 * pad) / g.w, (H - 2 * pad - 2 * bar) / g.h));
  const gw = cell * g.w;
  const gh = cell * g.h;
  const ox = (W - gw) / 2;
  const oy = (H - gh - 2 * bar) / 2;

  ctx.fillStyle = p.panel;
  ctx.fillRect(ox, oy, gw, gh);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.strokeRect(ox, oy, gw, gh);

  // Pomme
  if (g.food >= 0) {
    const fx = ox + (g.food % g.w) * cell + cell / 2;
    const fy = oy + Math.floor(g.food / g.w) * cell + cell / 2;
    ctx.fillStyle = p.coral;
    ctx.beginPath();
    ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Serpent : la queue s'estompe, la tête est pleine
  const n = g.body.length;
  const inset = Math.max(0.5, cell * 0.08);
  ctx.fillStyle = g.done && g.cause !== "win" ? p.err : p.violet;
  for (let i = n - 1; i >= 0; i--) {
    const c = g.body[i];
    ctx.globalAlpha = i === 0 ? 1 : 0.35 + 0.55 * (1 - i / n);
    ctx.fillRect(ox + (c % g.w) * cell + inset, oy + Math.floor(c / g.w) * cell + inset, cell - 2 * inset, cell - 2 * inset);
  }
  ctx.globalAlpha = 1;

  // Barre de faim (comme starvation_limit dans IASERP)
  const hunger = Math.min(1, g.stepsSinceFood / hungerLimit(g));
  ctx.fillStyle = p.line;
  ctx.fillRect(ox, oy + gh + bar, gw, bar);
  ctx.fillStyle = hunger > 0.75 ? p.err : p.muted;
  ctx.fillRect(ox, oy + gh + bar, gw * hunger, bar);

  if (message) {
    const size = Math.max(12 * dpr, Math.min(18 * dpr, gw / 18));
    setFont(ctx, size, p);
    const lines = message.split("\n");
    const lh = size * 1.4;
    const bw = Math.min(gw - 2 * pad, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 2 * pad);
    const bh = lh * lines.length + pad;
    const cx = ox + gw / 2;
    const cy = oy + gh / 2;
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = p.bg;
    ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, cx, cy - ((lines.length - 1) * lh) / 2 + i * lh, gw - 2 * pad));
  }
}

export type CurveLabels = { title: string; legendRaw: string; empty: string; episode: string };

/** Score par épisode (trait discret) et moyenne glissante (trait accent), échantillonnés à la largeur du canvas. */
export function drawCurve(
  canvas: HTMLCanvasElement,
  scores: readonly number[],
  avgs: readonly number[],
  p: Palette,
  dpr: number,
  labels: CurveLabels,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  const fs = 11 * dpr;
  setFont(ctx, fs, p);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  const left = 28 * dpr;
  const right = 10 * dpr;
  const top = 30 * dpr;
  const bottom = 22 * dpr;
  const pw = W - left - right;
  const ph = H - top - bottom;

  ctx.fillStyle = p.ink;
  ctx.fillText(labels.title, 10 * dpr, 8 * dpr, W - 20 * dpr);
  if (pw <= 10 || ph <= 10) return;

  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, top + ph);
  ctx.lineTo(left + pw, top + ph);
  ctx.stroke();

  const n = scores.length;
  if (n === 0) {
    ctx.fillStyle = p.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labels.empty, left + pw / 2, top + ph / 2, pw - 10 * dpr);
    return;
  }

  let max = 5;
  for (const s of scores) if (s > max) max = s;
  max = Math.ceil(max / 5) * 5;

  // Échantillonnage : au plus un point tous les 2 px CSS
  const buckets = Math.max(1, Math.min(n, Math.floor(pw / (2 * dpr))));
  const raw: number[] = [];
  const avg: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const a = Math.floor((b * n) / buckets);
    const z = Math.max(a + 1, Math.floor(((b + 1) * n) / buckets));
    let sum = 0;
    for (let i = a; i < z; i++) sum += scores[i];
    raw.push(sum / (z - a));
    avg.push(avgs[z - 1]);
  }
  const X = (i: number) => left + (buckets === 1 ? pw : (i / (buckets - 1)) * pw);
  const Y = (v: number) => top + ph - (v / max) * ph;
  const line = (vals: number[]) => {
    ctx.beginPath();
    vals.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    ctx.stroke();
  };

  ctx.strokeStyle = p.muted;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = Math.max(1, dpr);
  line(raw);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = p.violet;
  ctx.lineWidth = 2 * dpr;
  ctx.lineJoin = "round";
  line(avg);

  ctx.fillStyle = p.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(String(max), left - 5 * dpr, top);
  ctx.fillText("0", left - 5 * dpr, top + ph);
  ctx.textBaseline = "top";
  ctx.fillText(`${labels.episode} ${n}`, left + pw, top + ph + 5 * dpr);
  ctx.textAlign = "left";
  ctx.fillText(labels.legendRaw, left, top + ph + 5 * dpr, pw / 2);
}
