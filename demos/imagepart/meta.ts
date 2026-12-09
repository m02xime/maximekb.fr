import type { DemoMeta } from "../_shared/types";

export const meta: DemoMeta = {
  id: "imagepart",
  title: { fr: "Particules sur image", en: "Image particles" },
  pitch: {
    fr: "Des milliers de particules dessinent un texte, une forme ou votre image, se dispersent sur les temps forts du son puis se reforment.",
    en: "Thousands of particles draw a text, a shape or your own image, scatter on the sound's strong beats, then pull back together.",
  },
  origin: {
    project: "particuleArt",
    note: {
      fr: "L'original, en Python (NumPy, Pillow, MoviePy), génère hors ligne une vidéo verticale à partir d'une image et d'une musique. Ici, réécrit en TypeScript pour tourner en temps réel dans le navigateur : contours par Sobel sur un canvas, ressorts, battement généré en Web Audio et détection des temps forts à la volée. Pas d'export vidéo.",
      en: "The original, in Python (NumPy, Pillow, MoviePy), renders a vertical video offline from an image and a music track. Here it is rewritten in TypeScript to run in real time in the browser: Sobel edges on a canvas, springs, a Web Audio heartbeat and on-the-fly beat detection. No video export.",
    },
  },
  controls: {
    fr: "Choisir une forme ou charger une image (lue localement), régler le seuil, lancer le son ; le pointeur repousse les particules.",
    en: "Pick a shape or load an image (read locally), tune the threshold, start the sound; the pointer pushes particles away.",
  },
  tags: ["creative-coding", "canvas", "image", "web-audio"],
  accent: "coral",
};
