---
type: theme
projet: newBegin
theme: agent-tui
nom_affiche: "Console" (FR) / "Console" (EN)
statut: valide
reference: "https://x.com/i/status/2121262061170692468 (vidéo, image locale ref/agent-tui-ref.jpg — non versionnée)"
---

# Thème « Console » (agent TUI)


![[ref/agent-tui-ref.jpg]]

## Ce qu'on reprend de la référence
Une interface de terminal qui *montre des agents en train de travailler* : on lit le site comme on regarde une session d'agents.
- Fond quasi noir, une fenêtre de terminal centrée (barre d'onglets, prompt `PS …>` en haut).
- **Grand titre en lettres pixel** épaisses, couleur corail, avec un contour/ombre décalé qui donne du relief.
- Tout en **monospace**, petits textes gris, labels en `·` séparateurs.
- **Panneaux à bords arrondis 1px**, chacun dans **sa couleur d'agent** (corail, violet, bleu, vert), le panneau actif reçoit un **halo** (glow) de sa couleur.
- **Connecteurs en pointillés** avec petits nœuds ronds entre panneaux (arbre d'agents).
- **Barres de progression** pleines comparatives (rouge vs violet) avec montants à droite.
- **Flux de logs** en bas : pastille de couleur + acteur + action + statut aligné à droite (vert/rouge/gris).
- **Champ de prompt** encadré avec curseur bloc clignotant, et une **status line** tout en bas.
- Animation : les états changent dans le temps (○ → ● , « waiting » → « failed again », compteur 0/3 → 2/3), le halo se déplace vers l'agent actif.

## Ce qu'on NE reprend PAS
Aucun logo, wordmark ou nom de produit Anthropic/Claude Code dans le visuel : le titre pixel est **MAXIME** (ou le monogramme choisi), les agents sont **les tiens**.

## Traduction en portfolio
| Élément de la référence | Dans le portfolio |
|---|---|
| Titre pixel « CLAUDE CODE » | `MAXIME` / `KOCK-BOUABID` en pixel corail, sous-titre « full-stack produit + IA » |
| Agent tree (4 lignes colorées) | Navigation : `● produit · Nyxara`, `● expérience · SI2P`, `● ia · agents & ML`, `● lab · démos` |
| Panneaux d'agents reliés | Section **Projets** : chaque projet = un panneau-agent, avec rôle, stack, statut ; reliés par des pointillés à « moi » au centre |
| Barres comparatives | Chiffres clés : années d'XP, dépôts, commits, modules Nyxara… |
| Flux de logs | **Timeline d'expérience** générée depuis des fiches (`● SI2P  orion · api  shipped`, `● perso  nyxara  +21 décisions`) |
| Champ de prompt | **Le chat « parle à mon CV »** : on tape dedans directement, réponse qui streame dans le flux de logs |
| Status line | Thème actif · langue · `Ctrl+K` · statut dispo |
| Halo qui se déplace | Suit la section visible au scroll / l'élément survolé |

## Tokens (proposition)
```css
[data-theme="console"]{
  --bg:#0B0B0D; --window:#101013; --panel:#131317; --line:#2A2A31;
  --ink:#E7E5E1; --muted:#8C8C96; --dim:#5A5A63;
  --a-coral:#E07A5F;   /* principal, titre, produit */
  --a-violet:#A98BF5;  /* IA / conseil */
  --a-blue:#5B9BEA;    /* expérience / vérif */
  --a-green:#4CC38A;   /* lab / succès */
  --ok:#4CC38A; --err:#EF6B6B;
  --radius:6px; --glow:0 0 0 1px var(--c), 0 0 24px -4px var(--c);
  --font:"JetBrains Mono","Berkeley Mono",ui-monospace,monospace;
  --display:"Silkscreen","Press Start 2P",monospace; /* + ombre décalée en couches */
}
```
Titre pixel : police pixel + `text-shadow` en 2–3 couches décalées (contour sombre + ombre corail foncé) pour le relief.

## Règles
- Contraste ≥ 4.5:1 pour tout texte courant (le gris `--muted` sur `--panel` est à vérifier).
- `prefers-reduced-motion` : pas de halo animé ni de flux qui défile, état final directement.
- Mobile : la fenêtre devient pleine largeur, l'arbre de panneaux passe en colonne, les connecteurs deviennent verticaux.
