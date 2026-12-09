"use client";

import { useSyncExternalStore } from "react";
import type { ThemeId } from "./themes";

/** Thème actif, lu sur <html data-theme> et suivi en direct. */
export function useTheme(): ThemeId {
  return useSyncExternalStore(
    (cb) => {
      const obs = new MutationObserver(cb);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => obs.disconnect();
    },
    () => (document.documentElement.dataset.theme as ThemeId | undefined) ?? "console",
    () => "console",
  );
}
