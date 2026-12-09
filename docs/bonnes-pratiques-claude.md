---
type: doc
projet: newBegin
source: "@ClaudeDevs + claude.dev/blog (lu le 2026-11-17)"
---

# Bonnes pratiques Claude Code appliquées à newBegin


## Vérification — [article](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/)
- Vérifier = **lancer le site** et le parcourir → skill `.claude/skills/verify` (feature map = rubrique de notation).
- Priorité aux tests **E2E** (Playwright), puis **property tests** (fast-check : parité i18n, aller-retour des thèmes, slugs).
- 3 échecs sur la même chose → on s'arrête et on demande.
- Flaky interdit : pas de retry ni de sleep ; cause trouvée ou test supprimé avec justification.
- Hook `Stop` → `npm run check` ; ligne `Verified:` dans chaque commit.
- Une modification ne touche pas ses propres contrôles (`REVIEW.md` lu depuis la base).
- Chaque raté récurrent devient une règle (`CLAUDE.md`, `REVIEW.md`, lint) ; on élague régulièrement.

## Relecture — [article](https://claude.dev/blog/solving-code-review-at-anthropic/)
- Agent `reviewer` en contexte vierge + `/code-review` avant PR ; `REVIEW.md` définit l'échec, 3 nits max, tags Important/Nit/Pre-existing.
- Template de PR : Testing / Risk / How to revert.

## Multi-agents — [article](https://claude.dev/blog/safely-scaling-multi-agent-teams-with-fable-5-2/)
- Un worktree par agent, fichiers disjoints (une démo = un dossier), le principal merge.
- Pas de secrets dans l'environnement des agents.

## Modèles et effort — [modèles](https://claude.dev/blog/which-claude-model-should-you-build-with/) · [effort](https://claude.dev/blog/spending-your-effort/)
- Chat du site : **Sonnet 5.5**, effort `low`/`medium` explicite, system prompt figé (cache), historique en ajout seul, `max_tokens` bas, rate limit.
- Agents de lecture en `haiku` ; construction en effort bas, vérification en effort haut.
- Escalade : d'abord donner un moyen de vérifier, puis l'effort, puis le modèle.

## Evals du chat — [article](https://claude.dev/blog/automating-eval-design-and-hillclimbing/)
- `evals/chat/` : 20–50 vraies questions FR/EN + injections + hors sujet ; grader à affirmations vérifiables ; split train/test.

## Autres
- **Code Mode** (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`) : terminal uniquement, pas l'app desktop.
- **Mods** : thèmes et garde-fous pour Claude Code desktop (piste : mod « blast radius » sur `vercel --prod`).

## Implémenté dans le repo
`CLAUDE.md` · `REVIEW.md` · `.claude/settings.json` (deny + hook Stop) · `.claude/hooks/check.mjs` · `.claude/agents/{reviewer,explorer,i18n-checker}.md` · `.claude/skills/{verify,new-demo}` · `.github/pull_request_template.md` · `.mcp.json`
