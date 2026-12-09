import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { headline, mrText, commitsText, pro, proTotal } from "@/content/activity";
import { cv } from "@/content/cv";
import { experience, method, projects } from "@/content/profile";

/** Textes publiés : contenu, dictionnaires et base du chat (lus en texte brut). */
const FILES = ["content/profile.ts", "content/cv.ts", "content/knowledge.ts", "content/activity.ts", "app/dictionaries/fr.json", "app/dictionaries/en.json"];
const source = FILES.map((f) => readFileSync(join(process.cwd(), f), "utf8")).join("\n");

describe("faits du profil (T-019)", () => {
  it("les chiffres arrondis ne dépassent jamais les chiffres GitLab", () => {
    expect(headline.commits).toBeLessThanOrEqual(proTotal());
    expect(headline.mergeRequests).toBeLessThanOrEqual(pro.mergeRequests);
    expect(commitsText.fr).toBe("plus de 2 600 commits");
    expect(mrText.en).toBe("90+ merge requests");
  });

  it("une seule version des chiffres : plus d'anciens totaux affichés", () => {
    expect(source).not.toMatch(/2[\s  ,.]?287|~\s?2[\s ,.]?300|\b83 merge|\b94 merge|2 633 commits/);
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
    const block = readFileSync(join(process.cwd(), "content/knowledge.ts"), "utf8").split("### mcp-lettrage")[1]!.split("### Nyxara")[0]!;
    expect(block).not.toMatch(/orion|si2p/i);
  });
});
