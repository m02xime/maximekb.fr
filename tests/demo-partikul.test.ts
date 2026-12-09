import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  BandNormalizer,
  BAND_KEYS,
  DropDetector,
  barSeconds,
  computeRawBands,
  energyOf,
  simulateBands,
  SONG,
  type Bands,
} from "@/demos/partikul/analysis";
import { Director, MOOD_MODES, moodOf } from "@/demos/partikul/director";
import { MODE_COUNT, MODES, createParticles, particleBudget, stepParticles } from "@/demos/partikul/motion";
import { meta } from "@/demos/partikul/meta";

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

const inUnit = (b: Bands) => BAND_KEYS.every((k) => b[k] >= 0 && b[k] <= 1);
const anyNumber = fc.oneof(fc.double(), fc.integer({ min: -1000, max: 1000 }));

describe("partikul : bandes", () => {
  it("les bandes brutes restent dans [0,1] pour tout spectre", () => {
    fc.assert(
      fc.property(fc.array(anyNumber, { maxLength: 2048 }), anyNumber, (spectrum, rate) => {
        expect(inUnit(computeRawBands(spectrum, rate))).toBe(true);
      }),
    );
  });

  it("la normalisation reste dans [0,1] sur toute séquence", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ sub: anyNumber, bass: anyNumber, mid: anyNumber, air: anyNumber, dt: anyNumber }), { maxLength: 200 }),
        (frames) => {
          const n = new BandNormalizer();
          for (const f of frames) expect(inUnit(n.update(f, f.dt))).toBe(true);
        },
      ),
    );
  });

  it("un spectre plein sur les graves donne des basses fortes et des aigus nuls", () => {
    const spectrum = new Array(1024).fill(0);
    for (let i = 0; i < 12; i++) spectrum[i] = 255; // ~0–260 Hz à 44,1 kHz
    const b = computeRawBands(spectrum, 44100);
    expect(b.sub).toBeGreaterThan(0.9);
    expect(b.bass).toBeGreaterThan(0.9);
    expect(b.air).toBe(0);
  });

  it("le signal simulé et l'énergie restent dans [0,1]", () => {
    fc.assert(
      fc.property(anyNumber, (t) => {
        const b = simulateBands(t);
        expect(inUnit(b)).toBe(true);
        const e = energyOf(b);
        expect(e >= 0 && e <= 1).toBe(true);
      }),
    );
  });
});

describe("partikul : détecteur de drop", () => {
  it("ne déclenche jamais deux drops dans la période réfractaire", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 0.2, noNaN: true })), {
          maxLength: 600,
        }),
        fc.double({ min: 0.1, max: 5, noNaN: true }),
        (frames, refractory) => {
          const d = new DropDetector({ refractory, warmup: 0 });
          let t = 0;
          let last = -Infinity;
          for (const [e, dt] of frames) {
            t += dt;
            if (d.update(e, t)) {
              expect(t - last).toBeGreaterThanOrEqual(refractory);
              last = t;
            }
          }
        },
      ),
    );
  });

  it("repère le drop du morceau simulé, une fois par cycle, et pas pendant le groove", () => {
    const d = new DropDetector();
    const drops: number[] = [];
    const dt = 1 / 60;
    for (let t = 0; t < 100; t += dt) if (d.update(energyOf(simulateBands(t)), t)) drops.push(t);
    const cycle = SONG.barsPerCycle * barSeconds();
    const first = (SONG.barsPerCycle - SONG.startBar) * barSeconds();
    const expected = [first, first + cycle, first + 2 * cycle];
    expect(drops.length).toBe(expected.length);
    drops.forEach((t, i) => expect(Math.abs(t - expected[i])).toBeLessThan(0.6));
  });
});

describe("partikul : directeur", () => {
  it("respecte le temps minimal, change de mode quand il bascule, reste dans la liste", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.array(fc.tuple(fc.boolean(), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 0.5, noNaN: true })), {
          maxLength: 300,
        }),
        (seed, steps) => {
          const dir = new Director({ rng: mulberry(seed), minHold: 2.5, maxHold: 20 });
          let t = 0;
          let lastSwitch = 0;
          for (const [drop, level, dt] of steps) {
            t += dt;
            const before = dir.mode;
            const bands = { sub: level, bass: level, mid: 1 - level, air: level / 2 };
            const switched = dir.update(t, bands, drop);
            expect(dir.mode).toBeGreaterThanOrEqual(0);
            expect(dir.mode).toBeLessThan(MODE_COUNT);
            if (switched) {
              expect(dir.mode).not.toBe(before);
              expect(t - lastSwitch).toBeGreaterThanOrEqual(2.5);
              lastSwitch = t;
            } else expect(dir.mode).toBe(before);
          }
        },
      ),
    );
  });

  it("chaque ambiance propose des modes existants", () => {
    for (const list of Object.values(MOOD_MODES)) for (const id of list) expect(MODES).toContain(id);
    expect(moodOf({ sub: 0, bass: 0, mid: 0, air: 0 })).toBe("calm");
    expect(moodOf({ sub: 1, bass: 1, mid: 0.5, air: 0.3 })).toBe("heavy");
  });
});

describe("partikul : particules", () => {
  it("une particule ne devient jamais NaN ni infinie, dans tous les modes", () => {
    const drive = fc.record({ sub: anyNumber, bass: anyNumber, mid: anyNumber, air: anyNumber, energy: anyNumber, impulse: anyNumber });
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: -3, max: 20 }),
        fc.array(fc.tuple(drive, anyNumber), { minLength: 1, maxLength: 40 }),
        anyNumber,
        anyNumber,
        (seed, mode, frames, w, h) => {
          const rng = mulberry(seed);
          const p = createParticles(60, 400, 300, rng);
          let t = 0;
          for (const [d, dt] of frames) {
            t += 0.016;
            stepParticles(p, mode, d, dt, t, w, h, rng);
          }
          for (let i = 0; i < p.n; i++) {
            expect(Number.isFinite(p.x[i]) && Number.isFinite(p.y[i])).toBe(true);
            expect(Number.isFinite(p.vx[i]) && Number.isFinite(p.vy[i])).toBe(true);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it("les particules restent près du cadre après une longue simulation", () => {
    const rng = mulberry(7);
    const p = createParticles(300, 800, 500, rng);
    for (let m = 0; m < MODE_COUNT; m++)
      for (let f = 0; f < 300; f++) {
        const b = simulateBands(f / 60);
        stepParticles(p, m, { ...b, energy: energyOf(b), impulse: f % 120 === 0 ? 1 : 0 }, 1 / 60, f / 60, 800, 500, rng);
      }
    for (let i = 0; i < p.n; i++) {
      expect(p.x[i]).toBeGreaterThan(-50);
      expect(p.x[i]).toBeLessThan(850);
      expect(p.y[i]).toBeGreaterThan(-50);
      expect(p.y[i]).toBeLessThan(550);
    }
  });

  it("le budget de particules reste borné", () => {
    fc.assert(
      fc.property(anyNumber, anyNumber, anyNumber, (w, h, dpr) => {
        const n = particleBudget(w, h, dpr);
        expect(n).toBeGreaterThanOrEqual(400);
        expect(n).toBeLessThanOrEqual(4000);
      }),
    );
  });
});

describe("partikul : fiche", () => {
  it("est complète en FR et EN", () => {
    expect(meta.id).toBe("partikul");
    expect(meta.origin.project).toBe("partikul");
    expect(meta.accent).toBe("coral");
    for (const field of [meta.title, meta.pitch, meta.origin.note, meta.controls]) {
      expect(field.fr.length).toBeGreaterThan(0);
      expect(field.en.length).toBeGreaterThan(0);
    }
  });
});
