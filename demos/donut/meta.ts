import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "donut",
  title: { fr: "Fourmis contre mites", en: "Ants vs mites" },
  pitch: {
    fr: "Une colonie de fourmis et des mites territoriales se disputent la nourriture : pistes de phéromones, castes, combats et démographie émergent de règles locales.",
    en: "An ant colony and territorial mites compete for food: pheromone trails, castes, fights and population swings emerge from local rules.",
  },
  origin: {
    project: "donut",
    note: {
      fr: "Même modèle que l'original en TypeScript/Canvas (8 canaux de phéromones, castes, métabolisme, combats), restructuré en modules purs à pas fixe et seed, rendu interactif. Corrigés au portage : diffusion qui créait de la matière, vitesses multipliées par 60, Lévy-flight biaisé vers la droite ; ajoutés : repas au nid et repousse lente de nourriture pour que la colonie tienne.",
      en: "Same model as the original TypeScript/Canvas version (8 pheromone channels, castes, metabolism, fights), restructured into pure fixed-step seeded modules and made interactive. Fixed while porting: mass-creating diffusion, speeds multiplied by 60, right-biased Lévy flight; added: feeding at the nest and slow food regrowth so the colony can last.",
    },
  },
  controls: {
    fr: "Clic : déposer de la nourriture · Maj+clic ou mode « mites » : ajouter des mites · barre : pause, vitesse, canal de phéromones.",
    en: "Click: drop food · Shift+click or “mites” mode: add mites · toolbar: pause, speed, pheromone channel.",
  },
  tags: ["multi-agents", "simulation", "stigmergie", "canvas"],
  accent: "green",
};
