import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { headline, mrText, commitsText, personal, pro, proTotal } from "@/content/activity";
import { cv } from "@/content/cv";
import { experience, method, projects } from "@/content/profile";

/** Textes publiés : contenu, dictionnaires et base du chat (lus en texte brut). */
const FILES = ["content/profile.ts", "content/cv.ts", "content/knowledge.ts", "content/activity.ts", "app/dictionaries/fr.json", "app/dictionaries/en.json"];
const source = FILES.map((f) => readFileSync(join(process.cwd(), f), "utf8")).join("\n");
/** Une fiche « ### nom » de la base du chat, jusqu'à la fiche suivante. */
const knowledgeSection = (name: string) =>
  readFileSync(join(process.cwd(), "content/knowledge.ts"), "utf8").split(`### ${name} `)[1]!.split("\n### ")[0]!;

describe("faits du profil (T-019)", () => {
  it("les chiffres arrondis ne dépassent jamais les commits comptés", () => {
    expect(headline.commits).toBeLessThanOrEqual(proTotal());
    expect(headline.mergeRequests).toBeLessThanOrEqual(pro.mergeRequests);
    expect(commitsText.fr).toBe("plus de 3 600 commits");
    expect(mrText.en).toBe("90+ merge requests");
  });

  it("une seule version des chiffres : plus d'anciens totaux affichés", () => {
    expect(source).not.toMatch(/2[\s  ,.]?600 commits|2[\s  ,.]?287|~\s?2[\s ,.]?300|\b83 merge|\b94 merge|2 633 commits/);
    expect(experience.summary.fr).toContain(commitsText.fr);
    expect(method.find((m) => m.id === "livraison")!.proof.en).toContain(mrText.en);
  });

  it("pas de portail Nuxt / Vue (pas réalisé par Maxime)", () => {
    expect(source).not.toMatch(/nuxt|vue ?3/i);
  });

  it("serveur MCP en 2e point de l'expérience SI2P, compétences IA qui commencent par MCP", () => {
    const si2p = cv.experience[0]!;
    expect(si2p.points[1]!.fr).toMatch(/^Serveur MCP de l'ERP \(2026\)/);
    expect(si2p.points[1]!.en).toMatch(/^ERP MCP server \(2026\)/);
    const ai = cv.skills.find((s) => s.k.en === "AI")!;
    expect(ai.v.fr).toMatch(/^Serveurs MCP · développement agentique \(Claude Code, Cursor\)/);
    expect(ai.v.en).toMatch(/^MCP servers · agentic development \(Claude Code, Cursor\)/);
  });

  it("contrat, formation et lieu à jour", () => {
    expect(cv.experience[0]!.orgNote.fr).toContain("CDI depuis le 30 août 2025");
    expect(cv.education.map((e) => e.school)).toEqual(["Need for School", "NFactory School"]);
    expect(cv.location.fr).toBe("Rouen · remote ou hybride");
    expect(cv.location.en).toBe("Rouen, France · remote or hybrid");
  });

  it("aucun nom d'outil interne non validé", () => {
    expect(source).not.toMatch(/-convert\b/i);
  });

  it("mcp-lettrage en tête des projets, avec ses chiffres d'evals, sans nom d'employeur (T-020)", () => {
    const p = cv.projects[0]!;
    expect(p.name).toBe("mcp-lettrage");
    expect("url" in p && p.url).toBe("https://github.com/m02xime/mcp-lettrage");
    for (const l of ["fr", "en"] as const) {
      expect(p.what[l]).toMatch(/54/);
      expect(p.what[l]).toMatch(/92[.,]6/);
      expect(p.what[l]).toMatch(/2,6×|2\.6×/);
      expect(p.what[l]).not.toMatch(/orion|si2p/i);
    }
    expect(projects.items[0]!.name).toBe("mcp-lettrage");
    expect(knowledgeSection("mcp-lettrage")).not.toMatch(/orion|si2p/i);
  });

  it("mcp-lettrage hébergé sur Vercel + Neon, plus aucune mention de Railway (T-021)", () => {
    expect(source).not.toMatch(/railway/i);
    expect(knowledgeSection("mcp-lettrage")).toContain("https://mcp-lettrage.vercel.app/mcp");
    expect(cv.projects[0]!.what.fr).toMatch(/Vercel.*Neon/);
    expect(cv.projects[0]!.what.en).toMatch(/Vercel.*Neon/);
  });

  it("mcp-evals juste après mcp-lettrage, avec ses liens et chiffres, sans nom d'employeur (T-021)", () => {
    const p = cv.projects[1]!;
    expect(p.name).toBe("mcp-evals");
    expect("url" in p && p.url).toBe("https://github.com/m02xime/mcp-evals");
    for (const l of ["fr", "en"] as const) {
      expect(p.what[l]).toMatch(/npm/);
      expect(p.what[l]).not.toContain("@"); // le CV ne publie aucun « @ » (e2e contact.spec)
      expect(p.what[l]).toMatch(/86[.,]4/);
      expect(p.what[l]).toMatch(/99[.,]4/);
      expect(p.what[l]).not.toMatch(/orion|si2p/i);
    }
    expect(projects.items[1]!.name).toBe("mcp-evals");
    const block = knowledgeSection("mcp-evals");
    expect(block).toContain("https://github.com/m02xime/mcp-evals");
    expect(block).toContain("https://www.npmjs.com/package/@m02xime/mcp-evals");
    expect(block).not.toMatch(/orion|si2p/i);
  });

  it("fr-pseudonymizer après mcp-evals sur l'accueil et dans le chat, pas sur le CV, sans nom d'employeur (T-023)", () => {
    // Pas sur le CV imprimé, pour qu'il tienne sur 2 pages (décision de Maxime).
    expect(cv.projects.map((p) => p.name)).not.toContain("fr-pseudonymizer");
    expect(projects.items[2]!.name).toBe("fr-pseudonymizer");
    const block = knowledgeSection("fr-pseudonymizer");
    expect(block).toContain("https://github.com/m02xime/fr-pseudonymizer");
    for (const n of ["45,1 %", "96,5 %", "98,6 %", "0,997", "6,79 $"]) expect(block).toContain(n);
    expect(block).not.toMatch(/orion|si2p/i);
  });

  it("laravel-mcp-list-changed après fr-pseudonymizer sur l'accueil et dans le chat, pas sur le CV (T-024)", () => {
    expect(projects.items[3]!.name).toBe("laravel-mcp-list-changed");
    expect(cv.projects.map((p) => p.name)).not.toContain("laravel-mcp-list-changed");
    const block = knowledgeSection("laravel-mcp-list-changed");
    expect(block).toContain("https://github.com/m02xime/laravel-mcp-list-changed");
    expect(block).toContain("https://packagist.org/packages/m02xime/laravel-mcp-list-changed");
    expect(block).toContain("#436");
    expect(block).not.toMatch(/orion|si2p/i);
  });

  it("chesstrain après mcp-evals (CV) et fr-pseudonymizer (accueil), avec son lien, sans nom d'employeur (T-022)", () => {
    const p = cv.projects[2]!;
    expect(p.name).toBe("chesstrain");
    expect("url" in p && p.url).toBe("https://github.com/m02xime/chesstrain");
    for (const l of ["fr", "en"] as const) {
      expect(p.what[l]).toContain("Stockfish 19");
      expect(p.what[l]).not.toMatch(/orion|si2p|@/i);
    }
    expect(projects.items[4]!.name).toBe("chesstrain");
    const block = knowledgeSection("chesstrain");
    expect(block).toContain("https://github.com/m02xime/chesstrain");
    expect(block).toContain("GPL-3.0");
    expect(block).not.toMatch(/orion|si2p/i);
  });

  it("compteurs de projets perso cohérents avec la liste", () => {
    expect(projects.count).toBe(personal.length);
    expect(source).toContain(`${personal.length} projets perso`);
    expect(source).toContain(`${personal.length} side projects`);
  });
});
