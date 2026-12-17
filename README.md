# Discombobulate

[![CI](https://github.com/epiquest-dnd/EpiQuest-DnDiscombobulate/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/epiquest-dnd/EpiQuest-DnDiscombobulate/actions/workflows/ci.yml)

Discombobulate (DnDiscombobulate, « Do Not Discombobulate », sur la page d'accueil) est une table de jeu de rôle virtuelle pour la 5e édition, à utiliser autour d'une vraie table. Le maître du jeu pilote la partie sur son écran, et une vue joueurs affichée sur un second écran montre uniquement ce que les personnages peuvent voir.

EpiQuest reste le nom du projet, de l'organisation GitHub et du dépôt. Projet non officiel, ni approuvé ni sponsorisé par Wizards of the Coast.

> Projet en cours de cadrage : le produit n'existe pas encore. Les sections ci-dessous seront complétées au fil des milestones.

## Présentation

_À compléter : fonctionnalités principales et captures d'écran._

## En ligne

| Environnement | URL | Mis à jour |
|---|---|---|
| Production | https://159.173.138.75 | à chaque release mergée sur `main` |
| Préproduction | https://159.173.138.75:8443 | à chaque merge sur `dev` |

Déploiement continu et exploitation du serveur : [exploitation.md](docs/technique/exploitation.md#5-déploiement-continu).

## Prérequis

- Node.js 22.22.2 ou plus récent en 22.x (voir `.nvmrc`) et npm 10.
- Docker avec le plugin Compose, pour lancer le produit complet.
- Pour l'application mobile : un JDK 21 ou 25 et le SDK Android (voir [mobile.md](docs/technique/mobile.md)).

Stack et justifications : [ADR-0004](docs/technique/adr/0004-stack-serveur-web-bdd.md).

## Installation

```sh
npm ci
```

Copier `.env.example` vers `.env` et renseigner les valeurs décrites dans ce fichier.

## Lancement

En développement, dans deux terminaux :

```sh
npm run dev:server   # API sur http://localhost:3000
npm run dev:web      # site sur http://localhost:5173
```

Produit complet (base de données, serveur, site et reverse proxy), avec Docker :

```sh
cp .env.example .env
docker compose up --build   # site sur http://localhost
```

Données de règles du SRD 5.2, depuis le cache du dépôt (une fois la base migrée avec `npm run db:migrate`) :

```sh
npm run srd:import
```

Détails : [données de règles](docs/technique/donnees-de-regles.md).

Application Android sur un émulateur, reliée à l'API locale : [mobile.md](docs/technique/mobile.md#4-lancer-sur-un-émulateur).

_À compléter (#18) : installation en une commande et chargement de la campagne de démonstration._

## Tests

```sh
npm test             # types + tous les tests
npm run lint         # ESLint (dont l'accessibilité des composants Vue)
npm run format       # reformate le code avec Prettier
npm run check        # lint + formatage + tests, comme la CI
```

La CI (GitHub Actions) lance ces vérifications, le build du web et celui de l'image Docker à chaque PR. Un hook de commit applique ESLint et Prettier aux fichiers modifiés et vérifie le format du message.

Vérifie les types puis lance tous les tests du serveur, du web et du moteur de règles. L'application mobile a ses propres tests, lancés par Gradle depuis `apps/mobile` : `./gradlew check` ([mobile.md](docs/technique/mobile.md)).

## Arborescence

```
apps/server/            API Express
apps/web/               interface Vue
apps/mobile/            application Android en Kotlin Multiplatform
packages/rules-engine/  moteur de règles, isolé du serveur et de la base
packages/shared/        types partagés entre serveur et web
docs/                   documentation du projet, technique et utilisateur
```

Détails et commandes : [guide de prise en main](docs/technique/prise-en-main.md).

## Documentation

- [Documentation du projet](docs/README.md)
- [Documentation technique](docs/technique/README.md)
- [Guide utilisateur](docs/utilisateur/README.md)
- [Contribuer](CONTRIBUTING.md)
- [Journal des modifications](CHANGELOG.md)

## Usage de l'IA

Conformément à la charte IA du groupe IONIS, cette section déclare les outils utilisés et pour quoi. Elle est tenue à jour dans chaque PR concernée.

| Outil | Usage |
|---|---|
| Claude Code | Documentation : rédaction des fichiers du dépôt, des modèles de contribution et des ADR ; comparatif des API du SRD (Open5e, D&D 5e API) ; code : initialisation du monorepo, relecture du module de comptes, thème PrimeVue, composants et pages d'authentification du web, design system web (jetons, page de démonstration, corrections d'accessibilité des composants PrimeVue), routes mobiles du serveur, application Android (projet Kotlin Multiplatform, client d'API, écran de connexion), éditeur de cartes web (géométrie des grilles, scène PixiJS, historique et commandes, panneaux, barre d'outils, relecture du code de dessin et de sélection) ; tests : tests unitaires du web et du mobile, tests de bout en bout avec audit axe ; visuels : maquettes des pages de connexion et d'inscription, propositions de barre d'outils de l'éditeur de cartes |

## Licence

Le code est distribué sous licence [GNU AGPL 3.0](LICENSE).

Le contenu de règles issu du SRD reste sous licence CC BY 4.0 : voir [ATTRIBUTION.md](ATTRIBUTION.md).
