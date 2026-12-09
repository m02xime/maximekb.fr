import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEMES } from "@/lib/themes";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Tokens d'un thème : bloc `[data-theme="id"] { … }` (Console : premier bloc, partagé avec :root). */
function tokens(id: string): Record<string, string> {
  const m = css.match(new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`bloc de thème introuvable : ${id}`);
  return Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((x) => [x[1]!, x[2]!.trim()]));
}

type RGBA = [number, number, number, number];
function parseColor(v: string): RGBA {
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = v.match(/^rgb\((\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+))?\)$/);
  if (rgb) return [+rgb[1]!, +rgb[2]!, +rgb[3]!, rgb[4] ? +rgb[4] : 1];
  throw new Error(`couleur non gérée : ${v}`);
}
/** Couleur translucide posée sur un fond opaque. */
const over = (c: RGBA, bg: RGBA): RGBA => [0, 1, 2].map((i) => c[i]! * c[3] + bg[i]! * (1 - c[3])).concat(1) as RGBA;
const lum = ([r, g, b]: RGBA) => {
  const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: RGBA, b: RGBA) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe("thèmes", () => {
  it("chaque thème déclaré prêt a son bloc de tokens complet", () => {
    const ref = Object.keys(tokens("console")).sort();
    for (const t of THEMES.filter((x) => x.ready)) expect(Object.keys(tokens(t.id)).sort(), t.id).toEqual(ref);
  });

  for (const id of ["console", "neural", "lab"]) {
    it(`${id} : contrastes lisibles (WCAG AA)`, () => {
      const t = tokens(id);
      const page = parseColor(t.bg!);
      const win = over(parseColor(t.window!), page); // fond réel derrière la fenêtre
      const panel = over(parseColor(t.panel!), win);
      // texte courant : 4,5:1 minimum, sur la fenêtre et sur les panneaux
      for (const fg of ["ink", "muted", "dim"])
        for (const [name, bg] of [["window", win], ["panel", panel]] as const)
          expect(contrast(parseColor(t[fg]!), bg), `${fg} sur ${name}`).toBeGreaterThanOrEqual(4.5);
      // accents : utilisés en texte (titres, liens, statuts) → 4,5:1 aussi
      for (const accent of ["coral", "violet", "blue", "green"])
        expect(contrast(parseColor(t[accent]!), panel), `${accent} sur panel`).toBeGreaterThanOrEqual(4.5);
      // texte sur un bouton violet plein
      expect(contrast(parseColor(t["on-violet"]!), parseColor(t.violet!)), "on-violet").toBeGreaterThanOrEqual(4.5);
    });
  }
});
