/** Dessin de l'échiquier sur canvas, avec des couleurs dérivées des tokens du thème. */
import { readThemeColors, type ThemeColors } from "../_shared/hooks";
import { colOf, rowOf, sqName, type Move } from "./rules";

type RGBA = [number, number, number, number];

export type Palette = ThemeColors & {
  lightSq: string;
  darkSq: string;
  pieceHi: string; // remplissage des pièces blanches (la plus claire des deux encres)
  pieceLo: string; // remplissage des pièces noires
};

export type Geometry = { ox: number; oy: number; cell: number; flipped: boolean };

export type Scene = {
  board: Int8Array;
  flipped: boolean;
  lastMove: Move | null;
  selected: number | null;
  targets: { to: number; capture: boolean }[];
  checkSq: number | null;
  cursor: number | null;
  anim: { move: Move; t: number } | null; // t ∈ [0, 1]
  banner: string | null;
};

function parse(ctx: CanvasRenderingContext2D, css: string): RGBA {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3] / 255];
}

const lum = ([r, g, b]: RGBA) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const css = ([r, g, b]: RGBA) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
const mix = (a: RGBA, b: RGBA, k: number): RGBA => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
  1,
];

/** Lit le thème actif : cases = mélanges fond/encre, pièces = encre et fond (donc lisibles clair comme sombre). */
export function makePalette(): Palette {
  const theme = readThemeColors();
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ...theme, lightSq: theme.panel, darkSq: theme.line, pieceHi: theme.ink, pieceLo: theme.bg };
  const bg = parse(ctx, theme.bg);
  const ink = parse(ctx, theme.ink);
  const a = mix(bg, ink, 0.1);
  const b = mix(bg, ink, 0.27);
  const [lightSq, darkSq] = lum(a) >= lum(b) ? [a, b] : [b, a];
  const [hi, lo] = lum(ink) >= lum(bg) ? [ink, bg] : [bg, ink];
  return { ...theme, lightSq: css(lightSq), darkSq: css(darkSq), pieceHi: css(hi), pieceLo: css(lo) };
}

/** Carré de l'échiquier centré dans le canvas. */
export function geometry(w: number, h: number, flipped: boolean): Geometry {
  const size = Math.max(8, Math.min(w, h));
  return { ox: (w - size) / 2, oy: (h - size) / 2, cell: size / 8, flipped };
}

/** Case (index 0 = a8) → coin haut-gauche en pixels CSS. */
function cellXY(g: Geometry, sq: number): [number, number] {
  let r = rowOf(sq);
  let c = colOf(sq);
  if (g.flipped) {
    r = 7 - r;
    c = 7 - c;
  }
  return [g.ox + c * g.cell, g.oy + r * g.cell];
}

export function squareAt(g: Geometry, x: number, y: number): number | null {
  const c = Math.floor((x - g.ox) / g.cell);
  const r = Math.floor((y - g.oy) / g.cell);
  if (r < 0 || r > 7 || c < 0 || c > 7) return null;
  return g.flipped ? (7 - r) * 8 + (7 - c) : r * 8 + c;
}

// Pièces pleines (U+265A…U+265F) + sélecteur de variante texte (évite le pion en emoji).
const GLYPH = ["", "♟︎", "♞︎", "♝︎", "♜︎", "♛︎", "♚︎"];
const FONT = `"Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", "Apple Symbols", "DejaVu Sans", serif`;

function drawPiece(ctx: CanvasRenderingContext2D, p: Palette, piece: number, x: number, y: number, cell: number) {
  const white = piece > 0;
  ctx.font = `${Math.round(cell * 0.78)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1.5, cell * 0.06);
  ctx.strokeStyle = white ? p.pieceLo : p.pieceHi;
  const cx = x + cell / 2;
  const cy = y + cell * 0.54;
  const g = GLYPH[Math.abs(piece)];
  ctx.strokeText(g, cx, cy);
  ctx.fillStyle = white ? p.pieceHi : p.pieceLo;
  ctx.fillText(g, cx, cy);
}

export function drawBoard(canvas: HTMLCanvasElement, p: Palette, s: Scene): Geometry {
  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const g = geometry(w, h, s.flipped);
  if (!ctx || w === 0) return g;
  const dpr = canvas.width / w;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);
  const { cell } = g;

  for (let sq = 0; sq < 64; sq++) {
    const [x, y] = cellXY(g, sq);
    ctx.fillStyle = (rowOf(sq) + colOf(sq)) % 2 === 0 ? p.lightSq : p.darkSq;
    ctx.fillRect(x, y, cell, cell);
  }

  const tint = (sq: number, color: string, alpha: number) => {
    const [x, y] = cellXY(g, sq);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, cell, cell);
    ctx.globalAlpha = 1;
  };
  if (s.lastMove) {
    tint(s.lastMove.from, p.blue, 0.22);
    tint(s.lastMove.to, p.blue, 0.32);
  }
  if (s.checkSq !== null) tint(s.checkSq, p.err, 0.45);
  if (s.selected !== null) tint(s.selected, p.blue, 0.5);

  // Coordonnées sur le bord.
  ctx.font = `${Math.max(8, Math.round(cell * 0.16))}px ui-monospace, monospace`;
  ctx.fillStyle = p.muted;
  for (let i = 0; i < 8; i++) {
    const fileSq = (s.flipped ? 0 : 7) * 8 + (s.flipped ? 7 - i : i); // rangée du bas à l'écran
    const [fx, fy] = cellXY(g, fileSq);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(sqName(fileSq)[0], fx + cell - 3, fy + cell - 2);
    const rankSq = (s.flipped ? 7 - i : i) * 8 + (s.flipped ? 7 : 0); // colonne de gauche à l'écran
    const [rx, ry] = cellXY(g, rankSq);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(sqName(rankSq)[1], rx + 3, ry + 2);
  }

  const animTo = s.anim ? s.anim.move.to : -1;
  for (let sq = 0; sq < 64; sq++) {
    const piece = s.board[sq];
    if (piece === 0 || sq === animTo) continue;
    const [x, y] = cellXY(g, sq);
    drawPiece(ctx, p, piece, x, y, cell);
  }

  // Coups possibles : point au centre, anneau si capture.
  ctx.fillStyle = p.blue;
  ctx.strokeStyle = p.blue;
  for (const t of s.targets) {
    const [x, y] = cellXY(g, t.to);
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    if (t.capture) {
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.arc(x + cell / 2, y + cell / 2, cell * 0.44, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.arc(x + cell / 2, y + cell / 2, cell * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (s.anim) {
    const { move, t } = s.anim;
    const [x0, y0] = cellXY(g, move.from);
    const [x1, y1] = cellXY(g, move.to);
    const e = 1 - (1 - t) * (1 - t);
    const piece = s.board[move.to] || move.piece;
    drawPiece(ctx, p, piece, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, cell);
  }

  if (s.cursor !== null) {
    const [x, y] = cellXY(g, s.cursor);
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = p.ink;
    ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
    ctx.setLineDash([]);
  }

  if (s.banner) {
    const bh = cell * 0.9;
    const by = g.oy + cell * 4 - bh / 2;
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = p.bg;
    ctx.fillRect(g.ox, by, cell * 8, bh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.ink;
    ctx.font = `600 ${Math.max(12, Math.round(cell * 0.3))}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.banner, g.ox + cell * 4, by + bh / 2, cell * 7.6);
  }
  return g;
}

