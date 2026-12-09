import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { createMlp, forward, predict, trainStep, xorData, type Sample } from "@/components/themes/mlp";
import { createScene, layout, MAX_PULSES, MAX_SAMPLES, moveDots, networkBox, poke, settle, SIZES, stepScene } from "@/components/themes/neural";

/** Générateur de Park-Miller : reproductible, graine dans [1, 2³¹ − 2]. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const accuracy = (net: ReturnType<typeof createMlp>, data: Sample[]) =>
  data.filter((s) => (predict(net, s.x, s.y) > 0.5 ? 1 : 0) === s.label).length / data.length;

describe("perceptron multicouche", () => {
  it("apprend vraiment le « ou exclusif », qu'aucun neurone seul ne sépare", () => {
    for (const seed of [1, 42, 2024]) {
      const rand = rng(seed);
      const net = createMlp(SIZES, rand);
      const data = xorData(rand);
      const before = data.reduce((sum, s) => sum + trainStep(createMlp(SIZES, rng(seed)), [s]), 0) / data.length;
      let loss = Infinity;
      for (let k = 0; k < 800; k++) loss = trainStep(net, data);
      expect(accuracy(net, data), `graine ${seed}`).toBe(1);
      expect(loss).toBeLessThan(before / 4);
    }
  });

  it("reste dans ses bornes : tanh dans [-1,1], sortie dans ]0,1[", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 2 }), fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -3, max: 3, noNaN: true }), (seed, x, y) => {
        const acts = forward(createMlp(SIZES, rng(seed)), [x, y]);
        expect(acts.map((a) => a.length)).toEqual([...SIZES]);
        for (const a of acts.slice(1, -1)) for (const v of a) expect(Math.abs(v)).toBeLessThanOrEqual(1);
        const p = acts.at(-1)![0]!;
        expect(p).toBeGreaterThan(0);
        expect(p).toBeLessThan(1);
      }),
      { numRuns: 60 },
    );
  });
});

describe("scène du fond Neural", () => {
  it("les points se rangent : roses à gauche, bleus à droite, et le réseau l'apprend", () => {
    const rand = rng(7);
    const scene = createScene(rand);
    for (const d of scene.data) expect(Math.sign(d.tx)).toBe(d.label ? 1 : -1);
    settle(scene, rand);
    expect(predict(scene.mlp, -0.8, 0)).toBeLessThan(0.5);
    expect(predict(scene.mlp, 0.8, 0)).toBeGreaterThan(0.5);
  });

  it("un clic ajoute un point et inverse la couleur de tous les autres, qui changent de côté", () => {
    const rand = rng(11);
    const scene = createScene(rand);
    settle(scene, rand);
    const before = scene.data.map((d) => ({ label: d.label, tx: d.tx }));
    const added = poke(scene, -0.8, 0.1, rand);
    expect(scene.data.length).toBe(before.length + 1);
    expect(added.label).toBe(1); // le réseau prédit rose à gauche : le nouveau point le contredit
    before.forEach((b, k) => {
      expect(scene.data[k]!.label).toBe(1 - b.label);
      expect(scene.data[k]!.tx).toBe(-b.tx);
    });
    moveDots(scene, Infinity);
    for (const d of scene.data) expect(Math.sign(d.x)).toBe(d.label ? 1 : -1); // tout est de nouveau trié
    settle(scene, rand, 800);
    expect(predict(scene.mlp, -0.8, 0)).toBeLessThan(0.5);
    expect(predict(scene.mlp, 0.8, 0)).toBeGreaterThan(0.5);
  });

  it("garde un nombre de points borné", () => {
    const rand = rng(3);
    const scene = createScene(rand);
    for (let k = 0; k < MAX_SAMPLES * 2; k++) poke(scene, 0.5, 0.5, rand);
    expect(scene.data.length).toBe(MAX_SAMPLES);
  });

  it("tourne sans NaN, sonde dans [-1,1]², impulsions bornées et sur de vraies synapses", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 ** 31 - 2 }),
        fc.array(fc.double({ min: 0, max: 0.05, noNaN: true }), { minLength: 1, maxLength: 80 }),
        fc.option(fc.record({ x: fc.double({ min: -1, max: 1, noNaN: true }), y: fc.double({ min: -1, max: 1, noNaN: true }) })),
        (seed, dts, pointer) => {
          const rand = rng(seed);
          const scene = createScene(rand);
          for (const dt of dts) stepScene(scene, dt, pointer, rand, 1);
          expect(Number.isFinite(scene.loss)).toBe(true);
          expect(Math.abs(scene.probe.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(scene.probe.y)).toBeLessThanOrEqual(1);
          expect(scene.pulses.length).toBeLessThanOrEqual(MAX_PULSES);
          for (const p of scene.pulses) {
            expect(p.i).toBeLessThan(SIZES[p.l]!);
            expect(p.o).toBeLessThan(SIZES[p.l + 1]!);
            expect(p.t).toBeGreaterThanOrEqual(0);
            expect(p.t).toBeLessThan(1);
          }
          for (const W of scene.mlp.W) for (const v of W) expect(Number.isFinite(v)).toBe(true);
        },
      ),
      { numRuns: 30 },
    );
  });

  it("place tous les neurones dans l'écran", () => {
    for (const [w, h] of [[375, 812], [1920, 1080], [3000, 400]] as const)
      for (const col of layout(SIZES, w, h))
        for (const n of col) {
          expect(n.x).toBeGreaterThan(0);
          expect(n.x).toBeLessThan(w);
          expect(n.y).toBeGreaterThan(0);
          expect(n.y).toBeLessThan(h);
        }
  });

  it("sur grand écran, tout le réseau tient dans la marge gauche, hors de la fenêtre", () => {
    expect(networkBox(1280, 800, 120)).toBeUndefined();
    const [w, h, margin] = [1920, 1080, 440];
    const box = networkBox(w, h, margin)!;
    for (const col of layout(SIZES, w, h, box))
      for (const n of col) {
        expect(n.x).toBeGreaterThan(0);
        expect(n.x).toBeLessThan(margin);
        expect(n.y).toBeGreaterThan(0);
        expect(n.y).toBeLessThan(h);
      }
  });
});
