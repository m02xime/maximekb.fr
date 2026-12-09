export const THEME_STORAGE_KEY = "mkb.theme";

export type ThemeId = "console" | "neural" | "lab";
export const THEMES: { id: ThemeId; ready: boolean }[] = [
  { id: "console", ready: true },
  { id: "neural", ready: true },
  { id: "lab", ready: true },
];

/** Change le thème actif et le mémorise (côté navigateur uniquement). */
export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // stockage indisponible (navigation privée) : le thème reste pour la session
  }
}
