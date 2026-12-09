"use client";

import { lazy, Suspense } from "react";
import { DEMO_LOADERS } from "@/demos/registry";
import type { Locale } from "@/lib/i18n";
import { useTheme } from "@/lib/useTheme";

/** Un composant paresseux par démo, créé une seule fois au chargement du module. */
const LAZY = Object.fromEntries(Object.entries(DEMO_LOADERS).map(([id, load]) => [id, lazy(load)]));

/** Charge la démo côté navigateur uniquement (canvas, WebGL, Web Audio). */
export function DemoHost({ id, lang, loading }: { id: string; lang: Locale; loading: string }) {
  const theme = useTheme();
  const Demo = LAZY[id];
  if (!Demo) return null;
  return (
    <Suspense fallback={<div className="d-placeholder">{loading}</div>}>
      {/* Remonte la démo au changement de thème : elle relit les couleurs du nouveau thème. */}
      <Demo key={theme} lang={lang} />
    </Suspense>
  );
}
