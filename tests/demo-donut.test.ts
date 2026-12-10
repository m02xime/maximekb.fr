import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CHANNELS, PHEROMONE_MAX, PheromoneGrid } from "@/demos/donut/pheromones";
import { addFood, addMites, createWorld, getStats, step, worldOptionsFor, type World } from "@/demos/donut/sim";

const small = (seed: number) => createWorld({ width: 480, height: 300, seed, populationScale: 0.4, maxAgents: 90, cellSize: 20 });

function snapshot(w: World) {
  return {
    tick: w.tick,
    agents: w.agents.map((a) => [a.id, a.caste, a.x, a.y, a.health, a.energy, a.state]),
    foods: w.foods.map((f) => [f.id, f.x, f.y, f.load]),
    stocks: [w.nestA.stock, w.nestM.stock, w.nestA.eggs, w.nestM.eggs],
    pher: CHANNELS.map((c) => Array.from(w.pher.values(c)).reduce((s, v) => s + v, 0)),
  };
}

function checkInvariants(w: World) {
  for (const c of CHANNELS) {
    for (const v of w.pher.values(c)) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(PHEROMONE_MAX);
    }
  }
  expect(w.agents.length).toBeLessThanOrEqual(w.maxAgents);
  for (const a of w.agents) {
    expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.x).toBeLessThanOrEqual(w.width);
    expect(a.y).toBeLessThanOrEqual(w.height);
    expect(a.energy).toBeGreaterThanOrEqual(0);
  }
  const s = getStats(w);
  for (const k of ["ants", "mites", "stock", "miteStock", "births", "foods"] as const) {
    expect(s[k]).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(s[k])).toBe(true);
  }
}

type Action = { kind: "food" | "mites" | "run"; x: number; y: number; n: number };
const action = fc.record({
  kind: fc.constantFrom<Action["kind"]>("food", "mites", "run"),
  x: fc.double({ min: -200, max: 800, noNaN: true }),
  y: fc.double({ min: -200, max: 600, noNaN: true }),
  n: fc.integer({ min: 1, max: 40 }),
});

function play(w: World, actions: Action[]) {
  for (const a of actions) {
    if (a.kind === "food") addFood(w, a.x, a.y);
    else if (a.kind === "mites") addMites(w, a.x, a.y, a.n);
    else for (let i = 0; i < a.n; i++) step(w);
  }
}

describe("donut : grille de phéromones", () => {
  it("reste ≥ 0, finie et saturée, quels que soient les dépôts", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.constantFrom(...CHANNELS), fc.double({ min: -50, max: 400 }), fc.double({ min: -50, max: 300 }), fc.double({ min: -5, max: 50 })), { maxLength: 60 }),
        fc.integer({ min: 1, max: 30 }),
        (deposits, steps) => {
          const g = new PheromoneGrid(300, 200, 18);
          for (const [c, x, y, amt] of deposits) g.deposit(c, x, y, amt);
          for (let i = 0; i < steps; i++) g.step();
          for (const c of CHANNELS) for (const v of g.values(c)) {
            expect(Number.isFinite(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(PHEROMONE_MAX);
          }
        },
      ),
      { numRuns: 60 },
    );
    // ~3 s seul, ~5 s quand tous les fichiers de test tournent en parallèle : au-delà du délai par défaut de Vitest (5 s).
  }, 20_000);

  it("ne crée pas de matière : la masse totale décroît à chaque pas", () => {
    const g = new PheromoneGrid(200, 200, 10);
    for (let i = 0; i < 40; i++) g.deposit("home", (i * 37) % 200, (i * 53) % 200, 5);
    const total = () => g.values("home").reduce((s, v) => s + v, 0);
    let prev = total();
    for (let i = 0; i < 50; i++) {
      g.step();
      const now = total();
      expect(now).toBeLessThanOrEqual(prev + 1e-3);
      prev = now;
    }
  });
});

describe("donut : simulation", () => {
  it("invariants (phéromones, carte, population) sous actions aléatoires", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), fc.array(action, { maxLength: 8 }), (seed, actions) => {
        const w = small(seed);
        play(w, actions);
        checkInvariants(w);
      }),
      { numRuns: 25 },
    );
  }, 30_000);

  it("est déterministe à seed égale", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), fc.array(action, { maxLength: 5 }), (seed, actions) => {
        const a = small(seed);
        const b = small(seed);
        play(a, actions);
        play(b, actions);
        expect(snapshot(a)).toEqual(snapshot(b));
      }),
      { numRuns: 15 },
    );
  });

  it("tient sur une longue durée (2 minutes simulées) sans explosion ni extinction instantanée", () => {
    const w = createWorld({ ...worldOptionsFor(960, 600), seed: 7 });
    const initialAnts = getStats(w).ants;
    for (let i = 0; i < 60 * 120; i++) step(w);
    checkInvariants(w);
    const s = getStats(w);
    expect(s.seconds).toBe(120);
    expect(s.ants).toBeGreaterThan(initialAnts * 0.3);
  }, 30_000);

  it("dimensionne moins d'agents sur mobile", () => {
    const phone = worldOptionsFor(360, 225);
    const laptop = worldOptionsFor(1000, 625);
    expect(phone.maxAgents).toBeLessThan(laptop.maxAgents);
    expect(phone.width).toBeGreaterThanOrEqual(640);
  });

  it("borne la population au plafond même si on ajoute beaucoup de mites", () => {
    const w = small(1);
    for (let i = 0; i < 50; i++) addMites(w, 200, 150, 10);
    expect(w.agents.length).toBeLessThanOrEqual(w.maxAgents);
    for (let i = 0; i < 200; i++) step(w);
    checkInvariants(w);
  });
});
