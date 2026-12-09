import type { DemoMeta } from "./_shared/types";
import { meta as snake } from "./snake/meta";
import { meta as partikul } from "./partikul/meta";
import { meta as donut } from "./donut/meta";
import { meta as universe } from "./universe/meta";
import { meta as chess } from "./chess/meta";
import { meta as imagepart } from "./imagepart/meta";

/** Fiches des démos seulement (aucun composant) : importable partout, y compris dans proxy.ts. */
export const DEMOS: DemoMeta[] = [snake, partikul, donut, universe, chess, imagepart];
export const DEMO_IDS = new Set(DEMOS.map((d) => d.id));
export const getDemo = (id: string) => DEMOS.find((d) => d.id === id);
