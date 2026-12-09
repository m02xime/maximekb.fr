import type { Locale } from "@/lib/i18n";

export type T = Record<Locale, string>;

/** Ce que chaque démo reçoit de la page qui l'héberge. */
export type DemoProps = { lang: Locale };

/** Fiche d'une démo : écrite dans demos/<id>/meta.ts par la démo elle-même. */
export type DemoMeta = {
  id: string;
  title: T;
  pitch: T; // une phrase : ce qu'on voit / ce qu'on fait
  origin: { project: string; note: T; repo?: string }; // projet d'origine dans D:\games, ce qui a changé au portage, dépôt public éventuel
  controls: T; // comment jouer, une ligne
  tags: string[];
  accent: "coral" | "blue" | "violet" | "green";
};
