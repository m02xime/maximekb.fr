import { describe, expect, it } from "vitest";
import { personal, personalByCategory, personalPerYear, pro, proTotal, YEARS } from "@/content/activity";
import { projects } from "@/content/profile";

describe("panneau « deux terrains de jeu »", () => {
  it("les commits pro par année retombent sur le total GitLab (2 633)", () => {
    expect(proTotal()).toBe(2633);
  });

  it("les projets perso par année et par domaine couvrent tous les projets, sans doublon", () => {
    const perYear = personalPerYear();
    expect(YEARS.reduce((s, y) => s + perYear[y], 0)).toBe(personal.length);
    expect(personalByCategory().reduce((s, [, n]) => s + n, 0)).toBe(personal.length);
    expect(new Set(personal.map((p) => p.name)).size).toBe(personal.length);
    expect(projects.count).toBe(personal.length);
  });

  it("Nyxara est un projet perso parmi d'autres, pas en tête de liste", () => {
    expect(personal.some((p) => p.name === "Nyxara")).toBe(true);
    expect(projects.items[0]!.name).not.toBe("Nyxara");
  });

  it("garde des chiffres plausibles", () => {
    for (const y of YEARS) expect(pro.commits[y]).toBeGreaterThan(0);
    expect(pro.mergeRequests).toBe(94);
  });
});
