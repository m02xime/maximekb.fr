import type { T } from "./profile";

/**
 * Chiffres du panneau « deux terrains de jeu ».
 * Pro : commits GitLab de Maxime chez SI2P (5 dépôts).
 * Perso : projets perso ayant une fiche, comptés par année de démarrage.
 */
export const YEARS = [2021, 2022, 2023, 2024, 2025, 2026] as const;

export const pro = {
  org: "SI2P",
  /** Commits par année, tous dépôts confondus. */
  commits: { 2021: 61, 2022: 616, 2023: 400, 2024: 788, 2025: 774, 2026: 1390 } as Record<(typeof YEARS)[number], number>,
  mergeRequests: 94,
  repos: 5,
  since: "2021-11",
};

/**
 * Chiffres arrondis affichés partout (accueil, encart, CV, méthode, chat) : source unique.
 * Arrondis vers le bas à partir des chiffres GitLab ci-dessus (garanti par tests/profile-facts.test.ts).
 */
export const headline = { commits: 3600, mergeRequests: 90 };

const fmt = (n: number, lang: "fr" | "en") => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US").format(n).replace(/ /g, " ");

/** « plus de 3 600 commits » : vrai pour Orion seul (3 671) comme pour les 5 dépôts (4 029). */
export const commitsText: T = {
  fr: `plus de ${fmt(headline.commits, "fr")} commits`,
  en: `${fmt(headline.commits, "en")}+ commits`,
};
/** « plus de 90 merge requests » */
export const mrText: T = {
  fr: `plus de ${headline.mergeRequests} merge requests`,
  en: `${headline.mergeRequests}+ merge requests`,
};
/** « plus de 3 600 commits · plus de 90 merge requests » */
export const proHeadline: T = { fr: `${commitsText.fr} · ${mrText.fr}`, en: `${commitsText.en} · ${mrText.en}` };

export type Category = "ai" | "creative" | "product" | "tool" | "game";

/** Projets perso (hors exercices) : nom, année de démarrage, catégorie. */
export const personal: { name: string; year: number; cat: Category }[] = [
  { name: "portfolio svelte", year: 2023, cat: "product" },
  { name: "chessIA", year: 2024, cat: "game" },
  { name: "extForm", year: 2024, cat: "ai" },
  { name: "tiktok-maker", year: 2024, cat: "tool" },
  { name: "blackJ", year: 2025, cat: "ai" },
  { name: "MCTable", year: 2025, cat: "ai" },
  { name: "experthell", year: 2025, cat: "tool" },
  { name: "pix", year: 2025, cat: "product" },
  { name: "wplaceA", year: 2025, cat: "tool" },
  { name: "Universe", year: 2025, cat: "creative" },
  { name: "portfoliov1000", year: 2025, cat: "product" },
  { name: "hinata", year: 2026, cat: "creative" },
  { name: "Dayzic", year: 2026, cat: "tool" },
  { name: "IASERP", year: 2026, cat: "ai" },
  { name: "cerveau", year: 2026, cat: "ai" },
  { name: "wend", year: 2026, cat: "ai" },
  { name: "partikul", year: 2026, cat: "creative" },
  { name: "particuleArt", year: 2026, cat: "creative" },
  { name: "donut", year: 2026, cat: "creative" },
  { name: "Nyxara", year: 2026, cat: "product" },
  { name: "mcp-lettrage", year: 2026, cat: "ai" },
  { name: "mcp-evals", year: 2026, cat: "ai" },
  { name: "chesstrain", year: 2026, cat: "tool" },
  { name: "fr-pseudonymizer", year: 2026, cat: "ai" },
  { name: "laravel-mcp-list-changed", year: 2026, cat: "ai" },
];

export const categoryLabel: Record<Category, T> = {
  ai: { fr: "IA & ML", en: "AI & ML" },
  creative: { fr: "creative coding", en: "creative coding" },
  product: { fr: "produits web", en: "web products" },
  tool: { fr: "outils", en: "tools" },
  game: { fr: "jeu", en: "game" }, // un seul pour l'instant
};

/** Langages qu'on retrouve des deux côtés. */
export const sharedStack = "PHP · TypeScript · Python · SQL";

export const proTotal = () => YEARS.reduce((s, y) => s + pro.commits[y], 0);
export const personalPerYear = () => Object.fromEntries(YEARS.map((y) => [y, personal.filter((p) => p.year === y).length])) as Record<(typeof YEARS)[number], number>;
export function personalByCategory(): [Category, number][] {
  const m = new Map<Category, number>();
  for (const p of personal) m.set(p.cat, (m.get(p.cat) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
