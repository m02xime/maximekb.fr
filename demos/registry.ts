import type { ComponentType } from "react";
import type { DemoProps } from "./_shared/types";

export { DEMOS, DEMO_IDS, getDemo } from "./catalog";
/** Chargement à la demande : le code d'une démo n'est téléchargé que sur sa page. */
export const DEMO_LOADERS: Record<string, () => Promise<{ default: ComponentType<DemoProps> }>> = {
  snake: () => import("./snake"),
  partikul: () => import("./partikul"),
  donut: () => import("./donut"),
  universe: () => import("./universe"),
  chess: () => import("./chess"),
  imagepart: () => import("./imagepart"),
};

