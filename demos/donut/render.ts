/**
 * Rendu Canvas 2D du monde. Toutes les couleurs viennent du thème (readThemeColors) ;
 * les variantes (castes, phéromones) sont obtenues par transparence, jamais codées en dur.
 */
import type { ThemeColors } from "../_shared/hooks";
import type { Channel } from "./pheromones";
import type { Agent, World } from "./sim";

export type View = { scale: number; offX: number; offY: number };

/** Mise à l'échelle uniforme du monde logique dans la surface CSS, centrée. */
export function computeView(cssW: number, cssH: number, worldW: number, worldH: number): View {
  const scale = Math.min(cssW / worldW, cssH / worldH) || 1;
  return { scale, offX: (cssW - worldW * scale) / 2, offY: (cssH - worldH * scale) / 2 };
}

/** Teinte du thème utilisée pour chaque canal (un seul canal est affiché à la fois). */
export function channelColor(ch: Channel, c: ThemeColors): string {
  switch (ch) {
    case "trail":
    case "recruitment":
      return c.green;
    case "home":
      return c.blue;
    case "alarm":
      return c.err;
    case "territory":
    case "sex":
      return c.violet;
    case "aggression":
      return c.coral;
    case "death":
      return c.muted;
  }
}

/** Intensité affichée : saturation douce, les traces faibles restent visibles. */
const SHOW_SCALE: Readonly<Record<Channel, number>> = {
  trail: 2,
  home: 1.5,
  alarm: 2,
  territory: 3,
  recruitment: 0.6,
  aggression: 1.5,
  sex: 1.5,
  death: 1.5,
};

export type DrawOptions = { channel: Channel | null; font: string };

export class Renderer {
  private off: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private image: ImageData | null = null;
  private probe: CanvasRenderingContext2D | null = null;
  private rgbCache = new Map<string, [number, number, number]>();

  /** Convertit n'importe quelle couleur CSS en RGB via un canvas 1×1 (mis en cache). */
  private rgb(color: string): [number, number, number] {
    const hit = this.rgbCache.get(color);
    if (hit) return hit;
    if (!this.probe) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      this.probe = c.getContext("2d", { willReadFrequently: true });
    }
    let out: [number, number, number] = [128, 128, 128];
    if (this.probe) {
      this.probe.clearRect(0, 0, 1, 1);
      this.probe.fillStyle = color;
      this.probe.fillRect(0, 0, 1, 1);
      const d = this.probe.getImageData(0, 0, 1, 1).data;
      out = [d[0], d[1], d[2]];
    }
    this.rgbCache.set(color, out);
    return out;
  }

  dispose(): void {
    this.off = null;
    this.offCtx = null;
    this.image = null;
    this.probe = null;
    this.rgbCache.clear();
  }

  draw(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors, view: View, dpr: number, opts: DrawOptions): void {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, cw, ch);
    const s = view.scale * dpr;
    ctx.setTransform(s, 0, 0, s, view.offX * dpr, view.offY * dpr);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w.width, w.height);
    ctx.clip();
    if (opts.channel) this.drawPheromones(ctx, w, c, opts.channel);
    this.drawTerrain(ctx, w, c);
    this.drawFood(ctx, w, c);
    this.drawNests(ctx, w, c, opts.font);
    this.drawAgents(ctx, w, c);
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 1 / view.scale;
    ctx.strokeRect(0, 0, w.width, w.height);
  }

  private drawPheromones(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors, channel: Channel): void {
    const { cols, rows } = w.pher;
    if (!this.off || this.off.width !== cols || this.off.height !== rows) {
      this.off = document.createElement("canvas");
      this.off.width = cols;
      this.off.height = rows;
      this.offCtx = this.off.getContext("2d");
      this.image = this.offCtx ? this.offCtx.createImageData(cols, rows) : null;
    }
    if (!this.offCtx || !this.image) return;
    const [r, g, b] = this.rgb(channelColor(channel, c));
    const vals = w.pher.values(channel);
    const data = this.image.data;
    const k = 1 / SHOW_SCALE[channel];
    for (let i = 0; i < vals.length; i++) {
      const a = Math.min(1, Math.sqrt(vals[i] * k));
      const p = i * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = a * 150;
    }
    this.offCtx.putImageData(this.image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.off, 0, 0, cols * w.pher.cellSize, rows * w.pher.cellSize);
  }

  private drawTerrain(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors): void {
    for (const t of w.terrain) {
      ctx.beginPath();
      if (t.kind === "rock") {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = c.line;
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      } else if (t.kind === "brush") {
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = c.green;
        ctx.ellipse(t.x, t.y, t.radius * 1.1, t.radius * 0.7, 0, 0, Math.PI * 2);
      } else if (t.kind === "water") {
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = c.blue;
        ctx.ellipse(t.x, t.y, t.radius * 1.2, t.radius * 0.8, 0.2, 0, Math.PI * 2);
      } else {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = c.muted;
        ctx.arc(t.x, t.y, t.radius * 0.8, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawFood(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors): void {
    ctx.fillStyle = c.ink;
    for (const f of w.foods) {
      const full = 1 - f.load / f.maxMass;
      ctx.globalAlpha = 0.25 + 0.5 * full;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.radius * 1.1 * (0.5 + 0.5 * full), f.radius * 0.8 * (0.5 + 0.5 * full), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawNests(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors, font: string): void {
    for (const n of [w.nestA, w.nestM]) {
      const col = n.species === "ant" ? c.green : c.coral;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = col;
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2;
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.ink;
      ctx.font = `600 11px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(Math.floor(n.stock)), n.x, n.y);
    }
  }

  private drawAgents(ctx: CanvasRenderingContext2D, w: World, c: ThemeColors): void {
    const pass = (filter: (a: Agent) => boolean, color: string, alpha: number, grow = 1) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const a of w.agents) {
        if (a.health <= 0 || !filter(a)) continue;
        const r = a.radius * grow;
        ctx.moveTo(a.x + r, a.y);
        ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    // Halo de la reine, puis castes : ouvrières, soldates (plus opaques), mites femelles / mâles.
    pass((a) => a.caste === "queen", c.green, 0.25, 2);
    pass((a) => a.caste === "worker" || a.caste === "queen", c.green, 0.95);
    pass((a) => a.caste === "soldier", c.green, 1);
    pass((a) => a.caste === "female", c.coral, 0.95);
    pass((a) => a.caste === "male", c.coral, 0.65);

    // Anneau des soldates, cargaison, blessures, repos.
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (const a of w.agents) {
      if (a.caste !== "soldier" || a.health <= 0) continue;
      ctx.moveTo(a.x + a.radius + 1.2, a.y);
      ctx.arc(a.x, a.y, a.radius + 1.2, 0, Math.PI * 2);
    }
    ctx.stroke();

    ctx.fillStyle = c.ink;
    for (const a of w.agents) if (a.carrying !== null && a.health > 0) ctx.fillRect(a.x - 1.5, a.y - a.radius - 4, 3, 3);

    ctx.globalAlpha = 1;
    for (const a of w.agents) {
      if (a.health <= 0 || a.health >= a.maxHealth) continue;
      ctx.fillStyle = c.line;
      ctx.fillRect(a.x - 6, a.y - a.radius - 5, 12, 2);
      ctx.fillStyle = c.err;
      ctx.fillRect(a.x - 6, a.y - a.radius - 5, 12 * (a.health / a.maxHealth), 2);
    }
    ctx.globalAlpha = 1;
  }
}
