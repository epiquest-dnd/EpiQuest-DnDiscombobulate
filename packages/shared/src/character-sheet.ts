import { z } from 'zod';
import { fieldErrorSchema } from './api-error.ts';
import { abilitySchema, CREATURE_SIZES, skillSchema } from './rules.ts';

// Réponse de l'API du moteur de règles (issue #29) : fiche calculée, problèmes du brouillon et
// choix encore possibles. Le moteur (packages/rules-engine) produit ces types ; le web et le
// mobile les lisent. Calculs : docs/technique/moteur-de-regles.md.

const abilityRecord = <T extends z.ZodType>(value: T) =>
  z.object({
    STR: value,
    DEX: value,
    CON: value,
    INT: value,
    WIS: value,
    CHA: value,
  });

export const proficiencySchema = z.enum(['none', 'proficient', 'expertise']);

export const abilitySheetSchema = z.object({
  score: z.int(),
  modifier: z.int(),
  savingThrow: z.object({ bonus: z.int(), proficient: z.boolean() }),
});

export const skillSheetSchema = z.object({
  ability: abilitySchema,
  bonus: z.int(),
  proficiency: proficiencySchema,
});

export const armorClassSheetSchema = z.object({
  value: z.int(),
  /** D'où vient la base : sans armure (10 + Dex), armure portée, ou Défense sans armure. */
  base: z.enum(['unarmored', 'armor', 'unarmoredDefense']),
  armorId: z.string().nullable(),
  shieldId: z.string().nullable(),
});

export const spellcastingSheetSchema = z.object({
  classId: z.string(),
  ability: abilitySchema,
  saveDc: z.int(),
  attackBonus: z.int(),
  /** Emplacements des sorts de niveau 1 à 9 (index 0 = niveau 1). */
  slots: z.array(z.int()),
  pactMagic: z.object({ slots: z.int(), slotLevel: z.int() }).nullable(),
  cantrips: z.int().nullable(),
  preparedSpells: z.int().nullable(),
});

export const characterSheetSchema = z
  .object({
    level: z.int(),
    classId: z.string(),
    subclassId: z.string().nullable(),
    proficiencyBonus: z.int(),
    abilities: abilityRecord(abilitySheetSchema),
    skills: z.record(skillSchema, skillSheetSchema),
    passivePerception: z.int(),
    initiative: z.int(),
    size: z.enum(CREATURE_SIZES),
    speedFt: z.int(),
    armorClass: armorClassSheetSchema,
    hitPoints: z.object({
      max: z.int(),
      hitDice: z.object({ die: z.int(), count: z.int() }),
    }),
    spellcasting: spellcastingSheetSchema.nullable(),
    carrying: z.object({
      weightLb: z.number(),
      capacityLb: z.number(),
      dragLiftPushLb: z.number(),
      overCapacity: z.boolean(),
    }),
  })
  .meta({ id: 'CharacterSheet' });

/**
 * Choix qu'il reste à faire, d'après le brouillon et les données de règles : de quoi guider
 * l'assistant de création sans qu'il connaisse les règles. `null` : rien à choisir.
 */
export const characterChoicesSchema = z
  .object({
    /** Tailles permises par l'espèce, quand elle laisse le choix. */
    size: z.array(z.enum(CREATURE_SIZES)).nullable(),
    /** Caractéristiques auxquelles l'historique peut donner +2/+1 ou +1/+1/+1. */
    backgroundBonuses: z.object({ abilities: z.array(abilitySchema) }).nullable(),
    /** Compétences de la classe : combien en choisir, parmi lesquelles (hors celles déjà données). */
    classSkills: z.object({ count: z.int(), options: z.array(skillSchema) }).nullable(),
    /** Sous-classe à choisir, une fois son niveau atteint. */
    subclass: z.object({ level: z.int(), options: z.array(z.string()) }).nullable(),
    /** Niveaux qui donnent une augmentation de caractéristique (ou un don) pas encore choisie. */
    abilityScoreImprovementLevels: z.array(z.int()),
    /** Prochain niveau possible, `null` au niveau 20 ou sans classe. */
    nextLevel: z.int().nullable(),
  })
  .meta({ id: 'CharacterChoices' });

/** Problème du brouillon : FieldError avec un message anglais lisible, pour les développeurs. */
export const characterIssueSchema = fieldErrorSchema
  .extend({ message: z.string() })
  .meta({ id: 'CharacterIssue' });

export const characterComputationSchema = z
  .object({
    /** Fiche calculée ; `null` s'il manque une classe au niveau 1 ou une caractéristique. */
    sheet: characterSheetSchema.nullable(),
    /** Ce qui empêche de valider le brouillon, champ par champ. */
    issues: z.array(characterIssueSchema),
    choices: characterChoicesSchema,
    /**
     * Le brouillon peut devenir un personnage `complete` : fiche calculée, espèce et historique
     * choisis, aucun problème. Les choix encore ouverts (compétences…) sont validés avec #32.
     */
    complete: z.boolean(),
  })
  .meta({ id: 'CharacterComputation' });

export type CharacterSheetDto = z.infer<typeof characterSheetSchema>;
export type CharacterChoices = z.infer<typeof characterChoicesSchema>;
export type CharacterIssue = z.infer<typeof characterIssueSchema>;
export type CharacterComputation = z.infer<typeof characterComputationSchema>;
