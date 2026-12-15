# Moteur de règles

> Calcul de la fiche de personnage : v1 (issues #28 et #118), code dans `packages/rules-engine/src/character/`. API : `POST /api/characters/compute` (issue #29, §6). Le moteur tourne sur le serveur seulement (ADR-0003). La résolution des actions de combat suit le [format des règles](format-des-regles.md) (issues #38 et #44).

## 1. Principe

```
brouillon (choix du joueur) ──┐
                              ├─► computeCharacter ─► { sheet, issues }
données de règles (SRD) ──────┘
```

- **Entrée 1 : le brouillon** (`CharacterDraft`, `packages/shared/src/character.ts`). Il contient seulement les **choix** du joueur, jamais les résultats (modèle de données §5.1) : espèce, taille, historique, méthode et valeurs de base des caractéristiques, bonus d'historique, compétences choisies, un niveau par ligne (classe, sous-classe, méthode de PV, augmentation, don, expertise) et l'inventaire. Tout est facultatif : un brouillon se remplit au fil de l'assistant.
- **Entrée 2 : les données de règles** (`RulesLookup`). C'est l'accès par identifiant aux classes, sous-classes, espèces, historiques, dons et objets. Elles viennent des colonnes `data` du schéma `rules` ([donnees-de-regles.md](donnees-de-regles.md)) ; le serveur les convertit avec `rulesLookup()` (`apps/server/src/modules/srd/srd.rules.ts`).
- **Sortie** : la fiche calculée (`CharacterSheet`), et la liste des problèmes du brouillon (`issues`), au format `FieldError` de l'API : chemin du champ, code à traduire côté client, paramètres.

Le moteur est une **fonction pure** : ni base de données, ni réseau, ni hasard. Les jets (PV, caractéristiques) sont lancés par le serveur (#26) et arrivent dans le brouillon comme des valeurs.

**Piloté par les données.** Rien ne dépend du nom d'une classe ou d'une espèce : dé de vie, sauvegardes, Défense sans armure, emplacements de sorts, bonus de PV d'espèce, bonus d'initiative d'un don… tout vient des données. Seules les **règles générales** du SRD sont dans le code (calcul d'un modificateur, de la CA, des PV, de la charge), ainsi que la liste des 18 compétences et de leur caractéristique (`packages/shared/src/rules.ts`).

## 2. Les calculs

| Valeur | Règle (SRD 5.2) | Données utilisées |
|---|---|---|
| **Caractéristiques** | Base + bonus d'historique (+2/+1 ou +1/+1/+1, sur les trois caractéristiques proposées par l'historique) + augmentations de niveau (+2, ou +1/+1). Une augmentation ne fait pas dépasser 20. | `background.abilityScores` |
| **Modificateur** | (valeur − 10) / 2, arrondi à l'inférieur (`abilityModifier`) | |
| **Bonus de maîtrise** | Table de la classe au niveau du personnage ; à défaut, 2 + (niveau − 1) / 4 | `class.progression.proficiencyBonus` |
| **Sauvegardes** | Modificateur, + maîtrise pour les deux sauvegardes de la classe | `class.savingThrows` |
| **Compétences** | Modificateur de la caractéristique associée, + maîtrise si la compétence est maîtrisée (historique ou choix), + maîtrise **doublée** pour l'expertise | `background.skillProficiencies`, choix du brouillon |
| **Perception passive** | 10 + bonus de Perception | |
| **Initiative** | Modificateur de Dextérité, + maîtrise par don qui le donne (Vigilant) | `feat.initiativeBonus` |
| **Classe d'armure** | Armure portée : base de l'armure + Dextérité (plafonnée pour une armure intermédiaire, rien pour une lourde). Sans armure : 10 + Dextérité, ou la **Défense sans armure** de la classe si elle est meilleure (10 + deux modificateurs ; sans bouclier pour le Moine). + bonus du bouclier. | `item.armor`, `class.unarmoredDefense` |
| **Vitesse** | Vitesse de l'espèce ; −10 pieds en armure dont la Force exigée n'est pas atteinte | `species.speedFt`, `item.armor.strengthRequired` |
| **PV maximum** | Niveau 1 : dé de vie au maximum. Niveaux suivants : maximum, moyenne (moitié du dé + 1) ou jet. Chaque niveau ajoute le modificateur de Constitution (au moins 1 PV gagné) et le bonus d'espèce (Ténacité naine) | `class.hitDie`, `species.hpBonusPerLevel` |
| **Dés de vie** | Un dé de vie de la classe par niveau | `class.hitDie` |
| **Incantation** | DD = 8 + maîtrise + modificateur ; attaque = maîtrise + modificateur ; emplacements, magie de pacte, sorts mineurs et préparés lus dans la table de la classe | `class.spellcastingAbility`, `class.progression` |
| **Poids porté** | Somme des poids × quantités de l'inventaire | `item.weightLb` |
| **Capacité de charge** | Force × 15 lb (traîner, soulever, pousser : × 30), × 0,5 pour une créature Très petite, × 2 Grande, × 4 Très grande, × 8 Gigantesque. Au-delà : `overCapacity` | `species.sizes`, taille choisie |

## 3. Problèmes signalés

Le moteur calcule toujours ce qu'il peut. Il ne renvoie **pas de fiche** (`sheet: null`) seulement s'il manque l'essentiel : une classe connue au niveau 1 ou l'une des six caractéristiques. Chaque problème a un chemin qui désigne le champ du brouillon (`levels.2.hpRoll`), pour l'afficher à côté.

| Code | Chemin | Sens |
|---|---|---|
| `character.noLevels` | `levels` | Aucun niveau : choisir une classe |
| `character.levelsNotSequential` | `levels.i.level` | Les niveaux doivent se suivre (1, 2, 3…) |
| `character.multiclassNotSupported` | `levels.i.classId` | Le multiclassage n'est pas prévu en v1 |
| `character.unknownClass`, `unknownSubclass`, `unknownSpecies`, `unknownBackground`, `unknownFeat`, `unknownItem` | le champ | Identifiant absent des données de règles |
| `character.subclassOfOtherClass` | `levels.i.subclassId` | Sous-classe d'une autre classe |
| `character.subclassTooEarly` | `levels.i.subclassId` | Sous-classe choisie avant son niveau (`params.level`) |
| `character.missingAbility` | `baseAbilities.X` | Caractéristique de base manquante |
| `character.backgroundRequired` | `backgroundBonuses` | Bonus d'historique sans historique |
| `character.backgroundBonusNotAllowed` | `backgroundBonuses.X` | Caractéristique hors de celles de l'historique (`params.allowed`) |
| `character.invalidBackgroundBonuses` | `backgroundBonuses` | Ni +2/+1, ni +1/+1/+1 |
| `character.invalidAbilityIncrease` | `levels.i.abilityIncrease` | Ni +2, ni +1/+1 |
| `character.abilityAboveMaximum` | `abilities.X` | Une augmentation dépasserait 20 (ramenée à 20) |
| `character.expertiseWithoutProficiency` | `levels.i.expertise.j` | Expertise dans une compétence non maîtrisée (ignorée) |
| `character.missingHpRoll`, `hpRollOutOfRange` | `levels.i.hpRoll` | Jet de PV absent ou supérieur au dé (moyenne utilisée) |
| `character.severalArmors`, `severalShields` | `inventory.i.equipped` | Une seule armure et un seul bouclier portés (le premier compte) |
| `character.tooManyAttunedItems` | `inventory` | 3 objets harmonisés au plus |
| `character.sizeNotAvailable` | `size` | Taille que l'espèce ne permet pas (`params.allowed`) |

**Hors de cette version** (issue #32, validation des choix de l'assistant) : le nombre de compétences choisies par source, les augmentations aux seuls niveaux qui en donnent, les prérequis de dons, les sorts autorisés, la validité des caractéristiques selon la méthode (achat de points, tableau standard, jets du serveur).

## 4. Personnages de référence

Quatre brouillons complets, avec les données réelles du SRD (`apps/server/src/test/reference-characters.ts`). Leurs fiches attendues sont **calculées à la main** dans `apps/server/src/modules/srd/srd.rules.test.ts`, avec le détail du calcul en commentaire.

| Personnage | Ce qu'il vérifie |
|---|---|
| **Bruna**, guerrière humaine niveau 1, Soldat | Tableau standard, bonus +2/+1, don d'origine en plus (Humain), Vigilant, cotte de mailles + bouclier (CA 18), Force exigée par l'armure |
| **Elara**, magicienne elfe niveau 3, Sage, Évocatrice | Achat de points, sous-classe, PV max puis moyenne puis jet, incantation (DD 13, emplacements 4/2, 3 sorts mineurs, 6 préparés), sans armure |
| **Pip**, roublard halfelin niveau 2, Criminel | Jets de caractéristiques, expertise (Discrétion +7), Vigilant par l'historique, armure de cuir, taille Petite |
| **Thorgar**, barbare naine niveau 5, Soldat, Berserker | Bonus +1/+1/+1, augmentation de niveau 4, maîtrise +3, Défense sans armure avec bouclier (CA 17), Ténacité naine (60 PV) |

Les cas limites (Dextérité plafonnée, Constitution négative, Moine avec bouclier, magie de pacte, chaque problème signalé) sont testés sur de petites données dans `packages/rules-engine/src/character/compute.test.ts`.

## 5. Pas encore pris en compte

- Les pénalités d'une armure sans la formation correspondante (désavantage, pas de sorts).
- Les effets des dons autres que le bonus d'initiative, et des traits d'espèce autres que la vitesse, la taille et la Ténacité naine : ils seront décrits au [format des règles](format-des-regles.md) (#38).
- Les attaques d'armes et les actions : #38 et #44.
- L'état courant (PV actuels, emplacements utilisés, états, épuisement) : #55.
- La montée de niveau assistée (choix proposés à chaque niveau) : #53.

## 6. API : `POST /api/characters/compute`

Le web et le mobile envoient le **brouillon complet** à chaque étape de l'assistant et reçoivent tout ce qu'il faut pour l'afficher. Rien n'est enregistré. Session obligatoire : cookie (web) ou `Authorization: Bearer` (mobile), sur le même point d'API. Contrat complet dans la spec OpenAPI (`/api/docs`, schémas `CharacterDraft` et `CharacterComputation` de `packages/shared`).

**Requête** : un `CharacterDraft` (§1).

```json
{
  "speciesId": "srd-2024_human",
  "backgroundId": "srd-2024_soldier",
  "baseAbilities": { "STR": 15, "DEX": 14, "CON": 13, "INT": 8, "WIS": 12, "CHA": 10 },
  "backgroundBonuses": { "STR": 2, "CON": 1 },
  "skills": ["perception", "survival", "insight"],
  "levels": [{ "level": 1, "classId": "srd-2024_fighter", "hpMethod": "max" }],
  "inventory": [{ "itemId": "srd-2024_chain-mail", "equipped": true }]
}
```

**Réponse 200** (`CharacterComputation`) :

| Champ | Contenu |
|---|---|
| `sheet` | La fiche calculée (§2), ou `null` s'il manque une classe au niveau 1 ou une caractéristique |
| `issues` | Les problèmes du brouillon (§3) : `path`, `code` à traduire, `params`, et `message` en anglais pour les développeurs |
| `choices` | Les choix encore possibles, tirés des données : tailles de l'espèce (`size`), caractéristiques de l'historique (`backgroundBonuses`), compétences de la classe hors celles déjà données (`classSkills` : `count` et `options`), sous-classe une fois son niveau atteint (`subclass`), niveaux d'augmentation pas encore choisis (`abilityScoreImprovementLevels`), prochain niveau (`nextLevel`) |
| `complete` | `true` si le brouillon peut devenir un personnage terminé : fiche calculée, espèce et historique choisis, aucun problème |

**Erreurs** (format `ApiError`, prise-en-main.md §4) : `400 characters.invalidDraft` pour un brouillon mal formé (type, borne, compétence inconnue), avec les erreurs par champ dans `fields` ; `401 auth.unauthenticated` ; `503 rules.unavailable` si le SRD n'est pas importé (`npm run srd:import`).

**Données de règles** : chargées depuis la base au premier appel et gardées en mémoire (`RulesService`, module `srd`). Chaque appel vérifie par une petite requête que le dernier import du SRD n'a pas changé ; sinon, elles sont rechargées.

### Temps de réponse

Chaque réponse porte l'en-tête `Server-Timing: rules;dur=…, engine;dur=…` (chargement des règles, calcul), visible dans l'onglet Réseau du navigateur. Mesure de bout en bout en HTTP, avec `npm run bench:characters` (400 appels sur les personnages de référence, base de développement avec le SRD importé) :

| Mesure (2026-12-07, poste de développement) | Temps |
|---|---|
| Premier appel, chargement des règles depuis la base | 36 ms |
| Médiane | 2,3 ms |
| 95e centile | 3,0 ms |
| 99e centile | 4,5 ms |

À refaire sur le VPS de production lors des mesures de performance (exploitation.md, « Mesures »).

## 7. Fiche interactive (web)

Issue #33. La fiche affiche tout ce que renvoie l'API (§6) et lance les jets par `POST /api/rolls` ([des.md §5](des.md#5-lancer)). Aucun calcul de règles côté client.

| Fichier (`apps/web/src/`) | Rôle |
|---|---|
| `components/CharacterSheet.vue` | La fiche. Reçoit un brouillon et le résultat du calcul, émet `roll` ; ne charge rien |
| `components/RollButton.vue` | Une valeur qu'on peut lancer : un vrai bouton |
| `components/RollLog.vue` | Dernier résultat, annoncé aux lecteurs d'écran (`role="status"`), et les 9 précédents |
| `dice-rolls.ts` | Appel au serveur et historique de la page |
| `pages/characters/examples/[characterId].vue` | Les quatre personnages de référence (§4) |

- **Jets** : tests et sauvegardes des six caractéristiques, 18 compétences, initiative, dé de vie, attaque de sort. Avantage et désavantage s'appliquent aux d20, pas au dé de vie.
- **Accessibilité** : maîtrise (●), expertise (◆), dé écarté, 20 et 1 naturels, surcharge sont toujours écrits en toutes lettres. Le focus reste sur le bouton après un jet, et le bandeau des résultats ne le masque jamais (testé touche par touche dans `e2e/character-sheet.spec.ts`).

**Limites actuelles** : les personnages ne sont pas encore enregistrés, la page ne montre donc que des exemples ; une page de personnage enregistré réutilisera les mêmes composants. Les PV actuels (et l'alerte « PV bas ») viennent avec #55. Les noms (classe, objets) sont tirés des clés du SRD tant que l'API ne renvoie pas les textes de `rules.rule_text`.
