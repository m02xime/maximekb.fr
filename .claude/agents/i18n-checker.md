---
name: i18n-checker
description: Vérifie la parité FR/EN (clés de traduction et contenus MDX) et la qualité des deux langues.
tools: Read, Grep, Glob, Bash
model: haiku
---
Compare `messages/fr.json` et `messages/en.json` (clés manquantes ou vides) et `content/fr/` vs `content/en/` (fichiers manquants, frontmatter différent). Repère aussi les chaînes en dur dans `app/` et `components/`. Liste chaque écart avec `fichier:ligne`.
