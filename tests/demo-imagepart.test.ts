import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  assignTargets,
  fitTransform,
  imageWeights,
  luminance,
  ringTargets,
  sampleTargets,
  sobel,
  type Raster,
} from "@/demos/imagepart/targets";
import {
  MAX_PARTICLES,
  MIN_PARTICLES,
  burst,
  createParticles,
  particleBudget,
  setTargets,
  snapToTargets,
  stepParticles,
} from "@/demos/imagepart/physics";
import { BeatDetector, lowEnergy, simulatedBeat } from "@/demos/imagepart/beats";
import { meta } from "@/demos/imagepart/meta";

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uniform(w: number, h: number, rgba: [number, number, number, number]): Raster {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { w, h, data };
}

const rasterArb = fc
  .record({ w: fc.integer({ min: 1, max: 24 }), h: fc.integer({ min: 1, max: 24 }), seed: fc.integer() })
  .map(({ w, h, seed }): Raster => {
    const rng = mulberry(seed);
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i++) data[i] = Math.floor(rng() * 256);
    return { w, h, data };
  });

describe("imagepart : cibles", () => {
  it("les cibles tombent toujours dans l'image", () => {
    fc.assert(
      fc.property(
        rasterArb,
        fc.double({ min: 0, max: 0.99, noNaN: true }),
        fc.integer({ min: 0, max: 400 }),
        fc.integer(),
        fc.constantFrom<"luma" | "edges">("luma", "edges"),
        (r, th, count, seed, mode) => {
          const pts = sampleTargets(imageWeights(r, mode), r.w, r.h, th, count, mulberry(seed));
          expect(pts.length === 0 || pts.length === count * 2).toBe(true);
          for (let i = 0; i < pts.length; i += 2) {
            expect(pts[i]).toBeGreaterThanOrEqual(0);
            expect(pts[i]).toBeLessThan(r.w);
            expect(pts[i + 1]).toBeGreaterThanOrEqual(0);
            expect(pts[i + 1]).toBeLessThan(r.h);
          }
        },
      ),
    );
  });

  it("les cibles restent dans l'image même si le générateur renvoie 1, NaN ou des valeurs hors bornes", () => {
    const weights = new Float32Array([1, 1, 1, 1]);
    for (const v of [1, 0.9999999999, NaN, -3, 7]) {
      const pts = sampleTargets(weights, 2, 2, 0.5, 10, () => v);
      for (let i = 0; i < pts.length; i += 2) {
        expect(pts[i]).toBeGreaterThanOrEqual(0);
        expect(pts[i]).toBeLessThan(2);
        expect(pts[i + 1]).toBeGreaterThanOrEqual(0);
        expect(pts[i + 1]).toBeLessThan(2);
      }
    }
  });

  it("ne garde que les pixels au-dessus du seuil, et rien si aucun ne passe", () => {
    const r: Raster = { w: 4, h: 1, data: [0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255] };
    const pts = sampleTargets(luminance(r), r.w, r.h, 0.5, 50, mulberry(1));
    for (let i = 0; i < pts.length; i += 2) expect(Math.floor(pts[i])).toBe(1);
    expect(sampleTargets(luminance(r), r.w, r.h, 1, 50, mulberry(1)).length).toBe(0);
  });

  it("Sobel donne 0 sur une image uniforme", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 20 }),
        fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 })),
        (w, h, rgba) => {
          const r = uniform(w, h, rgba);
          for (const out of [sobel(luminance(r), w, h), imageWeights(r, "edges")]) {
            expect(out.length).toBe(w * h);
            expect(out.every((v) => v === 0)).toBe(true);
          }
        },
      ),
    );
  });

  it("Sobel repère un bord vertical et reste dans [0,1]", () => {
    const w = 8;
    const h = 4;
    const values = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 4; x < w; x++) values[y * w + x] = 1;
    const e = sobel(values, w, h);
    expect(e[1 * w + 3]).toBeGreaterThan(0.5);
    expect(e[1 * w + 0]).toBe(0);
    expect(e[1 * w + 7]).toBe(0);
    expect(Math.max(...e)).toBeCloseTo(1, 6);
  });

  it("après assignation, il y a exactement une cible par particule, prise parmi les cibles", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 1, max: 200 }),
        fc.integer(),
        (n, m, seed) => {
          const rng = mulberry(seed);
          const positions = Float32Array.from({ length: n * 2 }, () => rng() * 800 - 100);
          const targets = Float32Array.from({ length: m * 2 }, () => Math.floor(rng() * 50));
          const out = assignTargets(positions, n, targets);
          expect(out.length).toBe(n * 2);
          const known = new Set<string>();
          for (let j = 0; j < m; j++) known.add(`${targets[2 * j]},${targets[2 * j + 1]}`);
          for (let i = 0; i < n; i++) expect(known.has(`${out[2 * i]},${out[2 * i + 1]}`)).toBe(true);
        },
      ),
    );
  });

  it("l'assignation couvre toutes les cibles quand il y en a autant que de particules", () => {
    const rng = mulberry(3);
    const n = 120;
    const positions = Float32Array.from({ length: n * 2 }, () => rng() * 100);
    const targets = Float32Array.from({ length: n * 2 }, (_, k) => k);
    const out = assignTargets(positions, n, targets);
    const used = new Set<number>();
    for (let i = 0; i < n; i++) used.add(out[2 * i]);
    expect(used.size).toBe(n);
  });

  it("anneau de repli et placement « contain » restent dans les bornes", () => {
    const ring = ringTargets(40, 20, 64);
    for (let i = 0; i < ring.length; i += 2) {
      expect(ring[i]).toBeGreaterThanOrEqual(0);
      expect(ring[i]).toBeLessThan(40);
      expect(ring[i + 1]).toBeGreaterThanOrEqual(0);
      expect(ring[i + 1]).toBeLessThan(20);
    }
    const v = fitTransform(300, 100, 800, 500, 0.1);
    expect(v.ox).toBeGreaterThanOrEqual(0);
    expect(v.oy).toBeGreaterThanOrEqual(0);
    expect(v.ox * 2 + 300 * v.scale).toBeCloseTo(800, 6);
  });
});

describe("imagepart : simulation", () => {
  const num = fc.oneof(fc.double(), fc.constantFrom(NaN, Infinity, -Infinity, 0, 1e30));

  it("jamais de NaN, quelles que soient les entrées", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 60 }),
        fc.integer(),
        fc.array(num, { minLength: 1, maxLength: 6 }),
        fc.record({ scale: num, ox: num, oy: num, cx: num, cy: num, swell: num }),
        fc.option(fc.record({ x: num, y: num, radius: num, strength: num })),
        (n, seed, dts, o, pointer) => {
          const rng = mulberry(seed);
          const p = createParticles(n, 400, 300, rng);
          const targets = Float32Array.from({ length: n * 2 }, () => rng() * 50);
          setTargets(p, targets);
          p.x[0] = NaN;
          p.vy[n - 1] = Infinity;
          burst(p, o.cx, o.cy, 500, rng);
          for (const dt of dts) {
            stepParticles(
              p,
              dt,
              {
                view: { scale: o.scale, ox: o.ox, oy: o.oy },
                cx: o.cx,
                cy: o.cy,
                swell: o.swell,
                stiffness: 38,
                damping: 7.5,
                noise: 40,
                pointer,
              },
              rng,
            );
          }
          for (const arr of [p.x, p.y, p.vx, p.vy]) expect(arr.every(Number.isFinite)).toBe(true);
        },
      ),
    );
  });

  it("les particules rejoignent leurs cibles (ressort amorti)", () => {
    const rng = mulberry(9);
    const p = createParticles(50, 500, 500, rng);
    setTargets(p, Float32Array.from({ length: 100 }, (_, k) => (k % 2 ? 20 : 40)));
    const view = { scale: 2, ox: 10, oy: 30 };
    for (let k = 0; k < 600; k++) {
      stepParticles(p, 1 / 60, { view, cx: 0, cy: 0, swell: 0, stiffness: 38, damping: 7.5, noise: 0, pointer: null }, rng);
    }
    for (let i = 0; i < 50; i++) {
      expect(p.x[i]).toBeCloseTo(10 + 40 * 2, 1);
      expect(p.y[i]).toBeCloseTo(30 + 20 * 2, 1);
    }
  });

  it("le pointeur repousse, snap place sur les cibles", () => {
    const rng = mulberry(4);
    const p = createParticles(1, 100, 100, rng);
    setTargets(p, [50, 50]);
    const view = { scale: 1, ox: 0, oy: 0 };
    snapToTargets(p, view);
    expect([p.x[0], p.y[0], p.vx[0]]).toEqual([50, 50, 0]);
    stepParticles(
      p,
      1 / 60,
      { view, cx: 0, cy: 0, swell: 0, stiffness: 38, damping: 7.5, noise: 0, pointer: { x: 45, y: 50, radius: 30, strength: 5000 } },
      rng,
    );
    expect(p.x[0]).toBeGreaterThan(50);
  });

  it("budget de particules borné à [1 500, 6 000]", () => {
    fc.assert(
      fc.property(fc.double(), fc.double(), fc.double(), (w, h, dpr) => {
        const n = particleBudget(w, h, dpr);
        expect(n).toBeGreaterThanOrEqual(MIN_PARTICLES);
        expect(n).toBeLessThanOrEqual(MAX_PARTICLES);
      }),
    );
    expect(particleBudget(320, 200, 1)).toBe(MIN_PARTICLES);
    expect(particleBudget(1200, 750, 2)).toBe(MAX_PARTICLES);
  });
});

describe("imagepart : temps forts", () => {
  it("détecte des impulsions régulières et rien sur un signal constant", () => {
    const d = new BeatDetector();
    let beats = 0;
    for (let k = 0; k < 600; k++) {
      const t = k / 60;
      const phase = t % 0.8;
      const e = 0.1 + (phase < 0.08 ? 0.7 : 0);
      if (d.update(e, t)) beats++;
    }
    expect(beats).toBeGreaterThanOrEqual(10);
    expect(beats).toBeLessThanOrEqual(13);

    const flat = new BeatDetector();
    let flatBeats = 0;
    for (let k = 0; k < 600; k++) if (flat.update(0.4, k / 60)) flatBeats++;
    expect(flatBeats).toBe(0);
  });

  it("respecte l'écart minimal entre deux temps forts et ignore les NaN", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(fc.double(), fc.constant(NaN)), { maxLength: 300 }), (energies) => {
        const d = new BeatDetector({ minGap: 0.2 });
        let last = -Infinity;
        energies.forEach((e, k) => {
          const t = k / 60;
          if (d.update(e, t)) {
            expect(t - last).toBeGreaterThanOrEqual(0.2 - 1e-9);
            last = t;
          }
        });
      }),
    );
  });

  it("énergie des graves dans [0,1] et pulsation simulée périodique", () => {
    expect(lowEnergy(new Uint8Array(1024).fill(255), 48000)).toBe(1);
    expect(lowEnergy(new Uint8Array(0), 48000)).toBe(0);
    let count = 0;
    for (let k = 1; k <= 600; k++) if (simulatedBeat((k - 1) / 60, k / 60, 2.5)) count++;
    expect(count).toBe(4);
  });
});

describe("imagepart : fiche", () => {
  it("est complète et honnête sur l'origine", () => {
    expect(meta.id).toBe("imagepart");
    expect(meta.accent).toBe("coral");
    expect(meta.origin.project).toBe("particuleArt");
    expect(meta.origin.note.fr).toMatch(/MoviePy/);
    expect(meta.origin.note.en).toMatch(/[Nn]o video export/);
    for (const k of ["title", "pitch", "controls"] as const) {
      expect(meta[k].fr.length).toBeGreaterThan(0);
      expect(meta[k].en.length).toBeGreaterThan(0);
    }
  });
});
