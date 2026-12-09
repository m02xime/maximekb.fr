import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "universe",
  title: { fr: "Universe 3D", en: "Universe 3D" },
  pitch: {
    fr: "Un bac à sable 3D low-poly où humains, cerfs, loups et oiseaux vivent seuls : ils mangent, dorment, chassent et se reproduisent au fil des jours et des nuits.",
    en: "A low-poly 3D sandbox where humans, deer, wolves and birds live on their own: they eat, sleep, hunt and breed as days and nights go by.",
  },
  origin: {
    project: "Universe",
    note: {
      fr: "Même monde et mêmes règles d'écosystème que l'original (Three.js 0.160 + Vite), porté vers le portfolio en Three.js 0.187 : simulation séparée du rendu et testée, hasard à graine, populations plafonnées et végétation réduite (environ un quart d'arbres et de buissons en moins) pour le mobile, ciel en dégradé au lieu du shader Sky. Ajouts : pause, vitesse du temps, réglage de l'heure et apparition de créatures au clic.",
      en: "Same world and ecosystem rules as the original (Three.js 0.160 + Vite), ported to the portfolio on Three.js 0.187: simulation split from rendering and tested, seeded randomness, populations capped and vegetation reduced (about a quarter fewer trees and bushes) for mobile, gradient sky instead of the Sky shader. Added: pause, time speed, time-of-day control and click-to-spawn creatures.",
    },
  },
  controls: {
    fr: "Glisser pour tourner, molette ou pincer pour zoomer, clic sur le sol pour faire apparaître la créature choisie.",
    en: "Drag to orbit, wheel or pinch to zoom, click the ground to spawn the selected creature.",
  },
  tags: ["3d", "three.js", "simulation", "ecosystem"],
  accent: "blue",
};
