import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CAPS, MAX_FOOD, countAll, createWorld, setHour, spawnEntity, stepWorld, ENTITY_KINDS } from "@/demos/universe/ecosystem";
import { BOUNDS, dayFactor, inBounds, wrapHour } from "@/demos/universe/world";
import { meta } from "@/demos/universe/meta";

const small = { trees: 10, bushes: 8, patches: 4 };

function snapshot(seed: number, steps: number, dt: number) {
  const w = createWorld({ seed, ...small });
  for (let i = 0; i < steps; i++) stepWorld(w, dt);
  return JSON.stringify(w);
}

describe("Universe : écosystème pur", () => {
  it("crée la population de départ de l'original", () => {
    const c = countAll(createWorld({ seed: 1 }));
    expect(c).toEqual({ human: 6, deer: 12, wolf: 3, bird: 10 });
  });

  it("invariants : populations ≥ 0 et plafonnées, entités et nourriture dans le monde, heure dans [0,24), états bornés", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 1, max: 160 }),
        fc.constantFrom(0.05, 0.2, 0.8),
        fc.double({ min: -100, max: 100, noNaN: true }),
        (seed, steps, dt, hour) => {
          const w = createWorld({ seed, hour, ...small });
          for (let i = 0; i < steps; i++) {
            stepWorld(w, dt);
            expect(w.hour).toBeGreaterThanOrEqual(0);
            expect(w.hour).toBeLessThan(24);
          }
          const c = countAll(w);
          for (const k of ENTITY_KINDS) {
            expect(c[k]).toBeGreaterThanOrEqual(0);
            expect(c[k]).toBeLessThanOrEqual(CAPS[k]);
          }
          expect(w.foods.length).toBeLessThanOrEqual(MAX_FOOD);
          for (const e of w.entities) {
            expect(inBounds(e.x, e.z)).toBe(true);
            expect(Number.isFinite(e.vx) && Number.isFinite(e.vz)).toBe(true);
            expect(e.hunger).toBeGreaterThanOrEqual(0);
            expect(e.hunger).toBeLessThanOrEqual(1);
            expect(e.energy).toBeGreaterThanOrEqual(0);
            expect(e.energy).toBeLessThanOrEqual(100);
            expect(e.health).toBeGreaterThan(0);
          }
          for (const f of w.foods) expect(inBounds(f.x, f.z)).toBe(true);
        },
      ),
      { numRuns: 40 },
    );
  });

  it("déterminisme : même graine, même histoire", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 0, max: 120 }), (seed, steps) => {
        expect(snapshot(seed, steps, 0.1)).toBe(snapshot(seed, steps, 0.1));
      }),
      { numRuns: 25 },
    );
  });

  it("wrapHour et setHour restent dans [0,24)", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), (h) => {
        const r = wrapHour(h);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThan(24);
        const w = createWorld({ seed: 3, trees: 0, bushes: 0, patches: 0, counts: { human: 0, deer: 0, wolf: 0, bird: 0 } });
        setHour(w, h);
        expect(w.hour).toBeGreaterThanOrEqual(0);
        expect(w.hour).toBeLessThan(24);
      }),
    );
  });

  it("apparition : bornée au monde et refusée au-delà du plafond", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ENTITY_KINDS), fc.double({ min: -1e4, max: 1e4, noNaN: true }), fc.double({ min: -1e4, max: 1e4, noNaN: true }), (kind, x, z) => {
        const w = createWorld({ seed: 9, ...small });
        const e = spawnEntity(w, kind, x, z);
        expect(e).not.toBeNull();
        expect(inBounds(e!.x, e!.z)).toBe(true);
        while (spawnEntity(w, kind)) {
          /* remplir jusqu'au plafond */
        }
        expect(countAll(w)[kind]).toBe(CAPS[kind]);
      }),
      { numRuns: 30 },
    );
  });

  it("cycle jour/nuit : un jour passe après 240 s simulées, nuit à minuit, jour à midi", () => {
    const w = createWorld({ seed: 5, hour: 0, ...small });
    for (let i = 0; i < 2400; i++) stepWorld(w, 0.1);
    expect(w.day).toBe(1);
    expect(dayFactor(0)).toBe(0);
    expect(dayFactor(12)).toBe(1);
  });

  it("chaîne alimentaire : un loup affamé au contact d'un cerf finit par le tuer et laisse de la viande", () => {
    const w = createWorld({ seed: 7, trees: 0, bushes: 0, patches: 0, hour: 12, counts: { human: 0, deer: 0, wolf: 0, bird: 0 } });
    const wolf = spawnEntity(w, "wolf", 0, 0)!;
    const deer = spawnEntity(w, "deer", 0.5, 0)!;
    wolf.hunger = 1;
    deer.vx = deer.vz = wolf.vx = wolf.vz = 0;
    deer.maxSpeed = 0; // immobilisé pour le test
    let killed = false;
    for (let i = 0; i < 200 && !killed; i++) {
      stepWorld(w, 0.05);
      killed = !w.entities.includes(deer);
    }
    expect(killed).toBe(true);
    expect(w.foods.length + w.entities.filter((e) => e.kind === "wolf").length).toBeGreaterThan(1);
    expect(BOUNDS.maxX).toBeGreaterThan(0);
  });

  it("meta : FR/EN renseignés, origine Universe, accent bleu", () => {
    expect(meta.origin.project).toBe("Universe");
    expect(meta.accent).toBe("blue");
    for (const f of [meta.title, meta.pitch, meta.controls, meta.origin.note]) {
      expect(f.fr.length).toBeGreaterThan(0);
      expect(f.en.length).toBeGreaterThan(0);
    }
  });
});
