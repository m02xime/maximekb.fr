/** Web Worker : calcule le coup de l'IA hors du thread de l'interface. */
import { runRequest, type AiRequest, type AiResponse } from "./ai";

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<AiRequest>) => void) | null;
  postMessage: (msg: AiResponse) => void;
};

scope.onmessage = (e) => {
  scope.postMessage(runRequest(e.data));
};
