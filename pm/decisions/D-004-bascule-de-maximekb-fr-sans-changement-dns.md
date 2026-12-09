---
type: decision
id: D-004
titre: Bascule de maximekb.fr sans changement DNS
statut: acceptee
date: 2026-11-18
tickets: []
remplace: ""
---

# D-004 — Bascule de maximekb.fr sans changement DNS

## Contexte
DNS déjà chez Cloudflare (CNAME www vers Vercel), e-mails chez OVH

## Options envisagées
1. _Option A_ — avantages / inconvénients

## Décision
Réassignation des domaines de pfv-2 vers newbegin dans Vercel, redirection apex → www en 307 conservée ; pfv-2 gardé 30 jours

## Conséquences
Zéro modification DNS, e-mails non touchés ; retour arrière en 3 commandes
