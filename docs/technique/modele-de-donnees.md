# Modèle de données (v1)

> **Statut : v1, à relire par les deux autres membres** (issue #13).
> Base : PostgreSQL, accès par Drizzle (ADR-0004). Le schéma Drizzle sera écrit à partir de ce document ; en cas d'écart, c'est ce document qu'on met à jour dans la même PR.

## 1. Deux familles de données

| Famille | Contenu | Écrite par | Cycle de vie |
|---|---|---|---|
| **Données de règles** | Espèces, classes, sous-classes, historiques, dons, sorts, objets (équipement et objets magiques), monstres, états | Le script d'import uniquement (ADR-0006) | Importées depuis le SRD 5.2, versionnées, **en lecture seule** pour l'application |
| **Données de partie** | Utilisateurs, campagnes, personnages, cartes, rencontres, combats, jets, journal, notes, documents | Le serveur, à la demande des utilisateurs | Créées et modifiées pendant la vie du produit |

Règles de séparation :

- Les données de partie **référencent** les données de règles par leur identifiant stable (`srd-2024_fireball`), **jamais par copie**. Un nouvel import corrige donc tous les personnages et toutes les rencontres.
- Une donnée de règles n'a **aucune clé étrangère** vers une donnée de partie. On peut vider et réimporter les tables de règles sans toucher aux parties.
- Les deux familles sont dans deux **schémas PostgreSQL** distincts : `rules` et `game`. Le rôle de base de données de l'application n'a que le droit de lecture sur `rules` ; seul le script d'import peut y écrire.
- Un identifiant de règles inconnu dans une donnée de partie (par exemple un sort retiré par un nouvel import) n'est pas supprimé : le moteur le signale comme **erreur de validation** et le personnage reste lisible.

## 2. Conventions

| Sujet | Convention |
|---|---|
| Nommage | Noms anglais. Tables en `snake_case`, dans la base comme dans le code (`app_user`). Colonnes en `camelCase` dans le code et dans ce document (`displayName`), converties en `snake_case` dans la base par Drizzle (`display_name`, option `casing: 'snake_case'`). Documentation en français. |
| Identifiants de règles | `text`, clé Open5e de l'entrée (`srd-2024_fireball`). Contenu créé dans le produit : préfixe `custom_` (format-des-regles.md, section 2). Une clé est unique **par type** seulement : Open5e réutilise `srd-2024_shield` pour le sort et pour l'objet. Une référence connaît toujours le type visé (`spellId`, `itemId`…). |
| Identifiants de partie | `uuid` v7 générés par le service qui crée l'entité (`v7()` du paquet `uuid`, ADR-0008) : triables par date, sans compteur devinable dans les URL. Pas de valeur par défaut en base. |
| Dates | `timestamptz`, en UTC. Toute table de partie a `createdAt` (fixé par le service, `defaultNow()` en filet) et `updatedAt` (`$onUpdate` de Drizzle, `defaultNow()` à l'insertion). |
| Données structurées | `jsonb` pour ce qui suit le format des règles ou des choix de création. Chaque colonne `jsonb` a un schéma de validation dans `packages/shared` (format-des-regles.md, section 9) ; aucune donnée non validée n'est écrite. |
| Textes affichables | Jamais dans les colonnes lues par le moteur. Les textes du SRD sont dans `rules.rule_text`, par langue. Le serveur renvoie des codes (ADR-0004). |
| Énumérations | Types `enum` PostgreSQL, générés depuis les mêmes listes TypeScript que le moteur. |
| Suppression | Pas de suppression logique. La suppression d'une campagne supprime en cascade tout ce qui en dépend, sauf les personnages, qui reviennent à leur propriétaire (`campaignId` remis à `null`). |
| Concurrence | Les entités modifiées depuis plusieurs clients (personnage, combat) ont une colonne `version` incrémentée à chaque écriture. Une écriture qui part d'une version périmée est refusée avec un code d'erreur. |

## 3. Données de règles

```mermaid
erDiagram
    IMPORT_VERSION ||--o{ RULE_ENTRY : "a importé"
    RULE_ENTRY ||--o{ RULE_TEXT : "textes par langue"
    RULE_ENTRY ||--o| SPECIES : ""
    RULE_ENTRY ||--o| CHARACTER_CLASS : ""
    RULE_ENTRY ||--o| SUBCLASS : ""
    RULE_ENTRY ||--o| BACKGROUND : ""
    RULE_ENTRY ||--o| FEAT : ""
    RULE_ENTRY ||--o| SPELL : ""
    RULE_ENTRY ||--o| ITEM : ""
    RULE_ENTRY ||--o| MONSTER : ""
    RULE_ENTRY ||--o| CONDITION : ""
    CHARACTER_CLASS ||--o{ SUBCLASS : "se spécialise en"
    CHARACTER_CLASS ||--o{ CLASS_SPELL : "liste de sorts"
    SPELL ||--o{ CLASS_SPELL : "accessible à"
    BACKGROUND }o--o| FEAT : "don d'origine"
```

- **`rule_entry`** est la table commune à toutes les données de règles : identifiant, type, version d'import, statut de relecture. Sa clé est le couple **(type, identifiant)**, puisqu'une même clé Open5e peut désigner deux types (section 2). Chaque type a ensuite sa propre table avec ses colonnes de recherche (niveau de sort, facteur de puissance…) et ses données structurées en `jsonb`.
- Les **actions** (sorts, attaques d'armes, actions de monstres) suivent le [format de description des règles](format-des-regles.md). Un sort est une action ; une arme porte son action dans `item.data` ; un monstre porte la liste de ses actions dans `monster.data`.
- **`class_spell`** est une vraie table plutôt qu'un tableau dans `spell` : l'assistant de création filtre souvent « les sorts de niveau 1 du magicien ».

## 4. Données de partie

Le schéma est découpé en deux vues pour rester lisible. `SPECIES`, `CHARACTER_CLASS`, `SPELL`, `ITEM`, `MONSTER`… sont des entités de règles (section 3).

### 4.1 Comptes, campagnes et personnages

```mermaid
erDiagram
    USER ||--o{ AUTH_SESSION : "se connecte"
    USER ||--o{ CAMPAIGN_MEMBER : "participe"
    CAMPAIGN ||--o{ CAMPAIGN_MEMBER : "réunit"
    CAMPAIGN ||--o{ TABLE_VIEW_LINK : "vue de table"
    USER ||--o{ CHARACTER : "possède"
    CAMPAIGN |o--o{ CHARACTER : "inclut"
    CHARACTER ||--|| CHARACTER_STATE : "état courant"
    CHARACTER }o--|| SPECIES : "espèce"
    CHARACTER }o--|| BACKGROUND : "historique"
    CHARACTER ||--o{ CHARACTER_LEVEL : "niveaux gagnés"
    CHARACTER_LEVEL }o--|| CHARACTER_CLASS : "dans la classe"
    CHARACTER_LEVEL }o--o| SUBCLASS : "sous-classe choisie"
    CHARACTER ||--o{ KNOWN_SPELL : "connaît"
    KNOWN_SPELL }o--|| SPELL : "sort"
    CHARACTER ||--o{ INVENTORY_ITEM : "porte"
    INVENTORY_ITEM }o--o| ITEM : "objet du SRD"
    CAMPAIGN ||--o{ NOTE : "notes, PNJ, lieux, quêtes"
    CAMPAIGN ||--o{ DOCUMENT : "à révéler"
    CAMPAIGN ||--o{ ASSET : "images"
    DOCUMENT }o--o| ASSET : "image"
```

### 4.2 Cartes, rencontres, combat et jets

```mermaid
erDiagram
    CAMPAIGN ||--o{ MAP : "contient"
    MAP ||--|{ MAP_LAYER : "fond, décor, pions, MJ"
    MAP }o--o| ASSET : "image de fond"
    MAP_LAYER ||--o{ MAP_OBJECT : "décor"
    MAP_OBJECT }o--o| ASSET : "image"
    MAP_LAYER ||--o{ TOKEN : "pions"
    TOKEN }o--o| CHARACTER : "représente"
    TOKEN }o--o| MONSTER : "représente"
    MAP ||--o{ WALL : "murs et portes"
    MAP ||--o{ FOG_CHANGE : "brouillard"
    CAMPAIGN ||--o{ ENCOUNTER : "prépare"
    ENCOUNTER ||--o{ ENCOUNTER_MONSTER : "compose"
    ENCOUNTER_MONSTER }o--|| MONSTER : "monstre"
    ENCOUNTER }o--o| MAP : "placée sur"
    CAMPAIGN ||--o{ PLAY_SESSION : "séances"
    PLAY_SESSION ||--o{ COMBAT : "joue"
    COMBAT }o--o| ENCOUNTER : "issu de"
    COMBAT }o--|| MAP : "sur"
    COMBAT ||--o{ COMBATANT : "ordre d'initiative"
    COMBATANT }o--|| TOKEN : "pion"
    COMBATANT ||--o{ ACTIVE_EFFECT : "subit"
    PLAY_SESSION ||--o{ LOG_ENTRY : "journal"
    PLAY_SESSION ||--o{ ROLL : "historique des jets"
    USER ||--o{ ROLL : "lance"
```

## 5. Choix de modélisation

### 5.1 Personnage : les choix, pas les résultats

- `character` stocke les **choix** du joueur : espèce, historique, méthode et valeurs de base des caractéristiques, compétences et langues choisies.
- `character_level` stocke **un niveau par ligne**, avec les choix faits à ce niveau (PV, sous-classe, augmentation de caractéristique ou don, sorts appris). Le moteur recalcule la fiche en rejouant les niveaux dans l'ordre : la montée de niveau est un ajout de ligne, et un retour en arrière une suppression de la dernière ligne. Le multiclassage n'est pas prévu en v1, mais ce découpage ne l'empêche pas.
- Les **statistiques dérivées** (modificateurs, bonus de maîtrise, CA, PV max, sauvegardes, emplacements de sorts, poids porté) ne sont **pas stockées** comme source de vérité. `character.derivedCache` en garde une copie pour l'affichage des listes, recalculée à chaque écriture et ignorée si `rulesImportId` ne correspond plus au dernier import.
- `character_state` sépare l'**état courant** (PV, PV temporaires, dés de vie et emplacements utilisés, jets contre la mort, états hors combat) des choix de création : un repos long ne touche que cette table.

### 5.2 Créatures sur la carte

- Un **pion** (`token`) est l'instance d'une créature sur une carte. Pour un personnage, il pointe vers `character` et l'état vient de `character_state`. Pour un monstre, il pointe vers `monster` et porte lui-même ses PV : deux gobelins sont deux pions avec leurs propres PV.
- Un **combattant** (`combatant`) est un pion engagé dans un combat : initiative, ressources du tour, effets en cours. Le combat ne copie pas les PV : il modifie ceux du pion ou du personnage, via le journal.

### 5.3 Visibilité

Chaque donnée affichable en partie porte une visibilité, lue par la projection de chaque canal (ADR-0005). Toutes les tables utilisent **le même type enum PostgreSQL `visibility`**. Une table qui n'accepte qu'une partie des valeurs le précise par une contrainte `check`.

| Valeur | MJ | Joueur | Vue de table |
|---|---|---|---|
| `public` | oui | oui | oui |
| `owner` | oui | seulement le propriétaire de la donnée | non |
| `gm` | oui | non | non |

Le propriétaire d'une donnée `owner` est donné par une colonne de la table : `roll.userId`, `log_entry.ownerId`, `character.ownerId` pour les notes du personnage.

| Entité | Règle de visibilité |
|---|---|
| `map` | `active = false` : absente des projections joueurs et vue de table. |
| `map_layer` de type `gm` | Le calque et tout son contenu sont `gm`. |
| `asset` | Visible des joueurs seulement si elle est montrée sur une carte active : en fond, ou sur un objet hors du calque `gm`. Règle élargie avec les pions (#37) et les documents. |
| `token` | `hidden = true` ou pion sous le brouillard : absent des projections joueurs et vue de table. PV remplacés par un état approximatif (`unhurt`, `wounded`, `down`) pour les monstres. |
| `fog_change` | Seul le résultat (zones révélées) est projeté ; jamais la position des murs ou pions sous le brouillard. |
| `roll` | `public` ; `owner` (jet secret d'un joueur, vu par lui et le MJ) ; `gm` (jet caché du MJ, vu par lui seul). |
| `note` | `gm` par défaut ; `public` pour une note partagée avec les joueurs. Pas de `owner`. |
| `document` | Visible des joueurs seulement après `revealedAt`. |
| `log_entry` | Reprend la visibilité de l'action journalisée : un jet `owner` donne une entrée `owner` (même propriétaire), un jet `gm` une entrée `gm`. |
| `active_effect` | `public` par défaut ; le MJ peut le passer en `gm` (malédiction secrète). |

Le filtrage se fait **côté serveur, avant l'envoi** ; les tests de filtrage (issue « Filtrage serveur ») s'appuient sur ce tableau.

### 5.4 Journal et annulation

- Toute action de partie appliquée (dégâts, déplacement, ouverture de porte, effet ajouté…) crée une `log_entry` avec la liste des modifications **et leur inverse** au format JSON Patch, appliquées à l'état de la campagne.
- Annuler une action rejoue l'inverse et crée une nouvelle entrée qui pointe vers l'entrée annulée (`undoesId`). On n'efface jamais une entrée : l'historique reste complet.
- Le journal est ordonné par `seq`, un compteur propre à chaque campagne, pour ne pas dépendre de l'horloge.

### 5.5 Ce qui n'est pas stocké

| Donnée | Pourquoi |
|---|---|
| Statistiques dérivées du personnage | Recalculées par le moteur (sauf le cache d'affichage, section 5.1). |
| Difficulté d'une rencontre | Calculée à partir des monstres et du groupe, qui peuvent changer. |
| Ligne de vue | Calculée à partir des murs, des portes et des pions. Seules les zones déjà révélées sont stockées (`fog_change`). |
| Projections MJ, joueurs, vue de table | En mémoire sur le serveur, reconstruites depuis la base au redémarrage (ADR-0005). |

## 6. Dictionnaire des champs

Légende : **PK** clé primaire, **FK** clé étrangère, ✔ obligatoire.

### 6.1 Données de règles (schéma `rules`)

#### `import_version`

Une ligne par exécution du script d'import (ADR-0006).

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `source` | `text` | ✔ | `open5e-v2` |
| `documentKey` | `text` | ✔ | `srd-2024` |
| `cacheHash` | `text` | ✔ | Empreinte SHA-256 du cache de réponses brutes utilisé |
| `fetchedAt` | `timestamptz` | ✔ | Date du téléchargement du cache depuis l'API (`manifest.json`) |
| `startedAt` / `finishedAt` | `timestamptz` | ✔ / | Début et fin de l'exécution |
| `status` | enum `running`, `succeeded`, `failed` | ✔ | `failed` : rien n'a été écrit (transaction annulée) |
| `counts` | `jsonb` | | Par type : entrées présentes, créées, modifiées, inchangées : `{ "spell": { "total": 339, "created": 0, "updated": 1, "unchanged": 338 }, … }` |

#### `rule_entry`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `kind` | enum `species`, `class`, `subclass`, `background`, `feat`, `spell`, `item`, `monster`, `condition` | ✔ | PK avec `id`. Table de détail correspondante |
| `id` | `text` | ✔ | PK avec `kind`. Clé Open5e (`srd-2024_fireball`) ou `custom_…` |
| `importId` | `uuid` FK `import_version` | ✔ | Dernier import qui a **modifié** l'entrée |
| `review` | enum `auto`, `checked` | ✔ | Statut de relecture (format-des-regles.md, section 7). Une entrée modifiée par un import repasse à `auto` |
| `sourceHash` | `text` | ✔ | Empreinte de l'entrée convertie : un import qui ne change rien n'écrit rien |

#### `rule_text`

Textes affichables, par langue (ADR-0006). `en` est la langue de référence.

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `kind`, `entryId` | FK `rule_entry` (`kind`, `id`) | ✔ | PK avec `lang` |
| `lang` | `text` | ✔ | Code BCP 47 : `en`, `fr` |
| `name` | `text` | ✔ | Nom affiché |
| `description` | `text` | | Texte du SRD, en Markdown |
| `extra` | `jsonb` | | Textes secondaires (noms des actions d'un monstre, des capacités de classe…), indexés par leur identifiant |

#### Tables de détail

Chacune a pour clé `id` (`text`) et une colonne `kind` calculée, constante (`'spell'` dans `spell`), qui porte la FK (`kind`, `id`) vers `rule_entry`. Les autres tables référencent une table de détail par son seul `id` (`class_spell.spellId` → `spell.id`). La colonne `data` (`jsonb`) suit le schéma de son type, décrit dans [donnees-de-regles.md](donnees-de-regles.md). Seules les colonnes utiles aux recherches sont sorties du `jsonb`.

| Table | Colonnes en plus de `id` et `data` | Contenu de `data` |
|---|---|---|
| `species` | `size`, `speedFt` | Traits, vision dans le noir, sous-espèces (lignées) |
| `class` | `hitDie` (`int`), `spellcastingAbility` (enum ou `null`) | Maîtrises, sauvegardes, équipement de départ, capacités par niveau (1 à 20), table des emplacements, nombre de sorts connus ou préparés |
| `subclass` | `classId` FK `class`, `level` | Capacités par niveau |
| `background` | `featId` FK `feat` | Caractéristiques proposées, compétences, outil, équipement de départ |
| `feat` | `category` (enum `origin`, `general`, `fightingStyle`, `epicBoon`), `prerequisite` (`jsonb`) | Effets du don |
| `spell` | `level` (0 à 9), `school`, `ritual`, `concentration` | Action au format des règles |
| `class_spell` | `classId` FK `class`, `spellId` FK `spell` (PK composite, pas de `data`) | |
| `item` | `category` (enum `weapon`, `armor`, `gear`, `tool`, `magicItem`…), `rarity`, `weightLb` (`numeric`), `costCp` (`int`), `requiresAttunement` | CA et contraintes d'une armure, action et propriétés d'une arme, effets d'un objet magique |
| `monster` | `creatureType`, `size`, `challengeRating` (`numeric`), `xp` (`int`) | Caractéristiques, CA, PV (dés et moyenne), vitesses, sauvegardes, compétences, résistances, immunités, sens, langues, actions au format des règles |
| `condition` | aucune | Effets mécaniques de l'état (désavantages, vitesse nulle…) |

Index : recherche du bestiaire sur `monster (creatureType, challengeRating, size)` ; assistant sur `spell (level)` et `class_spell (classId)` ; recherche par nom sur `rule_text (lang, name)` avec `pg_trgm`.

### 6.2 Comptes et campagnes (schéma `game`)

#### `app_user`

`user` est un mot réservé de PostgreSQL : la table s'appelle `app_user` (entité `USER` dans les schémas).

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `email` | `citext` unique | ✔ | Identifiant de connexion |
| `role` | enum `user_role` : `admin`, `user` | ✔ | Rôle sur tout le produit, `user` par défaut. À ne pas confondre avec le rôle dans une campagne (`campaign_member.role` : `gm`, `player`) |
| `passwordHash` | `text` | ✔ | Argon2id, 19 Mio de mémoire, 2 itérations, 1 fil (minimum recommandé par l'OWASP) |
| `displayName` | `text` | ✔ | Nom affiché aux autres membres |
| `locale` | `text` | ✔ | Langue de l'interface, `en` par défaut |
| `preferences` | `jsonb` | ✔ | Préférences d'accessibilité (animations des dés, taille de la grille…). `{}` par défaut : jamais `null` |

#### `auth_session`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `userId` | `uuid` FK `app_user` | ✔ | |
| `tokenHash` | `text` unique | ✔ | Empreinte SHA-256 du jeton (256 bits aléatoires) ; le jeton lui-même n'est jamais stocké |
| `client` | enum `web`, `mobile` | ✔ | Cookie de session (web) ou jeton porteur (mobile) |
| `expiresAt` | `timestamptz` | ✔ | 7 jours après l'ouverture, sans prolongation |
| `revokedAt` | `timestamptz` | | Déconnexion. Une session déjà révoquée garde sa première date |

#### `campaign`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `name` | `text` | ✔ | |
| `description` | `text` | | |
| `inviteCodeHash` | `text` | | Empreinte du code d'invitation en cours ; `null` : invitations fermées |
| `inviteExpiresAt` | `timestamptz` | | |
| `version` | `int` | ✔ | Version de l'état de partie, reprise par les projections (ADR-0005) |
| `nextLogSeq` | `bigint` | ✔ | Compteur du journal |

#### `campaign_member`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `campaignId` | `uuid` FK `campaign` | ✔ | PK avec `userId` |
| `userId` | `uuid` FK `app_user` | ✔ | |
| `role` | enum `gm`, `player` | ✔ | Un seul `gm` par campagne (index unique partiel). Un utilisateur peut être `gm` d'une campagne et `player` d'une autre. |
| `joinedAt` | `timestamptz` | ✔ | |

#### `table_view_link`

Lien de la vue de table : lecture seule, révocable par le MJ (ADR-0005).

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `tokenHash` | `text` unique | ✔ | Empreinte du jeton présent dans le lien |
| `revokedAt` | `timestamptz` | | |

#### `note`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `kind` | enum `note`, `npc`, `location`, `quest` | ✔ | |
| `title` | `text` | ✔ | |
| `body` | `text` | | Markdown |
| `visibility` | `visibility` : `gm` ou `public` | ✔ | `gm` par défaut |
| `status` | enum `open`, `done` | | Quêtes uniquement |

#### `document`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `kind` | enum `letter`, `image`, `clue` | ✔ | |
| `title` | `text` | ✔ | |
| `body` | `text` | | Texte de la lettre ou de l'indice |
| `assetId` | `uuid` FK `asset` | | Image |
| `altText` | `text` | | Obligatoire si `assetId` est renseigné (accessibilité) |
| `revealedAt` | `timestamptz` | | `null` : caché aux joueurs |

#### `asset`

Images importées par le MJ : fonds de carte, décors, pions, documents.

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `uploadedBy` | `uuid` FK `app_user` | | Auteur de l'import ; `null` si son compte est supprimé, l'image reste à la campagne |
| `mimeType` | `text` | ✔ | Liste blanche : PNG, JPEG, WebP |
| `sizeBytes` | `int` | ✔ | 20 Mo au plus |
| `widthPx` | `int` | ✔ | 16 384 au plus (limite WebGL) |
| `heightPx` | `int` | ✔ | 16 384 au plus |
| `sha256` | `text` | ✔ | Nom du fichier sur disque (hors de la base) |
| `credit` | `text` | ✔ | Auteur et licence (visuels libres et crédités, §01-C) |
| `createdAt` | `timestamptz` | ✔ | |

Un même fichier n'est enregistré qu'une fois par campagne (index unique sur `campaignId`, `sha256`). Plusieurs campagnes peuvent partager le même fichier sur disque : avant de le supprimer, vérifier qu'aucune autre ligne ne le référence. Le fichier est servi par une route de l'API qui vérifie l'appartenance à la campagne : un joueur ne reçoit pas une image utilisée seulement sur le calque `gm`. Le fichier est enregistré sous le nom `<sha256>.<extension>` dans le dossier `UPLOADS_DIR`, un volume Docker en production.

### 6.3 Personnages

#### `character`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `ownerId` | `uuid` FK `app_user` | ✔ | Joueur propriétaire |
| `campaignId` | `uuid` FK `campaign` | | `null` tant que le personnage n'a rejoint aucune campagne |
| `name` | `text` | ✔ | |
| `status` | enum `draft`, `complete` | ✔ | Un brouillon peut être invalide ; un personnage `complete` a été validé par le moteur |
| `speciesId` | `text` FK `rules.species` | | Obligatoire si `complete` |
| `backgroundId` | `text` FK `rules.background` | | Obligatoire si `complete` |
| `abilityMethod` | enum `pointBuy`, `standardArray`, `roll` | | |
| `baseAbilities` | `jsonb` | | `{ "STR": 15, "DEX": 14, … }` avant bonus. Pour `roll`, les jets sont les lignes `roll` du personnage avec `reason = abilityScores` (pas de référence dans le `jsonb`) ; le moteur vérifie que les valeurs en proviennent |
| `choices` | `jsonb` | | Choix de création hors niveaux : compétences, langues, outils, répartition des bonus de l'historique, équipement de départ |
| `details` | `jsonb` | | Apparence, alignement, personnalité (texte libre) |
| `portraitAssetId` | `uuid` FK `asset` | | |
| `derivedCache` | `jsonb` | | Fiche calculée par le moteur, pour l'affichage seulement (section 5.1) |
| `rulesImportId` | `uuid` FK `rules.import_version` | | Import utilisé pour le dernier calcul |
| `version` | `int` | ✔ | Concurrence (section 2) |

#### `character_level`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `characterId` | `uuid` FK `character` | ✔ | PK avec `level` |
| `level` | `int` 1 à 20 | ✔ | Niveau total atteint par cette ligne (1 à 5 exigés, 6 à 20 en bonus) |
| `classId` | `text` FK `rules.class` | ✔ | |
| `subclassId` | `text` FK `rules.subclass` | | Au niveau où la classe la choisit |
| `hpMethod` | enum `max`, `average`, `roll` | ✔ | `max` imposé au niveau 1 |
| `hpRollId` | `uuid` FK `roll` | | Obligatoire si `hpMethod` vaut `roll`, `null` sinon (contrainte `check`) |
| `choices` | `jsonb` | | Augmentation de caractéristique ou don, sorts appris, options de capacités |

#### `character_state`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `characterId` | `uuid` PK, FK `character` | ✔ | |
| `hpCurrent` | `int` | ✔ | |
| `hpTemp` | `int` | ✔ | 0 par défaut |
| `hitDiceUsed` | `jsonb` | ✔ | Par taille de dé : `{ "d10": 1 }` |
| `spellSlotsUsed` | `jsonb` | ✔ | Par niveau : `{ "1": 2 }` |
| `resourceUses` | `jsonb` | ✔ | Utilisations des capacités limitées : `{ "srd-2024_second-wind": 1 }` |
| `deathSaves` | `jsonb` | ✔ | `{ "successes": 0, "failures": 0 }` |
| `conditions` | `jsonb` | | États hors combat, dont le niveau d'épuisement |
| `currency` | `jsonb` | ✔ | `{ "cp": 0, "sp": 0, "ep": 0, "gp": 15, "pp": 0 }` |
| `notes` | `text` | | Notes du joueur, visibilité `owner` |

#### `known_spell`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `characterId` | `uuid` FK `character` | ✔ | PK avec `spellId` et `classId` |
| `spellId` | `text` FK `rules.spell` | ✔ | |
| `classId` | `text` FK `rules.class` | ✔ | Classe qui donne le sort (caractéristique d'incantation) |
| `prepared` | `bool` | ✔ | Préparé aujourd'hui ; toujours `true` pour un sort connu ou toujours préparé |
| `alwaysPrepared` | `bool` | ✔ | Donné par une capacité, ne compte pas dans la limite |

#### `inventory_item`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `characterId` | `uuid` FK `character` | ✔ | |
| `itemId` | `text` FK `rules.item` | | `null` pour un objet libre |
| `customName` | `text` | | Obligatoire si `itemId` est `null` |
| `customWeightLb` | `numeric` | | Poids d'un objet libre |
| `quantity` | `int` | ✔ | ≥ 1 |
| `equipped` | `bool` | ✔ | Compte pour la CA et les attaques |
| `attuned` | `bool` | ✔ | 3 objets harmonisés au plus (validé par le moteur) |

### 6.4 Cartes

#### `map`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `name` | `text` | ✔ | |
| `gridType` | enum `square`, `hex` | ✔ | |
| `widthCells` / `heightCells` | `int` | ✔ | Taille de la carte en cases |
| `cellPx` | `int` | ✔ | Taille d'une case sur l'image de fond |
| `cellFt` | `int` | ✔ | 5 par défaut |
| `backgroundAssetId` | `uuid` FK `asset` | | `null` si l'image est supprimée |
| `backgroundOffset` | `jsonb` | ✔ | Position du coin haut gauche de l'image par rapport au coin de la grille, en cases (positive : image décalée vers la droite et le bas) ; `{ x: 0, y: 0 }` par défaut |
| `fogEnabled` | `bool` | ✔ | |
| `active` | `bool` | ✔ | Carte montrée aux joueurs. Plusieurs cartes peuvent être actives (groupe séparé). Un joueur ne lit que les cartes actives |

Limites (constantes de `packages/shared`) : 1 à 200 cases de côté, `cellPx` de 20 à 512, `cellFt` de 1 à 100. Le type de grille ne change pas après la création, car les coordonnées n'ont pas le même sens sur une grille carrée et hexagonale.

Coordonnées : en cases, en nombres décimaux (un mur passe entre deux cases, un pion de taille G occupe 2 × 2 cases). Pour une grille hexagonale, hexagones **pointe en haut** et coordonnées axiales `{ x: q, y: r }` : l'hexagone `(0, 0)` est en haut à gauche, les lignes impaires sont décalées d'un demi-hexagone vers la droite, et `cellPx` est la largeur d'un hexagone (d'un côté plat à l'autre). Les longueurs (`width`, `height` d'un rectangle, `backgroundOffset`) se comptent en `cellPx` sur les deux types de grille.

#### `map_layer`

Quatre calques par carte, créés avec elle.

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `mapId` | `uuid` FK `map` | ✔ | |
| `kind` | enum `background`, `decor`, `tokens`, `gm` | ✔ | Unique par carte. `gm` : invisible des joueurs |
| `sortOrder` | `int` | ✔ | Ordre d'affichage |

#### `map_object`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `layerId` | `uuid` FK `map_layer` | ✔ | Calque `background`, `decor` ou `gm`, jamais `tokens`. Le client désigne le calque par son type, le serveur en déduit l'identifiant |
| `assetId` | `uuid` FK `asset` | | Image, ou forme dessinée si `null` |
| `shape` | `jsonb` | ✔ | `{ kind: 'rect', x, y, width, height, rotation }` ou `{ kind: 'polygon', points }` (3 à 100 points), en cases |
| `style` | `jsonb` | | `{ stroke, fill, strokeWidth, opacity }` pour une forme dessinée : couleurs hex, `fill` peut valoir `null`, `strokeWidth` de 0 à 20, `opacity` de 0 à 1 ; `null` pour une image |
| `zIndex` | `int` | ✔ | Ordre d'empilement dans le calque, 0 par défaut ; les objets sont renvoyés dans cet ordre |
| `label` | `text` | | Nom lu par la vue textuelle de la carte (accessibilité) |

#### `wall`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `mapId` | `uuid` FK `map` | ✔ | |
| `x1`, `y1`, `x2`, `y2` | `real` | ✔ | Segment, en cases |
| `kind` | enum `wall`, `door` | ✔ | |
| `doorState` | enum `open`, `closed`, `locked` | | Portes uniquement. Une porte ouverte ne bloque ni la vue ni le déplacement |
| `blocksSight` / `blocksMovement` | `bool` | ✔ | `true` par défaut ; permet une fenêtre (bloque le déplacement, pas la vue) |

#### `fog_change`

Révélations et masquages successifs, appliqués dans l'ordre. L'état du brouillard est leur cumul.

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `mapId` | `uuid` FK `map` | ✔ | |
| `seq` | `bigint` | ✔ | Ordre d'application |
| `mode` | enum `reveal`, `hide` | ✔ | |
| `source` | enum `gm`, `vision` | ✔ | Révélation manuelle par le MJ ou automatique par la ligne de vue |
| `region` | `jsonb` | ✔ | Ensemble de cases ou polygone |

Quand l'historique devient long, le serveur peut le compacter en une seule ligne `reveal` équivalente.

#### `token`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `layerId` | `uuid` FK `map_layer` | ✔ | Calque `tokens` ou `gm`. La carte se déduit du calque : pas de `mapId`, pour éviter deux sources qui se contredisent |
| `characterId` | `uuid` FK `character` | | Exactement un de `characterId` et `monsterId` (contrainte `check`) |
| `monsterId` | `text` FK `rules.monster` | | |
| `label` | `text` | ✔ | « Gobelin 2 » : nom distinct, lu par la vue textuelle |
| `x`, `y` | `real` | ✔ | Position en cases |
| `size` | enum `tiny` à `gargantuan` | ✔ | Reprise de la créature, modifiable |
| `hidden` | `bool` | ✔ | Caché par le MJ même hors brouillard |
| `disposition` | enum `ally`, `neutral`, `enemy` | ✔ | Affichée par une forme et un texte, jamais par la seule couleur |
| `hpCurrent`, `hpMax`, `hpTemp` | `int` | | Monstres uniquement ; `hpMax` tiré ou moyen à la création du pion |
| `assetId` | `uuid` FK `asset` | | Image du pion |

#### `encounter`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `name` | `text` | ✔ | |
| `mapId` | `uuid` FK `map` | | Carte de placement |
| `placedAt` | `timestamptz` | | Date du placement des pions en un clic |
| `notes` | `text` | | Notes du MJ (`gm`) |

#### `encounter_monster`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `encounterId` | `uuid` FK `encounter` | ✔ | |
| `monsterId` | `text` FK `rules.monster` | ✔ | |
| `quantity` | `int` | ✔ | ≥ 1 |
| `positions` | `jsonb` | | Positions prévues sur la carte, une par exemplaire |
| `hidden` | `bool` | ✔ | Pions créés cachés |

### 6.5 Séances, combat, journal et jets

#### `play_session`

Une séance de jeu : délimite « l'historique complet de la session » (§02-E).

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | |
| `startedAt` | `timestamptz` | ✔ | |
| `endedAt` | `timestamptz` | | `null` : séance en cours (une seule par campagne) |

#### `combat`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `sessionId` | `uuid` FK `play_session` | ✔ | |
| `mapId` | `uuid` FK `map` | ✔ | |
| `encounterId` | `uuid` FK `encounter` | | |
| `status` | enum `rollingInitiative`, `active`, `ended` | ✔ | |
| `round` | `int` | ✔ | Commence à 1 |
| `turnIndex` | `int` | ✔ | Position dans l'ordre d'initiative |
| `version` | `int` | ✔ | Concurrence (section 2) |

#### `combatant`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `combatId` | `uuid` FK `combat` | ✔ | |
| `tokenId` | `uuid` FK `token` | ✔ | |
| `initiative` | `int` | | Total du jet |
| `initiativeRollId` | `uuid` FK `roll` | | |
| `turnOrder` | `int` | ✔ | Ordre final, égalités départagées par le MJ |
| `turnState` | `jsonb` | ✔ | Ressources du tour : action, action bonus, réaction, mouvement restant |
| `concentrationEffectId` | `uuid` FK `active_effect` | | Sort maintenu par concentration |
| `defeated` | `bool` | ✔ | Retiré de l'ordre des tours |

#### `active_effect`

Effet en cours sur un combattant, au format des effets génériques (format-des-regles.md, section 4).

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `targetId` | `uuid` FK `combatant` | ✔ | |
| `sourceId` | `uuid` FK `combatant` | | `null` pour un effet libre du MJ |
| `actionId` | `text` | | Action d'origine (`srd-2024_bless`) |
| `effect` | `jsonb` | ✔ | Un effet `condition`, `modifier` ou `custom` |
| `startedRound` | `int` | ✔ | Pour calculer la fin de la durée |
| `usesLeft` | `int` | | Pour un `modifier` limité en utilisations |
| `saveDc` | `int` | | DD retenu pour les sauvegardes répétées |
| `visibility` | `visibility` : `public` ou `gm` | ✔ | |

#### `log_entry`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `campaignId` | `uuid` FK `campaign` | ✔ | Redondant avec la séance, mais nécessaire à la contrainte d'unicité de `seq` |
| `sessionId` | `uuid` FK `play_session` | ✔ | |
| `combatId` | `uuid` FK `combat` | | |
| `seq` | `bigint` | ✔ | Unique avec `campaignId` |
| `actorId` | `uuid` FK `app_user` | ✔ | Qui a confirmé l'action (le MJ, en général) |
| `code` | `text` | ✔ | Code de l'événement (`combat.damageApplied`), traduit par le client |
| `params` | `jsonb` | ✔ | Paramètres du code |
| `forward` | `jsonb` | ✔ | Modifications appliquées (JSON Patch) |
| `inverse` | `jsonb` | ✔ | Modifications inverses, pour l'annulation |
| `undoesId` | `uuid` FK `log_entry` | | Entrée annulée par celle-ci |
| `visibility` | `visibility` | ✔ | Section 5.3 |
| `ownerId` | `uuid` FK `app_user` | | Obligatoire si `visibility` vaut `owner` (contrainte `check`) |

#### `roll`

| Champ | Type | Obl. | Description |
|---|---|---|---|
| `id` | `uuid` PK | ✔ | |
| `userId` | `uuid` FK `app_user` | ✔ | Qui a lancé |
| `sessionId` | `uuid` FK `play_session` | | `null` : jet hors séance (création de personnage, fiche) |
| `characterId` | `uuid` FK `character` | | Personnage concerné |
| `expression` | `text` | ✔ | Telle que saisie, après normalisation (des.md) |
| `reason` | `text` | | Code : `skill.stealth`, `attack`, `initiative`, `abilityScores`, `hitPoints`… |
| `detail` | `jsonb` | ✔ | Résultat de chaque dé, dés gardés, explosions, relances |
| `total` | `int` | ✔ | |
| `visibility` | `visibility` | ✔ | Section 5.3 ; le propriétaire est `userId` |
| `client` | enum `web`, `mobile` | ✔ | Origine du jet |
| `createdAt` | `timestamptz` | ✔ | |

## 7. Suite

- Le schéma Drizzle et les migrations sont écrits (comptes : #22 ; import : #20).
- [donnees-de-regles.md](donnees-de-regles.md) décrit l'import et le contenu de chaque colonne `data` des tables de règles.
- Le rôle de base de données en lecture seule sur `rules` (section 1) n'est pas encore créé : le serveur et l'import utilisent le même rôle.
- La campagne de démonstration (§02-L) sert de jeu d'essai du modèle : 4 personnages, 3 cartes dont une avec murs et portes, une rencontre par carte.
