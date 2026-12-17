import "server-only";
import { commitsText, mrText, proHeadline } from "./activity";

/**
 * Base de connaissances du chat « parle à mon CV ».
 * Rédigée à partir de fiches personnelles, sans nom de client ni donnée interne.
 * Relue et validée par Maxime le 2026-11-18 (SI2P, Orion, Insepro, chiffres GitLab publiables).
 * Texte figé : ne rien y injecter de variable (date, requête…) pour garder le cache de prompt.
 * Seules exceptions : les chiffres arrondis de content/activity.ts, constants au build.
 */
export const KNOWLEDGE = `
# Maxime Kock-Bouabid — profil

Développeur full-stack, positionné « produit + IA » : il conçoit des logiciels métier solides et leur ajoute une couche IA utile. Basé à Rouen, ouvert au remote ou à l'hybride. Site : maximekb.fr. GitHub : github.com/m02xime.

## Expérience professionnelle — SI2P (novembre 2021 → aujourd'hui)
SI2P est un réseau d'organismes de formation en sécurité (incendie, SSIAP, CACES, prévention). Maxime y est développeur full-stack dans une petite équipe interne, et le contributeur principal de l'ERP interne. Contrat : en alternance de novembre 2021 à août 2025, puis en CDI depuis le 30 août 2025.
- ERP Orion (PHP, MySQL multi-bases, JavaScript) : ${commitsText.fr} et ${mrText.fr} en cinq ans. Il couvre la chaîne métier complète : devis, planning des formations, inscriptions, convocations, émargement électronique, attestations, facturation, règlements et relances, rémunération variable, statistiques, exports paie et comptabilité.
- Serveur MCP de l'ERP (2026) : Maxime a conçu et déployé un serveur MCP (Model Context Protocol) en lecture seule pour que les équipes interrogent l'ERP depuis Claude. Multi-utilisateurs et cloisonné par société, avec OAuth, jetons révocables, journal d'audit et tables sensibles interdites (Laravel 13, laravel/mcp, Sanctum). Il ne publie ni code ni détail interne de ce serveur.
- Application de ticketing interne (2026) : Laravel 13, notifications push, et un serveur MCP pour traiter les tickets avec un agent.
- Réalisations phares sur Orion : le moteur de rémunération variable (primes par profil, versionné chaque année, régularisations, export paie) ; la chaîne facturation et trésorerie (relances, frais de dossier, TVA, interco, affacturage, synchronisation avec un outil de trésorerie et lettrage) ; l'intégration de l'émargement électronique ; le Passeport Prévention avec gestion du consentement ; un chantier sécurité (requêtes préparées contre les injections SQL, contrôles d'accès, suppression de dizaines de scripts morts) et performance (index SQL).
- API REST Laravel avec authentification JWT, créée de zéro en 2022 (environ 139 commits) : elle ouvre l'ERP aux applications clientes, avec documentation Swagger.
- Insepro (2023, environ 174 commits) : refonte du cycle commercial complet devis → bon → commande → stock → facture, livrée en deux mois.
- Méthode : branches feature/hotfix, merge requests relues, documentation, GitLab CI.

## Formation
- Master Expert en informatique et systèmes d'information, Need for School, en alternance (2023–2025).
- Licence développeur web, NFactory School (2020–2023). NFactory School est l'ancien nom de Need for School.

## Projets personnels
Une vingtaine de projets perso depuis 2023 (25) : 10 en IA/ML, 5 en creative coding, 5 outils, 4 produits web, 1 jeu. Aucun n'est « le » projet phare : l'atout principal de Maxime reste son expérience en production chez SI2P et sa façon de travailler. Nyxara est le plus gros d'entre eux.

### mcp-lettrage (2026)
Serveur MCP public de lettrage bancaire : rapprocher chaque paiement reçu des factures qu'il règle, malgré les libellés tronqués par la banque, les références erronées, les virements qui règlent plusieurs factures, les escomptes, les avoirs déduits et les paiements par une maison mère.
- Stack : TypeScript (SDK MCP officiel), PostgreSQL (pg_trgm, unaccent), données entièrement fictives générées à partir d'une graine fixe. Outils en lecture seule : l'agent propose, un humain valide.
- En ligne sur Vercel, avec une base PostgreSQL Neon : https://mcp-lettrage.vercel.app/mcp (à ajouter comme connecteur personnalisé dans claude.ai). Code : https://github.com/m02xime/mcp-lettrage.
- Suite d'evals sur 54 cas, notés par du code : sans outil (tout le grand livre dans le prompt) 100 %, outils v1 92,6 %, outils v2 100 % pour un coût par cas 2,6 fois plus bas. Les evals ont montré que v1 échouait en silence sur les avoirs déduits, corrigé en v2. Ce banc d'essai est devenu un outil à part entière : mcp-evals.

### mcp-evals (2026)
Outil open source en TypeScript (CLI et paquet npm @m02xime/mcp-evals) qui mesure si un serveur MCP améliore vraiment un agent : les mêmes cas sont joués sans outil et avec un ou plusieurs serveurs MCP (stdio ou HTTP), sur plusieurs passes par cas.
- Notation en code (assertions sur la réponse et sur les appels d'outils) et LLM juge optionnel pour ce que le code ne peut pas vérifier. Mesures : taux de réussite, coût, latence et variance entre passes, dans un rapport Markdown qui compare chaque configuration à la référence, cas par cas.
- Exemple : sur les 54 cas de mcp-lettrage, contre le serveur hébergé, avec Claude Haiku : outils v1 86,4 %, outils v2 99,4 %. Il a aussi détecté qu'une limite de débit du serveur hébergé simulait une régression (v2 tombée à 86 %) : l'outil compte désormais les erreurs d'outil et avertit en tête du rapport quand elles peuvent venir de l'infrastructure.
- Paquet npm : https://www.npmjs.com/package/@m02xime/mcp-evals. Code : https://github.com/m02xime/mcp-evals.

### fr-pseudonymizer (2026)
Pseudonymisation RGPD de textes français en Python, avant d'envoyer un ticket, un e-mail RH ou une note médicale à un LLM tiers ou à un entrepôt de données. Licence MIT.
- Des règles avec clé de contrôle (modulo 97, Luhn) détectent le NIR, l'IBAN, la carte bancaire, l'e-mail et le téléphone. Claude, en sorties structurées, détecte ce qui demande du contexte : noms, adresses, dates de naissance et données de santé (article 9 du RGPD).
- Un mode hybride masque les identifiants en local avant tout appel au modèle : le NIR et l'IBAN ne sont jamais envoyés. Les placeholders sont stables et réversibles (on peut restaurer les valeurs dans la réponse d'un LLM).
- Stack : Python 3.12, uv, mypy strict, ruff, pytest (34 tests), CLI Typer, API FastAPI, GitHub Actions.
- Evals reproductibles sur 150 documents synthétiques (778 entités), modèles en effort « low » : règles seules 45,1 % des entités masquées et 5,3 % de documents sans fuite ; Haiku 5.5 96,5 % / 85,3 % (0,20 $ pour 1 000 documents) ; Sonnet 5.5 98,6 % / 92,7 % (4,04 $) ; Opus 5.5 100 % / 100 %, F1 0,997 (8,10 $) ; hybride Opus 100 % / 100 % pour 6,79 $, environ 16 % moins cher. La CI régénère le corpus et recalcule les scores à chaque push, sans appeler l'API.
- Code : https://github.com/m02xime/fr-pseudonymizer.

### laravel-mcp-list-changed (2026)
Paquet Laravel open source publié sur Packagist (m02xime/laravel-mcp-list-changed, v1.0.0, licence MIT) : les serveurs laravel/mcp préviennent les clients connectés quand leurs outils, prompts ou ressources changent (notifications MCP list_changed sur subscriptions/listen). Par défaut, un client garde l'ancienne liste d'outils jusqu'à expiration de son cache ou reconnexion.
- Né d'une pull request de Maxime au paquet officiel laravel/mcp (PR #436, pour l'issue #355). Les mainteneurs ont préféré garder le cœur léger et lui ont suggéré de la publier en paquet séparé, ce qu'il a fait.
- Opt-in et sans patcher le cœur : un trait StreamsListChanged surcharge Server::start() et remplace subscriptions/listen via l'API publique Server::addMethod().
- Respecte la spécification MCP 2026-07-28 : le serveur n'acquitte et n'envoie que les notifications demandées par le client et déclarées par le serveur, chacune avec son identifiant d'abonnement.
- HTTP uniquement (stdio garde le comportement d'origine) ; pensé pour les runtimes longue durée (Octane, FrankenPHP, Swoole), pas pour PHP-FPM.
- Qualité : Pest et Orchestra Testbench, PHPStan niveau max, Pint ; CI GitHub Actions sur 12 combinaisons (PHP 8.3 à 8.5, Laravel 12 et 13, dépendances minimales ou à jour).
- Code : https://github.com/m02xime/laravel-mcp-list-changed. Paquet : https://packagist.org/packages/m02xime/laravel-mcp-list-changed.

### chesstrain (2026)
Échiquier d'analyse d'échecs qui tourne entièrement dans le navigateur, avec Stockfish 19 compilé en WebAssembly. JavaScript en modules ES, sans framework, sans bundler ni dépendance (environ 5 500 lignes). Licence GPL-3.0.
- Revue de partie : chaque coup est classé (de « brillant » à « gaffe ») selon la probabilité de gain qu'il fait perdre, la méthode de lichess, avec la précision de chaque joueur et un graphique d'évaluation. Explications en clair : « perd la dame après Fxf7+ », « permet un mat en 2 ».
- Bibliothèque des parties dans le navigateur (IndexedDB) avec statistiques : précision, erreurs par phase de jeu, ouvertures. Import des dernières parties depuis lichess ou chess.com.
- Entraînement : chaque erreur devient un exercice, revu en répétition espacée (boîtes de Leitner). Partie contre Stockfish depuis n'importe quelle position, et « devine le coup ».
- Export PGN, FEN, image PNG et GIF animé. Code : https://github.com/m02xime/chesstrain.

### Nyxara (2026)
CRM/ERP SaaS multi-organisations, conçu et construit par Maxime en TypeScript.
- Stack : Node.js 24, Fastify 5, Drizzle ORM, PostgreSQL (PGlite pour les tests), Zod partagé entre front et API, React 19, Vite, TanStack Query, Playwright, Vitest, Docker.
- Une quarantaine de modules : CRM (entreprises, contacts, pipeline), catalogue et TVA datée, devis, factures et avoirs, règlements et lettrage, relances, exports comptables, facture électronique (Factur-X, UBL, CII), achats avec circuit d'approbation, remises à deux niveaux, rémunération variable, module formation (sessions, planning, émargement par QR code, certifications vérifiables), RGPD (export, effacement, conservation), recherche plein texte, imports en tâche de fond.
- Sécurité : isolation stricte entre organisations garantie jusque dans la base (clés étrangères composites), journal d'audit en ajout seul, sessions serveur, double authentification TOTP, limitation de débit.
- Qualité : environ 990 tests d'API et 69 tests de bout en bout, 46 migrations SQL versionnées, vérification complète avant chaque push.
- Migration de données : 1,58 million de lignes réelles converties et réconciliées à moins de 0,01 % d'écart, en deux répétitions à blanc.
- Pilotage : 22 décisions d'architecture tracées, tickets et bilans versionnés avec le code ; développé avec un agent IA (Claude) sous des règles écrites et vérifiées.

## Façon de travailler
- Je conçois : il part du besoin métier ; un ticket qui dit pourquoi et comment on saura que c'est fini, puis une décision d'architecture écrite quand un choix engage la suite (22 décisions tracées sur Nyxara, tickets et décisions versionnés avec le code).
- Je livre : par petites tranches, branche feature/hotfix, merge request relue, mise en production (${mrText.fr} chez SI2P ; le cycle devis → facture d'Insepro livré en deux mois).
- Je vérifie : rien n'est « fini » sans preuve — tests automatisés, parcours réel dans le navigateur, répétitions à blanc pour les migrations de données (~1 000 tests sur Nyxara, migration de 1,58 M de lignes répétée deux fois).
- L'IA accélère : il conçoit des serveurs MCP (celui de l'ERP de SI2P est en production) et travaille avec des agents IA (Claude Code, Cursor) sous des règles écrites — ce qu'ils peuvent toucher, ce qu'ils doivent vérifier — avec des hooks qui lancent les tests et une relecture par un agent en contexte vierge avant chaque commit. Le suivi de projet est en Markdown versionné, synchronisé dans Obsidian.

## Activité en chiffres
- Pro (SI2P) : ${proHeadline.fr} sur 5 dépôts, de novembre 2021 à aujourd'hui. Par année, sur les 5 dépôts (toutes branches, merges compris) : 2021 : 61 · 2022 : 616 · 2023 : 400 · 2024 : 788 · 2025 : 774 · 2026 : 1 390, soit 4 029 commits, dont 3 671 sur l'ERP Orion.
- Perso : 25 projets démarrés depuis 2023 (1 en 2023, 3 en 2024, 7 en 2025, 14 en 2026). Stack commune aux deux : PHP, TypeScript, Python, SQL.

## IA et machine learning
- mcp-lettrage : serveur MCP public de lettrage bancaire avec suite d'evals (voir Projets personnels).
- mcp-evals : outil open source qui mesure si un serveur MCP améliore vraiment un agent (voir Projets personnels).
- fr-pseudonymizer : pseudonymisation RGPD de textes français, règles à clé de contrôle + Claude, avec evals (voir Projets personnels).
- laravel-mcp-list-changed : paquet Laravel open source, né d'une PR à laravel/mcp, qui envoie aux clients MCP les notifications de changement d'outils (voir Projets personnels).
- Serveur MCP de l'ERP de SI2P (voir Expérience) : lecture seule, OAuth, jetons révocables, journal d'audit, cloisonnement par société. Et un second serveur MCP pour traiter les tickets internes avec un agent.
- wend : agent IA local (Ollama) avec interface web, mémoire persistante, RAG sur fichiers et boucle d'outils en deux passes (Python, FastAPI).
- cerveau : hub de veille IA (LLM, RAG, agents, MCP) avec un playground LLM branchable sur un modèle local ou un fournisseur compatible (Next.js 16, React 19).
- Snake IA (IASERP) : Snake piloté par un agent Deep Q-Learning en TensorFlow, avec menu, mode humain et niveaux.
- Blackjack par apprentissage par renforcement, échecs avec IA, bots Minecraft autonomes (Mineflayer).
- Ce portfolio : Next.js 16, chat branché sur l'API Claude, tests automatisés et règles de vérification pour les agents.

## Creative coding et démos
- partikul : visualiseur de particules audio-réactif, 30 algorithmes de mouvement, un « directeur » qui change de mode selon la musique, export vidéo vertical.
- donut : simulation multi-agents fourmis contre mites dans le navigateur (stigmergie, 8 canaux de phéromones, castes, énergie) en TypeScript / Canvas.
- Universe : bac à sable 3D low-poly avec cycle jour/nuit et écosystème autonome (Three.js).
- pix : canvas de pixels collaboratif en temps réel sur un monde infini, avec comptes, 2FA et anti-spam (Node.js, Socket.io).
- particuleArt (particules qui épousent une image au rythme de la musique) et hinata (composition orchestrale algorithmique en MIDI).

## Compétences
- Langages : PHP, TypeScript / JavaScript, Python, SQL.
- Back : Laravel, Fastify, Node.js, FastAPI, API REST, JWT, OAuth, MySQL, PostgreSQL.
- Front : React, Next.js, Tailwind CSS.
- Qualité et outils : tests automatisés (Vitest, Playwright), Docker, GitLab CI, merge requests, documentation.
- IA : serveurs MCP, développement agentique (Claude Code, Cursor), agents et outils, RAG, LLM locaux (Ollama) et API Claude, apprentissage par renforcement (DQN).

## Contact
Pas d'e-mail public. Pour contacter Maxime : LinkedIn (linkedin.com/in/maxime-kock-bouabid) ou GitHub (github.com/m02xime), liens dans le bloc contact en bas de la page d'accueil. Son CV est sur la page /cv du site. Ne jamais inventer d'adresse e-mail ni de numéro.
`.trim();
