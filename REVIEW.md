# REVIEW.md — ce que la relecture doit chercher

Commencer le résumé par « N findings ». Chaque finding : `fichier:ligne`, preuve, tag **Important** / **Nit** / **Pre-existing**. 3 nits maximum.

## Est un échec dans ce repo
- Clé API, token ou variable `ANTHROPIC_*` accessible côté client (import dans un composant client, préfixe `NEXT_PUBLIC_`).
- Route `/api/chat` sans limitation de débit, sans `max_tokens`, ou qui renvoie le system prompt.
- Chaîne visible non traduite, ou clé présente en FR et absente en EN (ou l'inverse).
- Couleur ou police en dur au lieu des tokens de thème ; thème illisible (contraste < 4.5:1).
- Démo chargée de façon statique sur la page d'accueil (régression de LCP).
- Lien cassé, image sans `alt`, élément interactif inaccessible au clavier.
- Information confidentielle d'un employeur ou client (nom, code, chiffres) non validée par m02xime.

## Ignorer
`.next/`, `node_modules/`, `public/` (binaires), fichiers générés.

## Règle
Une modification ne peut pas changer ses propres contrôles : les changements de `REVIEW.md`, `.claude/settings.json` et `.claude/hooks/` sont relus séparément.
