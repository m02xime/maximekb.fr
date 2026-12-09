---
type: decision
id: D-003
titre: "Démos inconnues : 404 servi par le proxy"
statut: acceptee
date: 2026-11-18
tickets: []
remplace: ""
---

# D-003 — Démos inconnues : 404 servi par le proxy

## Contexte
Sous cacheComponents, le squelette statique de /lab/[demo] part en 200 avant notFound() ; dynamicParams est interdit et NextResponse.rewrite ignore status

## Options envisagées
1. _Option A_ — avantages / inconvénients

## Décision
proxy.ts refuse les ids absents de demos/catalog.ts et sert la page Lab avec un statut 404 ; la page lit params hors Suspense avec instant = false

## Conséquences
Une démo inconnue renvoie un vrai 404 utile (liste des démos). catalog.ts doit rester sans composant pour être importable dans le proxy.
