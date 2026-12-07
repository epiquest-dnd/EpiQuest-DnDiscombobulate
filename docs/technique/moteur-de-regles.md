# Moteur de règles

> Calcul de la fiche de personnage : v1 (issues #28 et #118). Code dans `packages/rules-engine/src/character/`. Le moteur tourne sur le serveur seulement (ADR-0003) ; son API arrive avec l'issue #29. La résolution des actions de combat suit le [format des règles](format-des-regles.md) (issues #38 et #44).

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
