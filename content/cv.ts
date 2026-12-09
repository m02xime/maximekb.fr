import { commitsText, mrText } from "./activity";
import type { T } from "./profile";

/**
 * CV web (FR/EN). Mêmes faits que la base du chat (content/knowledge.ts) :
 * pas de nom de client, chiffres tirés de GitLab et des dépôts.
 */
export const cv = {
  name: "Maxime Kock-Bouabid",
  title: { fr: "Développeur full-stack · produit + IA", en: "Full-stack developer · product + AI" } satisfies T,
  location: { fr: "Rouen · remote ou hybride", en: "Rouen, France · remote or hybrid" } satisfies T,
  summary: {
    fr: `Je conçois des logiciels métier solides — ERP, API, facturation, sécurité — et je leur ajoute une couche IA utile, comme le serveur MCP qui permet d'interroger l'ERP depuis Claude. Cinq ans et ${commitsText.fr} sur un ERP en production, une vingtaine de projets perso (IA, temps réel, 3D, SaaS), et une méthode : décider par écrit, livrer en petites tranches, tout prouver par des tests.`,
    en: `I build solid business software — ERP, APIs, invoicing, security — and add an AI layer that actually helps, like the MCP server that lets teams query the ERP from Claude. Five years and ${commitsText.en} on a production ERP, about twenty side projects (AI, real-time, 3D, SaaS), and a method: decide in writing, ship in small slices, prove everything with tests.`,
  } satisfies T,
  experience: [
    {
      role: { fr: "Développeur full-stack", en: "Full-stack developer" } satisfies T,
      org: "SI2P",
      orgNote: {
        fr: "réseau d'organismes de formation en sécurité · alternance de nov. 2021 à août 2025, puis CDI depuis le 30 août 2025",
        en: "network of safety-training organisations · work-study from Nov 2021 to Aug 2025, then permanent contract since 30 Aug 2025",
      } satisfies T,
      period: { fr: "nov. 2021 → aujourd'hui", en: "Nov 2021 → present" } satisfies T,
      points: [
        {
          fr: `Contributeur principal de l'ERP interne Orion (PHP, MySQL multi-bases) : ${commitsText.fr} et ${mrText.fr} en cinq ans.`,
          en: `Lead contributor to the in-house Orion ERP (PHP, multi-database MySQL): ${commitsText.en} and ${mrText.en} over five years.`,
        },
        {
          fr: "Serveur MCP de l'ERP (2026) : conception et déploiement d'un serveur MCP en lecture seule pour que les équipes interrogent l'ERP depuis Claude. Multi-utilisateurs et cloisonné par société, avec OAuth, jetons révocables, journal d'audit et tables sensibles interdites (Laravel 13, laravel/mcp, Sanctum).",
          en: "ERP MCP server (2026): designed and shipped a read-only MCP server so teams can query the ERP from Claude. Multi-user and scoped per company, with OAuth, revocable tokens, an audit log and blocked sensitive tables (Laravel 13, laravel/mcp, Sanctum).",
        },
        {
          fr: "Application de ticketing interne (2026) : Laravel 13, notifications push, et un serveur MCP pour traiter les tickets avec un agent.",
          en: "Internal ticketing app (2026): Laravel 13, push notifications, and an MCP server so an agent can work through tickets.",
        },
        {
          fr: "Moteur de rémunération variable : primes par profil, versionné chaque année, régularisations et export paie.",
          en: "Variable-compensation engine: per-profile bonuses, versioned yearly, adjustments and payroll export.",
        },
        {
          fr: "Chaîne facturation et trésorerie : relances, TVA, affacturage, synchronisation et lettrage avec un outil de trésorerie.",
          en: "Invoicing and treasury pipeline: dunning, VAT, factoring, sync and reconciliation with a treasury tool.",
        },
        {
          fr: "API REST Laravel + JWT créée de zéro (2022) pour ouvrir l'ERP aux applications clientes.",
          en: "Laravel + JWT REST API built from scratch (2022) to open the ERP to client apps.",
        },
        {
          fr: "Sécurité et performance : requêtes préparées, contrôles d'accès, nettoyage de code mort, index SQL.",
          en: "Security and performance: prepared statements, access control, dead-code cleanup, SQL indexes.",
        },
      ] satisfies T[],
    },
  ],
  education: [
    {
      degree: {
        fr: "Master Expert en informatique et systèmes d'information",
        en: "Master's degree, IT and information systems expert",
      } satisfies T,
      school: "Need for School",
      note: { fr: "en alternance", en: "work-study" } satisfies T,
      period: "2023 – 2025",
    },
    {
      degree: { fr: "Licence développeur web", en: "Bachelor's degree, web developer" } satisfies T,
      school: "NFactory School",
      note: { fr: "ancien nom de Need for School", en: "former name of Need for School" } satisfies T,
      period: "2020 – 2023",
    },
  ],
  projects: [
    {
      name: "mcp-lettrage",
      url: "https://github.com/m02xime/mcp-lettrage",
      what: {
        fr: "Serveur MCP public de lettrage bancaire (rapprocher paiements et factures) : TypeScript, PostgreSQL, hébergé sur Railway, données fictives. Evals sur 54 cas : sans outil 100 %, outils v1 92,6 %, outils v2 100 % pour un coût par cas 2,6× plus bas.",
        en: "Public MCP server for bank reconciliation (matching payments to invoices): TypeScript, PostgreSQL, hosted on Railway, synthetic data. Evals on 54 cases: no tools 100%, tools v1 92.6%, tools v2 100% at a 2.6× lower cost per case.",
      } satisfies T,
    },
    {
      name: "wend · cerveau",
      what: {
        fr: "Agent IA local avec RAG et boucle d'outils (FastAPI, Ollama) ; hub de veille IA avec playground LLM (Next.js).",
        en: "Local AI agent with RAG and a tool loop (FastAPI, Ollama); AI watch hub with an LLM playground (Next.js).",
      } satisfies T,
    },
    {
      name: "pix",
      what: {
        fr: "Canvas de pixels collaboratif en temps réel sur un monde infini, avec comptes, double authentification et anti-spam (Node.js, Socket.io).",
        en: "Real-time collaborative pixel canvas on an infinite world, with accounts, two-factor auth and anti-spam (Node.js, Socket.io).",
      } satisfies T,
    },
    {
      name: "Nyxara",
      what: {
        fr: "CRM/ERP SaaS multi-organisations en TypeScript (Fastify, PostgreSQL, React) : isolation des données par la base, ~1 000 tests, migration de 1,58 M de lignes réconciliée.",
        en: "Multi-tenant SaaS CRM/ERP in TypeScript (Fastify, PostgreSQL, React): database-level isolation, ~1,000 tests, 1.58M-row migration reconciled.",
      } satisfies T,
    },
    {
      name: "creative coding",
      what: {
        fr: "Visuels audio-réactifs, simulation de fourmis, monde 3D low-poly, IA d'échecs et Snake par renforcement — six sont jouables sur ce site.",
        en: "Audio-reactive visuals, an ant simulation, a low-poly 3D world, a chess AI and a reinforcement-learning Snake — six are playable on this site.",
      } satisfies T,
    },
    {
      name: "maximekb.fr",
      what: {
        fr: "Ce portfolio : Next.js 16, chat sur l'API Claude, trois thèmes dont un vrai réseau de neurones, tests unitaires et de bout en bout.",
        en: "This portfolio: Next.js 16, Claude API chat, three themes including a real neural network, unit and end-to-end tests.",
      } satisfies T,
    },
  ],
  skills: [
    { k: { fr: "Langages", en: "Languages" } satisfies T, v: { fr: "PHP · TypeScript / JavaScript · Python · SQL", en: "PHP · TypeScript / JavaScript · Python · SQL" } satisfies T },
    { k: { fr: "Back", en: "Back end" } satisfies T, v: { fr: "Laravel · Fastify · Node.js · FastAPI · REST · JWT · OAuth · MySQL · PostgreSQL", en: "Laravel · Fastify · Node.js · FastAPI · REST · JWT · OAuth · MySQL · PostgreSQL" } satisfies T },
    { k: { fr: "Front", en: "Front end" } satisfies T, v: { fr: "React · Next.js · Tailwind CSS", en: "React · Next.js · Tailwind CSS" } satisfies T },
    { k: { fr: "Qualité", en: "Quality" } satisfies T, v: { fr: "Vitest · Playwright · Docker · GitLab CI · merge requests", en: "Vitest · Playwright · Docker · GitLab CI · merge requests" } satisfies T },
    { k: { fr: "IA", en: "AI" } satisfies T, v: { fr: "Serveurs MCP · développement agentique (Claude Code, Cursor) · agents et outils · RAG · Ollama · API Claude · DQN / Q-learning", en: "MCP servers · agentic development (Claude Code, Cursor) · agents & tools · RAG · Ollama · Claude API · DQN / Q-learning" } satisfies T },
  ],
};
