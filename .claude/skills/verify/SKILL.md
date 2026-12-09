---
name: verify
description: Lance le portfolio et le teste de bout en bout comme un utilisateur. À utiliser avant tout commit et avant de dire qu'une tâche est finie.
---
# Vérifier le portfolio

1. `npm run check` (lint + types + tests unitaires/propriétés). Si échec : corriger, max 3 rounds, puis demander à l'humain.
2. Démarrer le serveur via `preview_start` (config `dev` de `.claude/launch.json`, port 3000).
3. Dans le navigateur intégré, parcourir le **feature map** ci-dessous en FR puis en EN, et pour chaque thème :
   - Accueil : le hero s'affiche, aucun message d'erreur en console.
   - `Ctrl+K` ouvre la palette ; taper « nyxara » puis Entrée ouvre la page du projet.
   - Sélecteur de thème : chaque thème change `data-theme` sur `<html>` et reste lisible.
   - Bascule FR/EN : l'URL change de préfixe, aucun texte non traduit.
   - Page Projets : chaque carte ouvre sa page ; les démos se chargent seulement quand on les ouvre.
   - Chat CV : poser « Quelle est ton expérience avec Next.js ? » → réponse en streaming, citant des projets réels ; poser une question hors sujet → refus poli.
   - Image de partage : `/fr/opengraph-image/card` et `/en/...` affichent la carte Console 1200×630 ; `og:image` et `twitter:card=summary_large_image` présents sur l'accueil et le CV.
   - Mobile (375×812) : pas de défilement horizontal, menu utilisable.
4. `npm run test:e2e` (Playwright) pour figer ces parcours.
5. Rapporter : ce qui a été vérifié, captures des échecs, et ce qui n'a PAS pu l'être.
6. Ajouter `Verified: e2e` (ou le niveau réel) dans le message de commit.

Mettre à jour ce feature map dès qu'une fonctionnalité est ajoutée.
