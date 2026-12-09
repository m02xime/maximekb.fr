import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "chess",
  title: { fr: "Échecs contre l’IA", en: "Chess vs AI" },
  pitch: {
    fr: "Une partie d’échecs complète contre une IA alpha-bêta à trois niveaux, qui affiche combien de positions elle évalue.",
    en: "A full game of chess against a three-level alpha-beta AI that shows how many positions it evaluates.",
  },
  origin: {
    project: "chessIA",
    note: {
      fr: "L’original en Python/Pygame implémentait les règles (coups légaux, roque, prise en passant, promotion, échec et mat) pour deux joueurs humains, sans adversaire IA. Ici, les règles sont réécrites en TypeScript (en ajoutant le pat, la règle des 50 coups, la triple répétition et le matériel insuffisant, vérifiées par perft), et l’IA negamax alpha-bêta est ajoutée, calculée dans un Web Worker.",
      en: "The Python/Pygame original implemented the rules (legal moves, castling, en passant, promotion, checkmate) for two human players, with no AI opponent. Here the rules are rewritten in TypeScript (adding stalemate, the 50-move rule, threefold repetition and insufficient material, checked with perft) and a negamax alpha-beta AI is added, running in a Web Worker.",
    },
  },
  controls: {
    fr: "Clic ou tap sur une pièce puis sur sa case d’arrivée ; au clavier : flèches puis Entrée.",
    en: "Click or tap a piece, then its destination square; keyboard: arrow keys then Enter.",
  },
  tags: ["ia", "minimax", "alpha-bêta", "jeu", "web worker"],
  accent: "blue",
};
