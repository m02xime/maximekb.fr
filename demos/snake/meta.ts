import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "snake",
  title: { fr: "Snake IA", en: "Snake AI" },
  pitch: {
    fr: "Un serpent part de zéro et apprend à manger des pommes sous tes yeux, épisode après épisode.",
    en: "A snake starts from scratch and learns to eat apples before your eyes, episode after episode.",
  },
  origin: {
    project: "IASERP",
    note: {
      fr: "L'original entraîne un DQN TensorFlow en Python ; ici un agent Q-learning tabulaire, avec le même état compact et les mêmes récompenses, réapprend en direct dans ton navigateur.",
      en: "The original trains a TensorFlow DQN in Python; here a tabular Q-learning agent, with the same compact state and rewards, relearns live in your browser.",
    },
  },
  controls: {
    fr: "Pause, vitesse x1/x10/x100, rejouer depuis zéro ; « Jouer moi-même » : flèches ou swipe.",
    en: "Pause, speed x1/x10/x100, restart from scratch; “Play myself”: arrow keys or swipe.",
  },
  tags: ["ia", "renforcement", "q-learning", "canvas"],
  accent: "violet",
};
