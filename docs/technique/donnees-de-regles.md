# Données de règles : import du SRD

> Décision : [ADR-0006](adr/0006-import-srd.md). Tables : [modèle de données §6.1](modele-de-donnees.md#61-données-de-règles-schéma-rules). Issue #20.

Le contenu du SRD 5.2 (espèces, classes, historiques, dons, sorts, objets, monstres, états) est téléchargé une fois depuis l'API v2 d'Open5e, figé dans le dépôt, puis importé dans le schéma `rules`. Le produit ne dépend jamais de l'API.

## 1. En pratique

```bash
npm run srd:import   # importe le cache dans la base de DATABASE_URL (rejouable)
npm run srd:fetch    # retélécharge le SRD depuis Open5e et remplace le cache (rare)
```

- **`srd:import`** lit uniquement le cache. Relancé sur le même cache, il ne réécrit rien. Il est lancé à chaque déploiement, après les migrations ([exploitation.md §5](exploitation.md#5-déploiement-continu)).
- **`srd:fetch`** prend une dizaine de minutes (l'API est lente). Ensuite : relancer l'import, vérifier le diff du cache, committer le cache avec le code qui en dépend.

## 2. Le cache

`apps/server/srd/open5e-v2/srd-2024/` : un fichier JSON par ressource Open5e, plus `manifest.json` (date du téléchargement, nombre d'entrées et empreinte SHA-256 de chaque fichier).

| Fichier | Entrées | Devient |
|---|---|---|
| `species.json` | 9 | `rules.species` |
| `classes.json` | 24 | `rules.class` (12) et `rules.subclass` (12) |
| `backgrounds.json` | 4 | `rules.background` |
| `feats.json` | 17 | `rules.feat` |
| `spells.json` | 339 | `rules.spell` et `rules.class_spell` |
| `items.json`, `magicitems.json` | 203 + 760 | `rules.item` |
| `weapons.json`, `armor.json` | 38 + 13 | détails d'arme et d'armure dans `item.data` |
| `creatures.json` | 331 | `rules.monster` |
| `conditions.json` | 15 | `rules.condition` |

Règles du cache :

- **Seul le document `srd-2024` y entre.** Open5e ignore le filtre `document__key` sur `items`, `magicitems` et `weapons`, et renvoie aussi le SRD 2014 et des livres tiers sous d'autres licences : `srd:fetch` les écarte avant d'écrire, et l'import refuse toute entrée d'un autre document.
- **États** : Open5e les range dans le document `core`, avec une description par système de jeu. Seuls les 15 états du SRD sont gardés, avec leur seule description `srd-2024`.
- **Ne jamais modifier le cache à la main** : l'import vérifie chaque fichier contre son empreinte et refuse un cache modifié. Prettier l'ignore pour la même raison.
- Les images d'Open5e (CC BY-NC) ne sont pas téléchargées.

## 3. L'import

Code : `apps/server/src/modules/srd/`.

| Fichier | Rôle |
|---|---|
| `srd.cache.ts` | Lecture et écriture du cache, filtre `srd-2024`, empreintes |
| `open5e.client.ts` | Appels à l'API, page par page, avec nouvelles tentatives (utilisé par `srd:fetch` seulement) |
| `srd.mapping.ts` | Conversion d'une réponse Open5e en entrée du schéma `rules`, avec un schéma zod des champs utilisés |
| `srd.import.ts` | Écriture en base, idempotente |
| `cli/fetch.ts`, `cli/import.ts` | Commandes `srd:fetch` et `srd:import` |

Déroulement de `srd:import` :

1. Une ligne `import_version` est créée (`running`), avec l'empreinte du cache et sa date de téléchargement.
2. Tout le cache est converti. Une entrée d'un autre document, ou dont le format ne correspond plus au schéma zod, arrête l'import avec un message qui nomme l'entrée et le champ.
3. Dans **une transaction**, pour chaque type : l'empreinte de chaque entrée convertie est comparée à `rule_entry.source_hash`. Seules les entrées nouvelles ou modifiées sont écrites ; une entrée modifiée repasse en relecture `auto`.
4. `import_version` passe à `succeeded`, avec le bilan par type, ou à `failed` : la transaction est alors annulée et la base garde l'import précédent.

Une entrée qui disparaît du cache **n'est pas supprimée** : des personnages ou des rencontres peuvent y faire référence (modèle de données §1). L'import le signale dans ses journaux.

## 4. Contenu des colonnes `data`

Principe : **aucun texte affichable dans `data`** (modèle de données §2). Les noms et descriptions sont dans `rule_text`, en anglais ; les textes secondaires dans `rule_text.extra`, indexés par l'identifiant utilisé dans `data`. Les valeurs suivent le SRD : distances en pieds, caractéristiques `STR` à `CHA`.

| Table | `data` | `rule_text.extra` |
|---|---|---|
| `species` | `sizes` (taille par défaut en tête), `hpBonusPerLevel` (Ténacité naine), `traits[]` (`id`, `type`, `order`), `subspeciesOf` | `traits` : nom et texte de chaque trait |
| `class` | `casterType`, `savingThrows`, `skillChoices` (`{ count, options }`), `armorTraining` (`light`, `medium`, `heavy`, `shield`), `unarmoredDefense` (`{ abilities, shieldAllowed }` ou `null`), `progression` (par niveau 1 à 20 : `proficiencyBonus`, `spellSlots` des niveaux 1 à 9, `pactMagic`, `cantrips`, `preparedSpells`), `features[]` : `id` (clé Open5e), `type`, `levels` (niveaux où elle est gagnée), `table` (colonne de la table de classe par niveau) | `features` : nom, texte, précisions par niveau ; `hitPoints` |
| `subclass` | `features[]`, comme `class` | `features` |
| `feat` | `benefitCount`, `initiativeBonus` (`proficiencyBonus` pour Vigilant) ; `prerequisite` (colonne) : `{ level }` quand le prérequis a un niveau | `prerequisite`, `benefits` |
| `background` | `abilityScores`, `skillProficiencies`, `featOption` (`cleric` pour « Magic Initiate (Cleric) ») ; `feat_id` (colonne) | un texte par avantage (`equipment`, `tool_proficiency`…) |
| `spell` | `castingTime`, `range`, `components`, `duration`, `savingThrow`, `attackRoll`, `damageRoll`, `damageTypes`, `shape`, `castingOptions` (valeurs par niveau d'emplacement) | `higherLevel`, `range`, `material`, `reactionCondition` |
| `item` | `sourceCategory` (catégorie Open5e, plus fine que `category`), `weapon` (dés, type de dégâts, portées, propriétés et bottes), `armor` (CA de base, modificateur de Dex et son plafond, Force requise, désavantage en Discrétion) | `attunement`, `weaponProperties` |
| `monster` | CA, PV, dés de vie, vitesses, caractéristiques, sauvegardes, compétences, sens, résistances et immunités (clés), langues (clés), `actions[]` (`id` = clé du monstre + nom : `srd-2024_aboleth.tentacle`, type, coût légendaire, limites d'usage, `attacks[]` : bonus, allonge, portée, dégâts) | `actions` et `traits` : nom et texte ; alignement, détail de CA, langues |
| `condition` | `{}` : effets à décrire avec le moteur (format-des-regles.md) | — |

**À compléter (issue #38)** : les sorts et les attaques gardent ici les champs d'Open5e, nettoyés de leurs textes. Leur conversion au [format des règles](format-des-regles.md) (actions, effets, `review`) se fera avec l'issue #38, qui décrira aussi ces schémas en zod dans `packages/shared`.

## 5. Particularités des données d'Open5e

| Constat | Traitement |
|---|---|
| Une même clé pour deux types : `srd-2024_shield` (sort et objet), `srd-2024_druid` (classe et monstre), six montures (objet et monstre) | Clé (`kind`, `id`) dans `rule_entry` et `rule_text` |
| Tous les objets ont la taille `tiny` | Taille des objets ignorée |
| Sauvegardes fausses dans le champ `saving_throws` : Guerrier (Dex au lieu de Con), Moine (Sag au lieu de For) | Lues dans le tableau « Core Traits » de la classe, qui reprend le texte du SRD |
| Le bouclier est rangé parmi les armures lourdes (`heavy`, CA de base 2) | Catégorie `shield` : il s'ajoute à l'armure au lieu de la remplacer |
| Lignes des tables de classe dans le désordre (niveaux 1, 10, 11…, puis 2), parfois répétées | Remises dans l'ordre ; pour un niveau répété, la dernière ligne compte |
| Fautes de frappe dans les tableaux de classe (« Na ture », « In sight ») | Noms de compétences comparés sans les espaces |
| Compétences au choix, formation aux armures, Défense sans armure, Ténacité naine, bonus de Vigilant : seulement en texte | Lus dans le texte avec des expressions précises ; un texte inattendu arrête l'import (compétences) ou laisse la donnée vide |
| Les objets magiques ont un prix de 0 | `cost_cp` à `null` |
| Le type de dégâts d'une attaque de monstre est parfois dans `extra_damage_type` | Repris comme type principal quand il n'y a pas de dégâts supplémentaires |
| Caractéristique d'incantation donnée seulement dans le texte (« Charisma is the spellcasting ability… ») | Lue dans le texte de la capacité *Spellcasting* ou *Pact Magic* |
| Une variante d'objet par ligne (une armure adamantine par type d'armure) | Gardées séparément : chacune est un objet qu'un personnage peut posséder |
