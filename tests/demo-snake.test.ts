import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  N_STATES,
  actionToward,
  createGame,
  mulberry32,
  stateIndex,
  step,
  turn,
  type Action,
  type Dir,
} from "@/demos/snake/engine";
import { createTrainer, trainEpisode, recordEpisode, lastAverage, AVG_WINDOW, HISTORY_MAX } from "@/demos/snake/agent";
import { meta } from "@/demos/snake/meta";

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

describe("moteur Snake", () => {
  it("le serpent reste dans la grille, ne raccourcit jamais, et son corps ne se chevauche pas", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 5, max: 20 }),
        fc.integer({ min: 5, max: 20 }),
        fc.array(fc.constantFrom<Action>(0, 1, 2), { maxLength: 400 }),
        (seed, w, h, actions) => {
          const rng = mulberry32(seed);
          const g = createGame(w, h, rng);
          let len = g.body.length;
          for (const a of actions) {
            step(g, a, rng);
            expect(g.body.length).toBeGreaterThanOrEqual(len);
            len = g.body.length;
            expect(g.body.length).toBe(3 + g.score);
            for (const c of g.body) expect(c >= 0 && c < w * h).toBe(true);
            expect(new Set(g.body).size).toBe(g.body.length);
            expect(g.occ.reduce((s, x) => s + x, 0)).toBe(g.body.length);
            if (!g.done) expect(g.body.includes(g.food)).toBe(false);
            const s = stateIndex(g);
            expect(s >= 0 && s < N_STATES).toBe(true);
          }
        },
      ),
    );
  });

  it("une partie se termine toujours, quelle que soit la politique aléatoire", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const rng = mulberry32(seed);
        const g = createGame(12, 12, rng);
        for (let i = 0; i < 100_000 && !g.done; i++) step(g, Math.floor(rng() * 3) as Action, rng);
        expect(g.done).toBe(true);
        expect(g.cause).not.toBeNull();
      }),
      { numRuns: 50 },
    );
  });

  it("aller tout droit finit dans le mur avec -10", () => {
    const rng = mulberry32(1);
    const g = createGame(20, 20, rng);
    g.food = 0; // pomme hors trajectoire
    let r = 0;
    while (!g.done) r = step(g, 0, rng);
    expect(g.cause).toBe("wall");
    expect(r).toBe(-10);
  });

  it("actionToward inverse turn, et le demi-tour est ignoré", () => {
    for (const d of [0, 1, 2, 3] as Dir[]) {
      for (const a of [0, 1, 2] as Action[]) expect(actionToward(d, turn(d, a))).toBe(a);
      expect(actionToward(d, ((d + 2) % 4) as Dir)).toBe(0);
    }
  });

  it("même seed, même partie", () => {
    const a = createTrainer(7);
    const b = createTrainer(7);
    for (let i = 0; i < 20; i++) {
      trainEpisode(a);
      trainEpisode(b);
    }
    expect(a.scores).toEqual(b.scores);
  });
});

describe("agent Q-learning", () => {
  it("progresse : la moyenne des derniers épisodes dépasse nettement celle du début", () => {
    const t = createTrainer(42);
    for (let i = 0; i < 250; i++) trainEpisode(t);
    const first = mean(t.scores.slice(0, AVG_WINDOW));
    const last = mean(t.scores.slice(-AVG_WINDOW));
    expect(t.episode).toBe(250);
    expect(last).toBeGreaterThan(first + 5);
    expect(t.agent.epsilon).toBeLessThan(0.05);
    // Pas d'assertion sur la durée : dépendre de l'horloge rend le test instable sous charge.
  });
});

describe("meta", () => {
  it("est remplie en FR et en EN", () => {
    for (const k of ["title", "pitch", "controls"] as const) {
      expect(meta[k].fr.length).toBeGreaterThan(0);
      expect(meta[k].en.length).toBeGreaterThan(0);
    }
    expect(meta.origin.project).toBe("IASERP");
    expect(meta.accent).toBe("violet");
  });
});

describe("historique de la courbe", () => {
  it("reste borné, quel que soit le nombre d'épisodes", () => {
    fc.assert(
      fc.property(fc.array(fc.nat(60), { minLength: 1, maxLength: 6000 }), (fakeScores) => {
        const t = createTrainer(1);
        for (const s of fakeScores) recordEpisode(t, s);
        expect(t.scores.length).toBeLessThan(HISTORY_MAX);
        expect(t.scores.length).toBe(t.avgs.length);
        expect(t.episode).toBe(fakeScores.length);
        expect(t.recent.length).toBe(Math.min(AVG_WINDOW, fakeScores.length));
        const tail = fakeScores.slice(-AVG_WINDOW);
        expect(lastAverage(t)).toBeCloseTo(tail.reduce((a, b) => a + b, 0) / tail.length, 6);
      }),
      { numRuns: 30 },
    );
  });
});

