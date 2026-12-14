import type { Locale } from "@/lib/i18n";
import { commitsText, mrText } from "./activity";

/** Texte bilingue. Source : fiches personnelles, validées par Maxime. */
export type T = Record<Locale, string>;

export type Accent = "coral" | "blue" | "violet" | "green";

/** Projets perso : Nyxara en fait partie, sans être l'atout principal. */
export const projects = {
  count: 25,
  items: [
    { name: "mcp-lettrage", what: { fr: "serveur MCP + evals", en: "MCP server + evals" } },
    { name: "mcp-evals", what: { fr: "evals de serveurs MCP", en: "MCP server evals" } },
    { name: "fr-pseudonymizer", what: { fr: "pseudonymisation RGPD + Claude", en: "GDPR pseudonymization + Claude" } },
    { name: "laravel-mcp-list-changed", what: { fr: "paquet Laravel, notifications MCP", en: "Laravel package, MCP notifications" } },
    { name: "chesstrain", what: { fr: "analyse d'échecs Stockfish", en: "Stockfish chess analysis" } },
    { name: "wend", what: { fr: "agent local + RAG", en: "local agent + RAG" } },
    { name: "pix", what: { fr: "canvas temps réel", en: "real-time canvas" } },
    { name: "Nyxara", what: { fr: "CRM/ERP SaaS", en: "SaaS CRM/ERP" } },
    { name: "partikul", what: { fr: "visuels audio", en: "audio visuals" } },
  ] satisfies { name: string; what: T }[],
};

/**
 * Façon de travailler : les quatre temps du slogan, chacun avec ce qui le prouve.
 * Sources : GitLab SI2P (MR, documentation), dépôts Nyxara et newBegin (décisions, tests, règles d'agents).
 */
export const method: { id: string; accent: Accent; verb: T; how: T; proof: T }[] = [
  {
    id: "conception",
    accent: "coral",
    verb: { fr: "Je conçois", en: "I design" },
    how: {
      fr: "Je pars du métier : un ticket qui dit pourquoi et comment on saura que c'est fini, puis une décision d'architecture écrite quand un choix engage la suite.",
      en: "I start from the business need: a ticket that says why and how we'll know it's done, then a written architecture decision whenever a choice commits the future.",
    },
    proof: {
      fr: "22 décisions tracées sur Nyxara · tickets et décisions versionnés avec le code",
      en: "22 recorded decisions on Nyxara · tickets and decisions versioned with the code",
    },
  },
  {
    id: "livraison",
    accent: "blue",
    verb: { fr: "Je livre", en: "I ship" },
    how: {
      fr: "Par petites tranches : une branche feature ou hotfix, une merge request relue, une mise en production. Les gros chantiers sont découpés pour livrer chaque semaine.",
      en: "In small slices: a feature or hotfix branch, a reviewed merge request, a release. Big projects are cut so something ships every week.",
    },
    proof: {
      fr: `${mrText.fr} chez SI2P · cycle devis → facture livré en deux mois`,
      en: `${mrText.en} at SI2P · quote-to-invoice cycle shipped in two months`,
    },
  },
  {
    id: "verification",
    accent: "violet",
    verb: { fr: "Je vérifie", en: "I verify" },
    how: {
      fr: "Rien n'est « fini » sans preuve : tests automatisés, parcours réel dans le navigateur, et pour les données, des répétitions à blanc avant le vrai passage.",
      en: "Nothing is “done” without proof: automated tests, a real run in the browser, and for data, dry runs before the real thing.",
    },
    proof: {
      fr: "~1 000 tests sur Nyxara · migration de 1,58 M de lignes répétée deux fois · requêtes préparées sur Orion",
      en: "~1,000 tests on Nyxara · 1.58M-row migration rehearsed twice · prepared statements on Orion",
    },
  },
  {
    id: "ia",
    accent: "green",
    verb: { fr: "L'IA accélère", en: "AI speeds it up" },
    how: {
      fr: "Je travaille avec des agents IA, mais sous des règles écrites : ce qu'ils peuvent toucher, ce qu'ils doivent vérifier, et une relecture par un autre agent sans contexte avant chaque commit.",
      en: "I work with AI agents, but under written rules: what they may touch, what they must verify, and a review by a fresh agent before every commit.",
    },
    proof: {
      fr: "serveur MCP de l'ERP en production · ce site : règles d'agents, hooks qui lancent les tests, relecture automatique",
      en: "ERP MCP server in production · this site: agent rules, hooks that run the tests, automatic review",
    },
  },
];

export const experience = {
  company: "SI2P",
  since: "2021",
  summary: {
    fr: `ERP Orion · ${commitsText.fr} · serveur MCP · API Laravel · rémunération, facturation, sécurité`,
    en: `Orion ERP · ${commitsText.en} · MCP server · Laravel API · compensation, invoicing, security`,
  } satisfies T,
};

export const ai = {
  title: { fr: "serveur MCP de l'ERP · agents", en: "ERP MCP server · agents" } satisfies T,
  projects: "MCP · wend (RAG) · cerveau · Snake DQN",
};

export type Demo = { id: string; label: T };
export const demos: Demo[] = [
  { id: "snake", label: { fr: "snake ia", en: "snake ai" } },
  { id: "partikul", label: { fr: "audio", en: "audio" } },
  { id: "donut", label: { fr: "fourmis", en: "ants" } },
  { id: "universe", label: { fr: "univers", en: "universe" } },
  { id: "chess", label: { fr: "échecs ia", en: "chess ai" } },
  { id: "imagepart", label: { fr: "image", en: "image" } },
];

export type LogLine = { who: string; accent: Accent; what: T; status: T; ok?: boolean };
export const timeline: LogLine[] = [
  {
    who: "si2p",
    accent: "blue",
    what: { fr: "orion · serveur MCP en lecture seule, OAuth + audit", en: "orion · read-only MCP server, OAuth + audit" },
    status: { fr: "en production", en: "in production" },
    ok: true,
  },
  {
    who: "si2p",
    accent: "blue",
    what: { fr: "orion · moteur de rémunération variable 2026", en: "orion · 2026 variable-compensation engine" },
    status: { fr: "en production", en: "in production" },
    ok: true,
  },
  {
    who: "si2p",
    accent: "blue",
    what: { fr: "orion · requêtes préparées, contrôles d'accès", en: "orion · prepared statements, access control" },
    status: { fr: "sécurisé", en: "hardened" },
    ok: true,
  },
  {
    who: "ia",
    accent: "violet",
    what: { fr: "wend · agent local + RAG sur fichiers", en: "wend · local agent + file RAG" },
    status: { fr: "fait", en: "done" },
    ok: true,
  },
  {
    who: "lab",
    accent: "green",
    what: { fr: "snake DQN · agent TensorFlow + niveaux", en: "snake DQN · TensorFlow agent + levels" },
    status: { fr: "entraîné", en: "trained" },
    ok: true,
  },
  {
    who: "perso",
    accent: "coral",
    what: { fr: "nyxara · migration de 1,58 M de lignes, écart < 0,01 %", en: "nyxara · 1.58M-row migration, gap < 0.01%" },
    status: { fr: "réconciliée", en: "reconciled" },
    ok: true,
  },
];

export type Faq = { id: string; question: T; answer: T; source: T; match: RegExp };
export const faq: Faq[] = [
  {
    id: "end-to-end",
    question: { fr: "Quels projets as-tu menés de bout en bout ?", en: "Which projects did you build end to end?" },
    answer: {
      fr: "Chez SI2P : le serveur MCP qui permet d'interroger l'ERP Orion depuis Claude, le moteur de rémunération variable, l'API Laravel créée de zéro, et le cycle devis → facture livré en deux mois. En perso, une vingtaine de projets, de l'agent IA local au canvas temps réel.",
      en: "At SI2P: the MCP server that lets teams query the Orion ERP from Claude, the variable-compensation engine, the Laravel API built from scratch, and the quote-to-invoice cycle shipped in two months. On my own, about twenty projects, from a local AI agent to a real-time canvas.",
    },
    source: { fr: "voir · expérience", en: "see · experience" },
    match: /bout|end to end|seul|alone|projet|project|livr|ship/i,
  },
  {
    id: "ai",
    question: { fr: "Comment utilises-tu l'IA dans ton travail ?", en: "How do you use AI in your work?" },
    answer: {
      fr: "Un serveur MCP en lecture seule pour interroger l'ERP depuis Claude (OAuth, audit, cloisonné par société), des agents qui vérifient leur travail sous des règles écrites, un agent local avec RAG (wend), un Snake qui apprend par renforcement, et ce site.",
      en: "A read-only MCP server to query the ERP from Claude (OAuth, audit, scoped per company), agents that verify their own work under written rules, a local agent with RAG (wend), a Snake that learns by reinforcement, and this site.",
    },
    source: { fr: "voir · ia", en: "see · ai" },
    match: /\bia\b|\bai\b|agent|llm|claude|rag|ml/i,
  },
  {
    id: "method",
    question: { fr: "Comment travailles-tu ?", en: "How do you work?" },
    answer: {
      fr: "Ticket et décision écrite avant le code, petites merge requests relues, rien de « fini » sans tests ni parcours réel, et des agents IA encadrés par des règles et relus avant chaque commit.",
      en: "A ticket and a written decision before code, small reviewed merge requests, nothing “done” without tests and a real run, and AI agents bound by rules and reviewed before every commit.",
    },
    source: { fr: "voir · méthode", en: "see · method" },
    match: /travaill|work|méthode|method|process|organis|test|qualit/i,
  },
  {
    id: "stack",
    question: { fr: "Quelle est ta stack principale ?", en: "What is your main stack?" },
    answer: {
      fr: "Chez SI2P : PHP et MySQL sur l'ERP Orion, une API Laravel avec JWT que j'ai créée, un serveur MCP en Laravel 13. En perso : TypeScript (Next.js, React, Fastify), Python pour l'IA et le ML.",
      en: "At SI2P: PHP and MySQL on the Orion ERP, a Laravel JWT API I created, an MCP server in Laravel 13. On my own: TypeScript (Next.js, React, Fastify), Python for AI and ML.",
    },
    source: { fr: "voir · expérience", en: "see · experience" },
    match: /stack|techno|langag|language|php|laravel|typescript|javascript|node|react|next|sql|python/i,
  },
];

export function answerFor(question: string): Faq {
  return faq.find((f) => f.match.test(question)) ?? faq[0]!;
}
