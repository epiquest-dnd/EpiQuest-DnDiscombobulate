# Guide de prise en main

Pour un développeur qui arrive sur le projet : installer, lancer, tester et savoir où écrire son code. Complété au fil des milestones ; l'installation complète en une commande (serveur, base de données, import du SRD, campagne de démo) arrive avec l'issue #18.

## 1. Prérequis

| Outil | Version | Pourquoi cette version |
|---|---|---|
| Node.js | 22.22.2 ou plus récent en 22.x (fichier `.nvmrc`), ou 24.15 et plus | Exécute le TypeScript du serveur sans compilation ; version minimale demandée par jsdom |
| npm | 10.9.7 (champ `packageManager`) | Livré avec Node 22 |
| Docker avec Compose v2 | Récent | Lance PostgreSQL en local (`compose.dev.yaml`) et le produit complet (`compose.yaml`) |

Avec nvm : `nvm install` puis `nvm use` à la racine du dépôt lisent `.nvmrc`.

## 2. Installer et vérifier

```sh
npm ci                 # installe exactement les versions du package-lock.json
cp .env.example .env   # configuration locale, jamais commitée
npm run db:up          # démarre PostgreSQL dans Docker et attend qu'il soit prêt
npm test               # vérifie les types de tous les espaces de travail, puis lance tous les tests
```

`npm ci` refuse de s'exécuter avec une version de Node non prise en charge (`engine-strict` dans `.npmrc`).

Si le port 5432 est déjà pris sur ta machine, change `DB_PORT` et le port de `DATABASE_URL` et `TEST_DATABASE_URL` dans `.env`.

### Bases de données

Le conteneur PostgreSQL contient trois bases :

| Base | Variable | Utilisée par |
|---|---|---|
| `epiquest` | `DATABASE_URL` | `npm run dev:server` ; migrations appliquées à la main avec `npm run db:migrate` |
| `epiquest_test` | `TEST_DATABASE_URL` | `npm test` : créée si elle n'existe pas et migrée automatiquement avant les tests du serveur (`apps/server/src/test/global-setup.ts`) |
| `epiquest_e2e` | `E2E_DATABASE_URL` (facultative) | `npm run test:e2e` : créée, migrée et vidée avant chaque lancement (`e2e/global-setup.ts`). Sans la variable, même serveur que `TEST_DATABASE_URL` avec le nom `epiquest_e2e` |

Les tests du serveur qui utilisent la base passent par `src/test/db.ts` : `createTestDb()` pour se connecter, `resetDb(db)` dans un `beforeEach` pour repartir de tables vides. Les fichiers de test du serveur s'exécutent l'un après l'autre, puisqu'ils partagent cette base.

## 3. Lancer en développement

Une première fois, appliquer les migrations à la base de développement, puis y importer le SRD :

```sh
npm run db:migrate
npm run srd:import   # données de règles du SRD 5.2, depuis le cache du dépôt (docs/technique/donnees-de-regles.md)
```

Puis, dans deux terminaux :

```sh
npm run dev:server   # API sur http://localhost:3000, redémarre à chaque modification
npm run dev:web      # site sur http://localhost:5173, rechargement à chaud
```

Le serveur de développement du web redirige `/api` vers le serveur local : depuis le navigateur, tout passe par le port 5173.

## 4. Arborescence

| Dossier | Paquet | Contenu |
|---|---|---|
| `apps/server` | `@epiquest/server` | API Express ; seul consommateur du moteur de règles |
| `apps/web` | `@epiquest/web` | Interface Vue ; textes dans `src/locales/en.json`, jamais en dur |
| `packages/rules-engine` | `@epiquest/rules-engine` | Moteur de règles isolé : aucune dépendance au serveur ni à la base (ADR-0003) |
| `packages/shared` | `@epiquest/shared` | Types partagés entre serveur et web : messages, contrats d'API |

Dans `apps/server/src`, le code est rangé **par domaine** et non par couche technique :

| Emplacement | Contenu |
|---|---|
| `index.ts` | Démarrage : lit la configuration, ouvre la base, lance le serveur |
| `app.ts` | `createApiModules` liste les modules de l'API (préfixe, middlewares, routes, doc OpenAPI) ; `createApp({ db })` les monte et sert la doc. La base est injectée, les tests passent la leur |
| `config.ts` | Variables d'environnement, validées au démarrage |
| `db/` | Client Drizzle (`client.ts`) et schéma : `schema/game/` pour les données de partie, `schema/rules/` pour les données de règles, réexportés par `schema/index.ts` |
| `http/` | Ce qui sert à toutes les routes : réponses d'erreur, génération de la spec OpenAPI (`openapi.ts`) |
| `modules/<domaine>/` | Un dossier par domaine (`auth`, `campaigns`, `dice`…) : `<domaine>.routes.ts` lit la requête et renvoie un code, `<domaine>.openapi.ts` la documente, `<domaine>.service.ts` porte la logique et parle à la base, tests à côté |

Après une modification du schéma, `npm run db:generate` écrit la migration SQL dans `apps/server/drizzle/` ; on la relit et on la commite avec le code.

L'arborescence complète prévue est dans [architecture.md](architecture.md#7-arborescence-du-dépôt).

### Documentation de l'API

Serveur lancé, la doc interactive (Swagger UI) est sur http://localhost:3000/api/docs et la spec OpenAPI 3.1 sur `/api/openapi.json`. Le mobile s'en sert pour générer ou vérifier ses modèles Kotlin (ADR-0002).

La spec est générée depuis les schémas Zod de `@epiquest/shared` : on ne l'écrit jamais à la main. Pour ajouter une route :

1. Mettre les schémas du corps et de la réponse dans `packages/shared/src/`, avec `.meta({ id: 'NomDuSchema' })` pour qu'ils deviennent des composants réutilisables. La route valide le corps avec ce même schéma (`safeParse`).
2. Écrire la route dans `<domaine>.routes.ts`.
3. La décrire dans `<domaine>.openapi.ts` : corps, réponses, et chaque code d'erreur avec `errorResponse('`code.erreur`.')`. Une route qui exige une session prend `security: requiresSession`.
4. Pour un nouveau module, l'ajouter à `createApiModules` dans `app.ts` : le champ `paths` est obligatoire.

Le test `http/openapi.test.ts` échoue si une route n'est pas documentée, ou si la doc décrit une route qui n'existe pas.

### Journaux et erreurs

**Journaux** (pino, `apps/server/src/logger.ts`). En développement, une ligne lisible par requête de l'API, avec son identifiant entre crochets ; une erreur imprévue est suivie de sa pile complète, cause comprise :

```
[07:55:21] WARN: GET /api/inconnue 404 3 ms [93be06f2-d059-468d-a9fe-a490c8c92760]
[07:55:21] ERROR: POST /api/auth/login 500: Failed query: select … [demo-42]
    err: { "type": "DrizzleQueryError", "stack": … }
```

- Niveau : `LOG_LEVEL` (`info` par défaut ; `debug` pour plus de détails, `silent` pour rien). Format : `LOG_FORMAT`, `pretty` en développement et `json` en production par défaut (`.env.example`).
- Niveaux des requêtes : `info` (2xx, 3xx), `warn` (4xx), `error` (5xx). Le healthcheck et les fichiers du site ne sont pas journalisés.
- Dans le code : `req.log.info(...)` dans une route (la ligne porte l'identifiant de la requête), le `logger` passé à `createApp` ailleurs. Jamais `console.log`.
- **Rien de personnel ni de secret** : ni en-têtes ni corps de requête ; `password` et `token` sont masqués ; les valeurs d'une requête SQL en erreur sont retirées (la requête reste).

**Erreurs de l'API**. Toutes les erreurs ont la même forme, `ApiError` (`packages/shared/src/api-error.ts`) :

```json
{
  "code": "auth.invalidInput",
  "message": "Invalid request: email (invalid_format)",
  "requestId": "1faf5516-e6d7-468f-a6a8-18b7ae0ba6cf",
  "fields": [{ "path": "email", "code": "invalid_format" }]
}
```

- `code` (et `params`) : le contrat, que le web et le mobile traduisent (ADR-0004).
- `message` : explication en anglais pour le développeur qui lit la réponse. Jamais affichée à l'utilisateur.
- `requestId` : aussi dans l'en-tête `X-Request-Id` et dans la ligne du journal. Pour comprendre une erreur vue dans le navigateur, chercher cet identifiant dans le terminal du serveur.
- `fields` : pour une requête invalide, une erreur par champ (`path`, code zod, limites dans `params`), à placer à côté du champ dans le formulaire.

Dans une route : **lever** une `HttpError` (`http/http-error.ts`) plutôt qu'écrire la réponse à la main, par exemple `throw new HttpError(409, 'auth.emailTaken', 'This email is already registered')` ; pour un corps invalide, `throw validationError(result.error, 'module.invalidInput')`. Toute autre exception devient une 500 `server.internalError`, sans détail dans la réponse (il est dans le journal). Codes communs : `server.notFound` (404), `request.malformedJson` (400), `request.tooLarge` (413), `server.internalError` (500).

## 5. Commandes utiles

| Commande | Effet |
|---|---|
| `npm test` | Vérification des types puis tous les tests (un seul rapport Vitest) ; PostgreSQL doit tourner (`npm run db:up`) |
| `npx vitest` | Tests en mode surveillance, relancés à chaque modification |
| `npm run test:e2e` | Tests de bout en bout (Playwright) : construit le web, lance le serveur sur le port 4173 et rejoue les parcours dans Chromium, avec un audit axe WCAG 2.2 AA de chaque page (`e2e/`). PostgreSQL doit tourner |
| `npx playwright test --ui` | Les mêmes tests dans l'interface de Playwright, pour les suivre pas à pas |
| `npx playwright install --with-deps chromium` | À faire une fois : télécharge le navigateur de test et ses bibliothèques système (demande `sudo` sous Linux et WSL) |
| `npx playwright install chromium` puis `sudo dnf install -y nspr nss nss-util atk at-spi2-atk at-spi2-core libXcomposite libXdamage libXext libXfixes libXrandr mesa-libgbm alsa-lib fontconfig liberation-sans-fonts google-noto-sans-fonts` | Même chose sous **Fedora** (WSL compris), où `--with-deps` échoue faute d'`apt-get`. Sans `fontconfig` ni police système, Chromium s'arrête dès qu'il affiche du texte |
| `npx vitest packages/rules-engine` | Tests d'un seul dossier |
| `npm run typecheck` | Vérification des types seule |
| `npm run db:up` | Démarre PostgreSQL (Docker) |
| `npm run db:generate` | Génère la migration SQL à partir du schéma Drizzle |
| `npm run db:migrate` | Applique les migrations à la base de `DATABASE_URL` |
| `npm run bench:characters` | Mesure le temps de réponse de l'API du moteur de règles (base de `DATABASE_URL`, SRD importé) |
| `npm run build` | Build de production du web (`apps/web/dist`) |
| `npm install <paquet> -w @epiquest/server` | Ajoute une dépendance à un espace de travail (version exacte, grâce à `save-exact`) |
| `npm run lint` / `npm run lint:fix` | ESLint sur tout le dépôt (TypeScript, Vue, accessibilité des composants) / avec corrections automatiques |
| `npm run format` / `npm run format:check` | Reformate avec Prettier / vérifie sans modifier |
| `npm run check` | Lint, formatage, types et tests unitaires. La CI lance aussi `npm run test:e2e` dans un job séparé |
| `docker compose up --build` | Produit complet sur http://localhost (base, serveur, site, Caddy). Demande un `.env` copié depuis `.env.example` |

**Hooks Git** : `npm ci` installe deux hooks (husky). Avant chaque commit, ESLint et Prettier corrigent les fichiers ajoutés ; le message de commit est vérifié par commitlint (Conventional Commits, types et domaines de [organisation.md](../projet/organisation.md)). La CI refait les mêmes vérifications, et contrôle aussi le titre de la PR.

Le Markdown n'est pas formaté par Prettier : il réalignerait tous les tableaux de la documentation.

## 6. Conventions du code TypeScript

- Les imports relatifs gardent l'extension `.ts` (`import { createApp } from './app.ts'`) : c'est ce que Node exécute directement.
- Uniquement de la syntaxe TypeScript effaçable (`erasableSyntaxOnly`) : pas d'`enum`, pas de `namespace`, pas de propriétés de paramètres de constructeur. On utilise des unions de chaînes et des objets `as const`.
- Les tests sont à côté du code qu'ils testent : `abilities.ts` → `abilities.test.ts`.
- Le serveur renvoie des codes de message (`{ code: 'server.notFound' }`), jamais de phrases destinées à l'utilisateur (ADR-0004). Les erreurs passent par `HttpError` (section 4, « Journaux et erreurs »).
