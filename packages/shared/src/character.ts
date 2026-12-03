import { z } from 'zod';
import { abilitySchema, CREATURE_SIZES, skillSchema } from './rules.ts';

// Brouillon de personnage : les CHOIX du joueur, jamais les résultats (modele-de-donnees.md §5.1).
// Le web et le mobile l'envoient au serveur, qui le passe au moteur de règles et renvoie la
// fiche calculée (issue #29). Tout est facultatif : un brouillon se remplit au fil de l'assistant.
// Les identifiants sont ceux des données de règles (`srd-2024_fighter`).

const ruleId = z.string().min(1);

/** Valeurs par caractéristique, toutes facultatives : `{ "STR": 15, "DEX": 14 }`. */
const abilityValues = (value: z.ZodType<number>) => z.partialRecord(abilitySchema, value);

export const abilityMethodSchema = z.enum(['pointBuy', 'standardArray', 'roll']);
export const hpMethodSchema = z.enum(['max', 'average', 'roll']);

/** Un niveau gagné, avec les choix faits à ce niveau (table character_level). */
export const characterLevelSchema = z
  .object({
    /** Niveau total atteint : 1 pour le premier, puis 2, 3… sans trou. */
    level: z.int().min(1).max(20),
    classId: ruleId,
    /** À partir du niveau où la classe choisit sa sous-classe (3 dans le SRD). */
    subclassId: ruleId.nullish(),
    /** PV gagnés : `max` (imposé au niveau 1), `average` ou `roll` avec `hpRoll`. */
    hpMethod: hpMethodSchema.default('average'),
    /** Résultat du dé de vie si `hpMethod` vaut `roll` (lancé par le serveur, #26). */
    hpRoll: z.int().min(1).nullish(),
    /** Augmentation de caractéristique (capacité « Ability Score Improvement ») : +2, ou +1 et +1. */
    abilityIncrease: abilityValues(z.int().min(1).max(2)).optional(),
    /** Don choisi à la place, ou en plus quand la capacité le donne. */
    featId: ruleId.nullish(),
    /** Compétences choisies pour l'expertise (Roublard, Barde…). */
    expertise: z.array(skillSchema).optional(),
  })
  .meta({ id: 'CharacterLevel' });

/** Objet porté (table inventory_item). */
export const inventoryItemSchema = z
  .object({
    itemId: ruleId,
    quantity: z.int().min(1).default(1),
    /** Porté ou tenu : compte pour la CA (armure, bouclier). */
    equipped: z.boolean().default(false),
    attuned: z.boolean().default(false),
  })
  .meta({ id: 'InventoryItem' });

export const characterDraftSchema = z
  .object({
    speciesId: ruleId.nullish(),
    /** Taille choisie, pour une espèce qui laisse le choix (Humain : Moyen ou Petit). */
    size: z.enum(CREATURE_SIZES).nullish(),
    backgroundId: ruleId.nullish(),
    abilityMethod: abilityMethodSchema.nullish(),
    /** Valeurs de base, avant tout bonus. */
    baseAbilities: abilityValues(z.int().min(1).max(30)).optional(),
    /** Bonus de l'historique : +2 et +1, ou +1, +1 et +1, sur ses caractéristiques proposées. */
    backgroundBonuses: abilityValues(z.int().min(1).max(2)).optional(),
    /**
     * Maîtrises de compétences choisies : celles de la classe, de l'espèce (Humain, Elfe) ou d'un
     * don. Celles de l'historique sont données d'office et ne sont pas répétées ici.
     */
    skills: z.array(skillSchema).default([]),
    /** Don d'origine en plus de celui de l'historique (trait Polyvalent de l'Humain). */
    originFeatId: ruleId.nullish(),
    levels: z.array(characterLevelSchema).max(20).default([]),
    inventory: z.array(inventoryItemSchema).default([]),
  })
  .meta({ id: 'CharacterDraft' });

export type CharacterDraft = z.infer<typeof characterDraftSchema>;
export type CharacterDraftInput = z.input<typeof characterDraftSchema>;
export type CharacterLevel = z.infer<typeof characterLevelSchema>;
export type InventoryItem = z.infer<typeof inventoryItemSchema>;
