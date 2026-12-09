/**
 * Côté DOM : formes dessinées dans un canvas hors écran (avec la police de la page) et lecture
 * locale d'une image (object URL, rien n'est envoyé). Produit des Raster pour targets.ts.
 */

import type { Raster } from "./targets";

export const SHAPES = ["name", "heart", "neurons", "logo"] as const;
export type ShapeId = (typeof SHAPES)[number];

/** Plus grand côté de l'image réduite analysée (assez pour 6 000 cibles, assez petit pour Sobel). */
const IMAGE_MAX_SIDE = 360;

function offscreen(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  return { c, ctx };
}

function pageFont(): string {
  const f = getComputedStyle(document.body).fontFamily;
  return f && f.trim() ? f : "system-ui, sans-serif";
}

function readRaster(ctx: CanvasRenderingContext2D, w: number, h: number): Raster {
  const img = ctx.getImageData(0, 0, w, h);
  return { w, h, data: img.data };
}

/** Dessine une forme générée, blanche sur noir : la luminance donne directement le masque. */
export function renderShape(id: ShapeId): Raster | null {
  const sizes: Record<ShapeId, [number, number]> = {
    name: [520, 170],
    heart: [300, 270],
    neurons: [300, 300],
    logo: [300, 300],
  };
  const [w, h] = sizes[id];
  const { ctx } = offscreen(w, h);
  if (!ctx) return null;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const font = pageFont();

  if (id === "name") {
    let size = 150;
    ctx.font = `800 ${size}px ${font}`;
    const width = ctx.measureText("MAXIME").width;
    if (width > w * 0.94) size = Math.floor((size * w * 0.94) / width);
    ctx.font = `800 ${size}px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MAXIME", w / 2, h / 2 + size * 0.04);
  } else if (id === "heart") {
    ctx.beginPath();
    for (let k = 0; k <= 200; k++) {
      const t = (k / 200) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const px = w / 2 + x * 8.4;
      const py = h / 2 - y * 8.4 - 10;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (id === "neurons") {
    // Cercle de neurones : 10 nœuds sur un anneau, reliés à leurs voisins et à travers le cercle.
    const cx = w / 2;
    const cy = h / 2;
    const r = 112;
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
    });
    ctx.lineWidth = 5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      for (const step of [1, 3]) {
        const [x2, y2] = pts[(i + step) % pts.length];
        ctx.moveTo(x, y);
        ctx.lineTo(x2, y2);
      }
    });
    ctx.stroke();
    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Monogramme : « M » dans un hexagone.
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
      const x = w / 2 + Math.cos(a) * 128;
      const y = h / 2 + Math.sin(a) * 128;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.font = `800 150px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("M", w / 2, h / 2 + 8);
  }
  return readRaster(ctx, w, h);
}

/**
 * Charge une image locale et la réduit (plus grand côté IMAGE_MAX_SIDE). L'object URL est révoquée
 * dès le décodage ; `track` permet à l'appelant de la révoquer s'il est démonté avant.
 */
export function loadImageFile(file: File, track: { urls: Set<string> }): Promise<Raster> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    track.urls.add(url);
    const img = new Image();
    const done = () => {
      img.onload = null;
      img.onerror = null;
      URL.revokeObjectURL(url);
      track.urls.delete(url);
    };
    img.onload = () => {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      done();
      if (!iw || !ih) {
        reject(new Error("empty image"));
        return;
      }
      const k = Math.min(1, IMAGE_MAX_SIDE / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * k));
      const h = Math.max(1, Math.round(ih * k));
      const { ctx } = offscreen(w, h);
      if (!ctx) {
        reject(new Error("no 2d context"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(readRaster(ctx, w, h));
    };
    img.onerror = () => {
      done();
      reject(new Error("unreadable image"));
    };
    img.src = url;
  });
}
