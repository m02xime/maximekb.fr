import { describe, expect, it } from "vitest";
import { cv } from "@/content/cv";
import { LINKS } from "@/content/contact";

/** Tous les textes bilingues { fr, en } du CV, où qu'ils soient. */
function bilingual(node: unknown, out: { fr: string; en: string }[] = []) {
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (typeof o.fr === "string" && typeof o.en === "string") out.push(o as { fr: string; en: string });
    else for (const v of Object.values(o)) bilingual(v, out);
  }
  return out;
}

describe("CV", () => {
  const texts = bilingual(cv);

  it("chaque texte existe en français et en anglais", () => {
    expect(texts.length).toBeGreaterThan(15);
    for (const t of texts) {
      expect(t.fr.trim()).not.toBe("");
      expect(t.en.trim()).not.toBe("");
    }
  });

  it("aucune adresse e-mail publiée (choix de Maxime)", () => {
    const all = JSON.stringify(cv) + JSON.stringify(LINKS);
    expect(all).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it("les liens publics sont en HTTPS", () => {
    for (const url of Object.values(LINKS)) expect(url).toMatch(/^https:\/\//);
  });
});
