# Portfolio newBegin

Portfolio pro de m02xime : **full-stack produit + IA**. Pièce maîtresse : Nyxara (CRM/ERP). Décisions d'architecture : `pm/decisions/`.

## Stack
- Next.js 16 (App Router, RSC), React 19, TypeScript strict, Tailwind 4
- Contenu en MDX (`content/{fr,en}/`), i18n FR/EN par segment `[locale]`
- Déploiement Vercel, DNS Cloudflare (ancien site OVH à migrer)
- Chat « parle à mon CV » : API Claude côté serveur uniquement (`app/api/chat/route.ts`)

## Conventions
- Thèmes : tokens CSS sur `[data-theme]`, jamais de couleur en dur dans un composant.
- Toute chaîne visible passe par l'i18n ; une clé ajoutée en FR l'est aussi en EN.
- Une démo = un dossier `demos/<nom>/` autonome, chargé en dynamique (pas d'impact sur le LCP).
- Commits préfixés par le ticket : `T-003: ...`. Chaque commit indique sa vérification dans une ligne `Verified: e2e | unit | manual | none`.
- Aucune attribution à Claude dans les commits et les PR : pas de ligne `Co-Authored-By: Claude …`, `Claude-Session` ni « Generated with Claude Code ».
- Auteur et committer = le propriétaire du dépôt, jamais `Claude <noreply@anthropic.com>` : si `git config user.email` renvoie cette adresse, reprendre le nom et l'e-mail des commits humains existants (`git log --no-merges --format='%an <%ae>'`) et committer avec `git -c user.name="…" -c user.email="…" commit`.

## Vérification (obligatoire avant de dire « fini »)
1. Utiliser le skill `verify` : lancer le site et le parcourir comme un utilisateur.
2. `npm run check` (lint + types + tests) doit passer.
3. Après 3 tentatives ratées sur le même échec : s'arrêter et demander.
4. Tests flaky : interdit de réessayer en boucle ou d'ajouter des sleeps ; trouver la cause ou supprimer le test en expliquant pourquoi.

## Agents
- Lecture / recherche / logs : agents en `haiku` (`.claude/agents/`).
- Travail parallèle : un worktree par agent, fichiers disjoints, c'est le principal qui merge.
- Relecture : agent `reviewer` en contexte vierge, suit `REVIEW.md`.

## Non-objectifs
- Pas de CMS externe, pas de base de données pour le contenu.
- Pas de secret dans le code ni côté client.

Bonnes pratiques sources : `docs/bonnes-pratiques-claude.md`.
