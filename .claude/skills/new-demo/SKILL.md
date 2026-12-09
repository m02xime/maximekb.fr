---
name: new-demo
description: Crée une démo jouable isolée (ex. snake-dqn, particules, fourmis) dans demos/<nom>/, prête à être développée en parallèle par un agent.
---
# Nouvelle démo

1. Créer `demos/<nom>/` contenant : `index.tsx` (composant client par défaut, canvas/WebGL), `meta.ts` (titre FR/EN, description, projet d'origine dans D:\games, tags), `README.md`.
2. Aucune dépendance vers un autre dossier `demos/` ; seulement `lib/` et les tokens de thème.
3. La démo lit les couleurs depuis les variables CSS du thème actif et respecte `prefers-reduced-motion` (pause par défaut).
4. Enregistrer la démo dans `demos/registry.ts` (import dynamique, `ssr: false`).
5. Ajouter une ligne au feature map du skill `verify` et un test e2e qui ouvre la démo.
