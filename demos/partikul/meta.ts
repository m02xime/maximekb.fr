import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "partikul",
  title: { fr: "Particules audio", en: "Audio particles" },
  pitch: {
    fr: "Des milliers de particules dansent sur un morceau généré en direct ou sur votre propre fichier : un directeur change d'algorithme de mouvement à chaque drop.",
    en: "Thousands of particles dance to a live-generated track or your own file: a director switches motion algorithm on every drop.",
  },
  origin: {
    project: "partikul",
    repo: "https://github.com/m02xime/Partikul",
    note: {
      fr: "L'original est un script Python / Pygame (numpy, ffmpeg) qui analyse un morceau entier à l'avance, propose 30 algorithmes et exporte des vidéos verticales. Ici, réécriture TypeScript pour le navigateur : analyse en temps réel avec Web Audio (AnalyserNode), 8 algorithmes, un détecteur de drop et un directeur simplifiés, un petit séquenceur intégré à la place des fichiers de démo, et pas d'export vidéo.",
      en: "The original is a Python / Pygame script (numpy, ffmpeg) that analyses a whole track up front, offers 30 algorithms and exports vertical videos. Here it is rewritten in TypeScript for the browser: real-time analysis with Web Audio (AnalyserNode), 8 algorithms, a simplified drop detector and director, a small built-in sequencer instead of sample files, and no video export.",
    },
  },
  controls: {
    fr: "Lancer le son, puis choisir un mode ou laisser le directeur ; « Charger un fichier audio » lit un morceau local (rien n'est envoyé).",
    en: "Start the sound, then pick a mode or let the director drive; “Load an audio file” plays a local track (nothing is uploaded).",
  },
  tags: ["audio", "creative-coding", "web-audio", "canvas"],
  accent: "coral",
};
