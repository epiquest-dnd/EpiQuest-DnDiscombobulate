# Moteur de dés

> Analyseur de notation (issue #21) et lancer côté serveur (issue #26, §5) : v1, code dans `packages/rules-engine/src/dice/` et `apps/server/src/modules/rolls/`. Les probabilités (§6) et l'enregistrement des jets restent à écrire.

## 1. Exigences (§02-E)

- Notation complète : `2d6+3`, `4d6kh3`, avantage et désavantage, dés explosifs, relances, plusieurs groupes de dés dans une expression.
- Erreurs de saisie **expliquées**.
- Jets **côté serveur** avec un générateur aléatoire sûr.
- Jets publics, privés (MJ seul) ou cachés (jets du MJ) ; historique complet de la session.
- Probabilités d'une expression : minimum, maximum, moyenne, distribution.

## 2. Grammaire (EBNF)

```ebnf
expression  = term , { ( "+" | "-" ) , term } ;
term        = dice | integer | reference ;            (* reference : avec l'option, §2.3 *)
dice        = [ integer ] , "d" , sides , { modifier } ;
sides       = integer | "%" ;                         (* d% = d100 *)
modifier    = keep | drop | explode | reroll | advantage ;
keep        = ( "kh" | "kl" | "k" ) , integer ;      (* k = kh *)
drop        = ( "dh" | "dl" ) , integer ;
explode     = "!" , [ compare ] ;                    (* par défaut : face maximale *)
reroll      = ( "r" | "ro" ) , compare ;             (* r = tant que, ro = une fois *)
advantage   = "adv" | "dis" ;                        (* d20adv = 2d20kh1 *)
compare     = [ "<" | ">" | "<=" | ">=" | "=" ] , integer ;   (* sans opérateur : = *)
reference   = identifier , "." , identifier , { "." , identifier } ;
integer     = digit , { digit } ;
```

- **Insensible à la casse** (`2D6KH1` = `2d6kh1`), sauf les références.
- **Espaces** ignorées autour des éléments (`2d6 kh3 + 4`), mais elles séparent deux éléments : `2d6 3` est une erreur (opérateur manquant), pas `2d63`.
- Pas de signe devant le premier terme : `-2` ou `+3` seuls sont refusés.

| Exemple | Sens |
|---|---|
| `2d6+3` | 2 dés à 6 faces + 3 |
| `d20` | 1 dé à 20 faces (nombre omis = 1) |
| `4d6kh3` | 4d6, garder les 3 plus hauts |
| `2d20kl1` | garder le plus bas |
| `4d6dl1` | écarter le plus bas (= `4d6kh3`) |
| `d20adv` | avantage (= `2d20kh1`) |
| `d20dis` | désavantage (= `2d20kl1`) |
| `3d6!` | dés explosifs : sur un 6, on relance et on ajoute |
| `3d6!>=5` | explosent sur 5 et 6 |
| `2d6r<2` | relancer les 1 tant qu'on en obtient |
| `2d6ro1` | relancer les 1 une seule fois |
| `4d6r1!kh3` | plusieurs modificateurs sur un même groupe |
| `1d8+2d6+4` | plusieurs groupes |
| `d%` | 1d100 |

### 2.1 Règles de combinaison

- Un groupe a **au plus un** modificateur de chaque catégorie : sélection (`kh`, `kl`, `k`, `dh`, `dl`, `adv`, `dis`), explosion (`!`), relance (`r`, `ro`). `d20adv kh1` est refusé.
- L'avantage porte sur **un seul** dé : `d20adv` ou `1d20adv`, jamais `2d20adv`.
- Garder : entre 1 et le nombre de dés lancés. Écarter : moins que le nombre de dés lancés.
- Une explosion ou une relance `r` qui porte sur **toutes** les faces ne finirait jamais : refusée. `ro` peut porter sur toutes les faces (une seule relance). Une condition qui ne porte sur **aucune** face est refusée aussi.

### 2.2 Résultat de l'analyse

`parseDice(saisie)` renvoie `{ ok: true, expression }` ou `{ ok: false, error }`, sans lever d'exception : le web pourra s'en servir pour valider la saisie en direct.

- `expression.terms` : liste de termes signés (`sign` : `1` ou `-1`). Un groupe de dés donne `count`, `sides`, `keep` (`{ highest, count }`), `explode` et `reroll` (conditions `{ operator, value }`), `advantage`, et sa position dans la saisie (`span`).
- **Normalisation** : écarter et l'avantage sont ramenés à `keep`. `4d6dl1` donne `keep: { highest: true, count: 3 }` ; `d20adv` donne `count: 2`, `keep: { highest: true, count: 1 }`, `advantage: "adv"`. Le lancer (#26) n'a donc qu'un cas à traiter.

### 2.3 Références (format des règles)

Avec l'option `{ references: true }`, un terme peut être une référence du [format des règles](format-des-regles.md#valeurs-et-expressions) : `caster.mod.STR + 1d6`. Une référence contient au moins un point, ce qui la distingue d'un dé (`d6`). L'analyseur ne vérifie que sa forme ; la liste des références connues est vérifiée par la validation du format (format-des-regles.md, section 9). Sans l'option (saisie des joueurs), une référence est une erreur.

## 3. Limites (anti-abus)

Constantes `DICE_LIMITS` :

| Limite | Valeur |
|---|---|
| Longueur de la saisie | 200 caractères |
| Dés lancés par expression (tous groupes, avantage compté 2) | 100 |
| Faces par dé | 1000 |
| Nombre écrit dans la saisie | 1 000 000 |
| Explosions par dé (au lancer) | 20 |
| Relances par dé avec `r` (au lancer) | 100 |

## 4. Messages d'erreur

Chaque erreur donne un **code**, la **position** (`index` à partir de 0 et `length` ; une longueur 0 désigne l'endroit où il manque quelque chose), des **paramètres** et, quand une correction est évidente, une **suggestion** : la saisie corrigée, qui s'analyse sans erreur.

Le serveur renvoie le code (ADR-0004) ; l'interface affiche le message traduit, avec la position **comptée à partir de 1**. Le champ `message` contient le texte anglais par défaut, pour les journaux.

| Code | Exemple | Message (fr) | Suggestion |
|---|---|---|---|
| `empty` | (vide) | L'expression est vide. Exemple : 2d6+3. | |
| `tooLong` | 201 caractères | L'expression est trop longue (200 caractères au plus). | |
| `unexpectedCharacter` | `2d6x` | Caractère inattendu « x » (position 4). | |
| `expectedTerm` | `+3` | Il manque un nombre ou des dés avant « + » (position 1). | `3` |
| `missingOperator` | `2d6 3` | Il manque « + » ou « - » (position 5). | `2d6+3` |
| `doubleOperator` | `2d6++3` | Deux opérateurs se suivent (position 5). | `2d6+3` |
| `trailingOperator` | `2d6+` | L'expression finit par « + » : ajoutez un nombre ou des dés. | `2d6` |
| `missingSides` | `2d` | Il manque le nombre de faces après « d » (position 3). Exemple : 2d6. | `2d6` |
| `zeroDice` | `0d6` | Il faut lancer au moins un dé. | `1d6` |
| `zeroSides` | `2d0` | Un dé a au moins une face (position 3). | |
| `tooManySides` | `d1001` | Un dé a au plus 1000 faces. | |
| `tooManyDice` | `60d6+50d6` | 100 dés au plus par jet (110 demandés). | |
| `numberTooLarge` | `2d6+9999999` | Nombre trop grand (position 5). | |
| `missingModifierValue` | `4d6kh` | Il manque un nombre après « kh » (position 6). | `4d6kh3` |
| `duplicateModifier` | `2d6!!` | « ! » est utilisé deux fois sur les mêmes dés. | `2d6!` |
| `conflictingModifiers` | `4d6kh3dl1` | « dl1 » ne se combine pas avec « kh3 » sur les mêmes dés. | `4d6kh3` |
| `keepTooMany` | `4d6kh5` | Impossible de garder 5 dés sur 4 lancés. | |
| `keepNone` | `4d6kh0` | Il faut garder au moins un dé. | |
| `dropAll` | `4d6dl4` | Impossible d'écarter 4 dés sur 4 : il faut en garder au moins un. | |
| `advantageCount` | `2d20adv` | L'avantage et le désavantage portent sur un seul dé (d20adv). | `d20adv` |
| `infiniteExplosion` | `1d1!` | Toutes les faces d'un d1 exploseraient : le jet ne finirait jamais. | |
| `infiniteReroll` | `d6r<=6` | Toutes les faces d'un d6 seraient relancées : le jet ne finirait jamais. | |
| `neverMatches` | `1d6r7` | Aucune face d'un d6 ne remplit cette condition (position 4). | |

Après un opérateur seul (`2d6r<`, `3d6!>=`), la suggestion complète la condition pour qu'une seule face la remplisse (`2d6r<2`, `3d6!>=6`).

Les messages sont annoncés aux lecteurs d'écran (zone `aria-live`), et la partie fautive de la saisie est signalée autrement que par la couleur.

## 5. Lancer

- Générateur cryptographiquement sûr du système, côté serveur uniquement.
- Tirage sans biais (rejet des valeurs hors plage plutôt que modulo).
- L'évaluateur `rollDice(expression, rollDie)` reçoit le générateur en paramètre : faces imposées dans les tests unitaires, `crypto.randomInt` de Node en production (`rolls.service.ts`).

**API : `POST /api/rolls`** (session obligatoire), corps `{ "expression": "1d20adv+5" }`. Le client n'envoie jamais de résultat. Réponse `RollResult` :

```json
{
  "expression": "1d20adv+5",
  "total": 22,
  "terms": [
    { "type": "dice", "sign": 1, "sides": 20, "subtotal": 17, "dice": [
      { "faces": [4], "rerolled": [], "value": 4, "kept": false },
      { "faces": [17], "rerolled": [], "value": 17, "kept": true }
    ] },
    { "type": "constant", "sign": 1, "value": 5 }
  ]
}
```

- `faces` a plusieurs valeurs quand le dé a explosé : elles s'ajoutent au **même** dé, donc `kh` et `kl` comparent des dés explosions comprises.
- `rerolled` : faces relancées, qui ne comptent pas. `kept: false` : dé écarté.
- Expression invalide : 400 `rolls.invalidExpression`, avec dans `fields[0]` le code `dice.*` (§4), la position et la suggestion.
- Les jets ne sont **pas encore enregistrés** (table `roll` du modèle de données, journal de séance).

## 6. Probabilités

- Distribution exacte par **convolution** pour les sommes de dés simples.
- Garder/écarter (`kh`, `kl`, `dh`, `dl`) : énumération exacte tant que le nombre de combinaisons reste raisonnable, sinon simulation (Monte-Carlo) signalée comme approximation.
- Explosions : distribution tronquée à la limite d'explosions.
- Affichage : graphique **et** tableau équivalent (accessibilité).

## 7. Tests

- Analyseur : un test par élément de la grammaire et par code d'erreur, avec sa position et sa suggestion (`dice.parser.test.ts`). Un test vérifie que chaque code est couvert, un autre que chaque suggestion s'analyse sans erreur.
- Évaluateur : résultats exacts avec des faces imposées (`dice.roll.test.ts`).
- **Tests statistiques** (exigés) : khi-deux sur 100 000 tirages de `d20`, et de `4d6kh3` contre la distribution exacte de ses 1296 combinaisons (`rolls.service.test.ts`). Seuils larges : moins d'une chance sur un million d'échouer par hasard.
