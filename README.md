# maximekb.fr

Source code of [maximekb.fr](https://maximekb.fr), my portfolio as a full-stack developer working on business software and AI (MCP servers, agents).

It is a small product in its own right: bilingual (FR/EN), themed, tested, and built with AI coding agents under written rules.

## What's inside

- **"Talk to my CV" chat**: a server-side route on the Claude API (`app/api/chat/route.ts`), with a fixed system prompt, low `max_tokens`, rate limiting, and no key ever exposed to the client.
- **6 playable AI demos**, each one a self-contained folder under `demos/`, loaded dynamically so the home page stays fast:
  - Snake learning by reinforcement (Q-learning)
  - chess against a negamax alpha-beta AI running in a Web Worker
  - an ecosystem simulation in Three.js
  - audio-reactive particles with drop detection (Web Audio)
  - an image redrawn by thousands of particles
  - ants vs mites, with pheromone trails and emergent behaviour
- **Command palette** (`Ctrl+K`), **themes** driven only by CSS tokens, and **Open Graph images** generated per language.
- **i18n by route segment** (`[lang]`): every visible string exists in both French and English, and a test enforces it.

## Stack

Next.js 16 (App Router, React Server Components) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Three.js · Anthropic SDK · Vitest · Playwright · Vercel

## Quality

```bash
npm ci
npm run check     # lint + types + 100+ unit tests
npm run test:e2e  # Playwright, against a real server
```

- **Unit tests** cover the demos' invariants (no NaN particles, bounded populations, an MLP that really learns XOR), i18n parity, theme tokens, and the facts shown on the CV, so a rounded number can never exceed its source.
- **End-to-end tests** cover navigation, contact, sharing and Open Graph images.

## Working with AI agents

This repository is developed with Claude Code, under rules written in the repository itself:

| File | Role |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Conventions, and the definition of "done": run the site, then `npm run check` must pass |
| [`REVIEW.md`](REVIEW.md) | What an automated review must flag (secrets on the client, untranslated strings, hard-coded colours, LCP regressions…) |
| [`.claude/`](.claude) | Sub-agents (explorer, reviewer, i18n checker), a `verify` skill, and a Stop hook that runs the checks before an agent can claim it is finished |
| [`pm/decisions/`](pm/decisions) | Architecture decision records |

## Run locally

```bash
npm ci
npm run dev
```

The chat is disabled unless `ANTHROPIC_API_KEY` is set in the server environment. Everything else works without any key.

## License

The **code** is released under the [MIT license](LICENSE).

The **personal content** is not covered by that license and may not be reused: texts, CV, career facts and the knowledge base of the chat (`content/`, `app/dictionaries/`).

---

Maxime Kock-Bouabid · Rouen, France · [maximekb.fr](https://maximekb.fr) · [LinkedIn](https://www.linkedin.com/in/maxime-kock-bouabid/)
