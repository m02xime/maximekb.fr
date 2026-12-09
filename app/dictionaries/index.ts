import "server-only";
import type { Locale } from "@/lib/i18n";
import type fr from "./fr.json";

export type Dictionary = typeof fr;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  fr: () => import("./fr.json").then((m) => m.default),
  en: () => import("./en.json").then((m) => m.default),
};

export const getDictionary = (locale: Locale) => dictionaries[locale]();
