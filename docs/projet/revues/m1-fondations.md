# Revue du milestone M1 · Fondations

> Démo interne et rétro de fin de milestone ([organisation.md](../organisation.md#3-rituels)). Les faits ci-dessous sont tirés de GitHub au 1er décembre 2026. Démo et rétro faites en équipe le 1er décembre 2026.

## 1. En bref

| | |
|---|---|
| Période prévue | 9 → 22 novembre 2026 |
| Dernière issue fermée | 1er décembre 2026, soit **9 jours de retard** |
| Issues livrées | **15 / 15** |
| PR fusionnées dans `dev` | 13 (#94 à #113) |
| Version | **v0.1.0**, première mise en production |

Le milestone est complet : modèle de données, monorepo, CI, Docker, import du SRD, analyseur de dés, comptes utilisateurs (serveur, web et mobile), squelette Android, charte graphique, design system et déploiement continu.

## 2. Ce qui a été livré

| Issue | Sujet | Responsable | PR |
|---|---|---|---|
| #13 | Modèle de données v1 | angikonys | #95 |
| #14 | Nom du produit, logo et mini charte graphique | LeoDoby | #106 |
| #15 | Monorepo selon la stack choisie | angikonys | #92 (fin de M0) |
| #16 | Linter et formateur appliqués automatiquement | LeoDoby | #96 |
| #17 | CI : lint, tests et build à chaque PR | LeoDoby | aucune PR reliée (fermée depuis le tableau) |
| #18 | Installation en une commande (Docker Compose) | LeoDoby | aucune PR reliée (fermée depuis le tableau) |
| #19 | Déploiement continu sur le VPS | LeoDoby | #107 |
| #20 | Import du SRD rejouable et versionné | LeoDoby | #108 |
| #21 | Analyseur de notation de dés | LeoDoby | #109 |
| #22 | Comptes utilisateurs : inscription, connexion, sessions | angikonys | #103, #111 |
| #23 | Projet Kotlin Multiplatform (Android) | angikonys | #112 |
| #24 | Design system web accessible (base) | angikonys | #113 |
| #93 | Branches `dev` / `main`, une release par milestone | angikonys | #94 |
| #99 | Liens après le passage dans l'organisation | angikonys | #100 |
| #104 | Documentation de l'API (OpenAPI, Swagger UI) | angikonys | #105 |

**Répartition** : angikonys 8 issues, LeoDoby 7 issues, TristanDlh aucune issue ni PR sur la période. L'organisation prévoit d'en parler à la rétro (§1) : voir section 6.

## 3. Qualité

| Vérification | État au 1er décembre |
|---|---|
| Tests serveur, web et moteur de règles (`npm test`) | 159 tests |
| Tests de bout en bout et audit axe WCAG 2.2 AA (`npm run test:e2e`) | 24 tests : connexion, inscription, accueil, design system, 320 px et zoom à 200 % |
| Application mobile (`./gradlew check`) | 17 tests, dont les écrans avec `enableAccessibilityChecks()` ; Android Lint sans avertissement |
| Checks obligatoires pour merger sur `dev` et `main` | Lint, tests et build ; Conventional Commits ; Tests de bout en bout et accessibilité ; Application mobile |

**Problèmes trouvés par les tests et corrigés pendant le milestone** :

- PrimeVue 5 est passé sous une licence propriétaire incompatible avec l'AGPL : retour à PrimeVue 4.5.5 (MIT), noté dans l'ADR-0004.
- Le bouton d'affichage du mot de passe de PrimeVue était inaccessible au clavier : remplacé par `PasswordInput`.
- `Listbox` de PrimeVue : éléments cachés mais focalisables ; bouton « danger » sous le contraste AA en mode sombre : corrigés dans le thème.
- Plusieurs couleurs de la charte ne passent pas AA (focus or sur Parchment, Ember Red sur Navy) : remplacées, écarts documentés dans [design-system.md](../../technique/design-system.md).
- Android 17 bloque l'accès au réseau local : permission demandée en debug pour joindre l'API locale.

## 4. Environnements

| Environnement | Adresse | État |
|---|---|---|
| Préproduction (`dev`) | https://159.173.138.75:8443 | En ligne, déployée à chaque merge ; santé, connexion, inscription, design system et `/api/docs` vérifiés le 1er décembre |
| Production (`main`) | https://159.173.138.75 | **Jamais déployée** : `main` n'a reçu aucun commit depuis la mise en place du déploiement continu. La release v0.1.0 sera le premier déploiement ; à vérifier juste après |

## 5. Déroulé de la démo interne (préproduction)

1. **Comptes** : `/register` → créer un compte → accueil « Welcome, … » → Sign out → `/login` avec un mauvais mot de passe (message annoncé) → bon mot de passe.
2. **Accessibilité** : refaire l'inscription uniquement au clavier ; envoyer le formulaire vide (résumé d'erreurs qui prend le focus) ; bouton « Show password ».
3. **Design system** : `/design-system` → onglets et liste au clavier, modale (Échap rend le focus).
4. **API** : `/api/docs` (Swagger UI), routes d'authentification web et mobiles.
5. **Mobile** : APK de debug de la dernière CI (artefact `epiquest-debug-apk`) sur un émulateur, connexion avec le compte créé.
6. **Données** : SRD 5.2 importé (classes, sorts, monstres) ; analyseur de dés dans les tests du moteur de règles.

## 6. Rétro : garder, arrêter, essayer

**Validée en équipe le 1er décembre 2026** : toute l'équipe est d'accord avec chacun des points ci-dessous. Ils s'appliquent dès le M2 ; on vérifie à la rétro du M2 qu'ils ont été tenus.

**Garder**

- Les tests de bout en bout avec audit axe : ils ont trouvé quatre vrais défauts d'accessibilité en une journée.
- Les vérifications obligatoires en CI et la relecture systématique des PR.

**Arrêter**

- Laisser une PR dépendre d'une autre PR ouverte : deux conflits et une approbation à refaire en fin de milestone.
- Fermer une issue depuis le tableau sans PR reliée (#17, #18) : on ne retrouve plus ce qui l'a livrée.
- Regrouper les merges en fin de milestone : toutes les PR de fonctionnalité sont arrivées entre le 27 novembre et le 1er décembre.

**Essayer**

- Relire et merger au fil de l'eau, au plus tard 24 h après l'ouverture d'une PR.
- Répartir les issues du M2 au planning pour que chacun en porte une partie.
- Vérifier une montée de version d'une dépendance majeure (licence, API) avant de l'installer.

| Garder | Arrêter | Essayer |
|---|---|---|
| Tests de bout en bout avec audit axe | PR qui dépend d'une autre PR ouverte | Relire et merger sous 24 h |
| Checks obligatoires en CI et relecture de chaque PR | Issue fermée depuis le tableau sans PR reliée | Répartir les issues du M2 au planning entre les trois membres |
| | Merges regroupés en fin de milestone | Vérifier licence et API avant une montée de version majeure |

## 7. Dettes et points ouverts

- **#110** : passage au lecteur d'écran et zoom à 200 % des pages d'authentification, à faire avant l'audit (M5).
- README : sections « fonctionnalités principales » et « installation en une commande et campagne de démonstration » encore à compléter.
- Sauvegardes de la base (`pg_dump` hors du VPS) : prévues par l'ADR-0007, pas encore en place ([exploitation.md](../../technique/exploitation.md)).
- Mobile : jeton gardé en mémoire seulement (reconnexion à chaque lancement).
- Web : un seul mode de couleurs par page ; les fiches en Parchment demanderont un mode par conteneur.
- `npm audit` : 9 vulnérabilités modérées dans les outils de développement (`esbuild` via `drizzle-kit`, `glob`, `minimatch`), sans correctif non cassant.

## 8. Conséquences pour le M2

**Décision du 1er décembre** : le calendrier glisse d'une semaine ([organisation.md](../organisation.md#2-calendrier)). Le M2 « Personnages & cartes » finit le **13 décembre**, le M3 le 27 décembre, le M4 le 24 janvier et le M5 le 5 février.

- 13 issues ouvertes, toutes sans responsable : à répartir au planning du M2.
- **#34** (CI mobile : tests et APK en artefact) est déjà en grande partie couverte par la PR #112 : à vérifier et fermer.
- Priorités hautes à prendre d'abord : #28 (statistiques dérivées), #29 (API du moteur de règles), #35 (éditeur de cartes), #36 (murs et portes).
