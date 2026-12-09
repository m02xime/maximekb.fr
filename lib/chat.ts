/** Règles partagées par la route /api/chat et le client. Pures et testables. */

export const CHAT_LIMITS = {
  maxTurns: 10, // messages conservés dans l'historique envoyé
  maxChars: 500, // par message utilisateur
  maxAnswerChars: 4000, // par réponse renvoyée en historique
  rateWindowMs: 60_000,
  rateMax: 8, // requêtes par IP et par fenêtre
} as const;

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ChatRequest = { lang: "fr" | "en"; messages: ChatTurn[] };

/** Valide et normalise le corps d'une requête de chat. Renvoie null si invalide. */
export function parseChatRequest(body: unknown): ChatRequest | null {
  if (!body || typeof body !== "object") return null;
  const { lang, messages } = body as Record<string, unknown>;
  if (lang !== "fr" && lang !== "en") return null;
  if (!Array.isArray(messages) || messages.length === 0) return null;

  const turns: ChatTurn[] = [];
  for (const m of messages.slice(-CHAT_LIMITS.maxTurns)) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim();
    if (!text) return null;
    if (role === "user" && text.length > CHAT_LIMITS.maxChars) return null;
    turns.push({ role, content: role === "assistant" ? text.slice(0, CHAT_LIMITS.maxAnswerChars) : text });
  }
  // L'API exige un premier message utilisateur et un dernier message utilisateur.
  while (turns[0]?.role === "assistant") turns.shift();
  if (!turns.length || turns.at(-1)!.role !== "user") return null;
  return { lang, messages: turns };
}

/** Limiteur à fenêtre glissante, en mémoire (best effort : une instance serverless = un compteur). */
export function createRateLimiter(max: number = CHAT_LIMITS.rateMax, windowMs: number = CHAT_LIMITS.rateWindowMs) {
  const hits = new Map<string, number[]>();
  return function allow(key: string, now: number = Date.now()): boolean {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) for (const k of hits.keys()) if (k !== key) { hits.delete(k); break; }
    return true;
  };
}
