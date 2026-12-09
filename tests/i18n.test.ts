import { describe, expect, it } from "vitest";
import fc from "fast-check";
import fr from "@/app/dictionaries/fr.json";
import en from "@/app/dictionaries/en.json";
import { hasLocale, locales, negotiateLocale, switchLocalePath } from "@/lib/i18n";
import { answerFor, demos, faq, method, projects, timeline } from "@/content/profile";
import { categoryLabel } from "@/content/activity";

type Tree = { [k: string]: string | string[] | Tree };
function leaves(obj: Tree, prefix = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) for (const [kk, vv] of leaves(v as Tree, key)) out.set(kk, vv);
    else out.set(key, v);
  }
  return out;
}

describe("dictionnaires FR/EN", () => {
  const f = leaves(fr as Tree);
  const e = leaves(en as Tree);

  it("ont exactement les mêmes clés", () => {
    expect([...f.keys()].sort()).toEqual([...e.keys()].sort());
  });

  it("n'ont aucune valeur vide, et les tableaux ont la même longueur", () => {
    for (const [k, v] of f) {
      const w = e.get(k);
      if (Array.isArray(v)) expect((w as unknown[]).length, k).toBe(v.length);
      else {
        expect(String(v).trim(), `fr:${k}`).not.toBe("");
        expect(String(w).trim(), `en:${k}`).not.toBe("");
      }
    }
  });
});

describe("contenu bilingue", () => {
  it("chaque texte existe dans les deux langues", () => {
    const texts = [
      ...projects.items.map((p) => p.what),
      ...method.flatMap((m) => [m.verb, m.how, m.proof]),
      ...Object.values(categoryLabel),
      ...demos.map((d) => d.label),
      ...timeline.flatMap((l) => [l.what, l.status]),
      ...faq.flatMap((q) => [q.question, q.answer, q.source]),
    ];
    for (const t of texts) for (const l of locales) expect(t[l].trim()).not.toBe("");
  });

  it("chaque question d'exemple obtient sa propre réponse", () => {
    for (const q of faq) for (const l of locales) expect(answerFor(q.question[l]).id).toBe(q.id);
  });

  it("toute question, même absurde, obtient une réponse", () => {
    fc.assert(fc.property(fc.string(), (q) => faq.includes(answerFor(q))));
  });
});

describe("négociation de langue", () => {
  it("renvoie toujours une langue supportée", () => {
    fc.assert(fc.property(fc.option(fc.string(), { nil: null }), (h) => hasLocale(negotiateLocale(h))));
  });

  it("respecte la préférence explicite", () => {
    expect(negotiateLocale("en-US,en;q=0.9,fr;q=0.8")).toBe("en");
    expect(negotiateLocale("de-DE,fr;q=0.5,en;q=0.4")).toBe("fr");
    expect(negotiateLocale("fr;q=0.2,en;q=0.9")).toBe("en");
    expect(negotiateLocale("de,ja")).toBe("fr");
  });
});

describe("changement de langue dans l'URL", () => {
  const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
  it("aller-retour fr → en → fr redonne le chemin d'origine", () => {
    fc.assert(
      fc.property(fc.array(segment, { maxLength: 4 }), (segs) => {
        const path = ["", "fr", ...segs].join("/");
        expect(switchLocalePath(switchLocalePath(path, "en"), "fr")).toBe(path);
      }),
    );
  });

  it("préfixe la langue quand elle manque", () => {
    expect(switchLocalePath("/", "en")).toBe("/en");
    expect(switchLocalePath("/projets", "fr")).toBe("/fr/projets");
  });
});
