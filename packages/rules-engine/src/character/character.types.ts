import type { Ability, CreatureSize, FieldError, Skill } from '@epiquest/shared';

// Données de règles lues par le calcul de la fiche (docs/technique/moteur-de-regles.md).
// Elles viennent des colonnes `data` du schéma rules (donnees-de-regles.md §4) : le serveur
// les charge et les passe au moteur, qui ne connaît ni la base ni l'API.

export type ArmorCategory = 'light' | 'medium' | 'heavy' | 'shield';

export type ClassProgression = {
  /** Index 0 = niveau 1. */
  proficiencyBonus: number[];
  /** Par niveau de personnage, emplacements des sorts de niveau 1 à 9. */
  spellSlots: number[][] | null;
  /** Magie de pacte (Occultiste) : nombre d'emplacements et leur niveau, par niveau de personnage. */
  pactMagic: { slots: number[]; slotLevel: number[] } | null;
  cantrips: number[] | null;
  preparedSpells: number[] | null;
};

export type ClassRules = {
  id: string;
  hitDie: number;
  spellcastingAbility: Ability | null;
  savingThrows: Ability[];
  skillChoices: { count: number; options: Skill[] };
  armorTraining: ArmorCategory[];
  /** Défense sans armure : CA = 10 + ces modificateurs, quand on ne porte pas d'armure. */
  unarmoredDefense: { abilities: Ability[]; shieldAllowed: boolean } | null;
  progression: ClassProgression;
};

export type SubclassRules = { id: string; classId: string; level: number };

export type SpeciesRules = {
  id: string;
  /** Tailles possibles, celle par défaut en tête. */
  sizes: CreatureSize[];
  speedFt: number | null;
  /** PV max en plus à chaque niveau (Ténacité naine). */
  hpBonusPerLevel: number;
};

export type BackgroundRules = {
  id: string;
  featId: string | null;
  /** Caractéristiques auxquelles l'historique peut donner +2/+1 ou +1/+1/+1. */
  abilityScores: Ability[];
  skillProficiencies: Skill[];
};

export type FeatRules = { id: string; initiativeBonus: 'proficiencyBonus' | null };

export type ItemRules = {
  id: string;
  weightLb: number | null;
  armor: {
    category: ArmorCategory;
    acBase: number;
    addDexModifier: boolean;
    maxDexModifier: number | null;
    strengthRequired: number | null;
  } | null;
};

/** Accès aux données de règles par identifiant ; `undefined` pour un identifiant inconnu. */
export type RulesLookup = {
  class(id: string): ClassRules | undefined;
  subclass(id: string): SubclassRules | undefined;
  species(id: string): SpeciesRules | undefined;
  background(id: string): BackgroundRules | undefined;
  feat(id: string): FeatRules | undefined;
  item(id: string): ItemRules | undefined;
};

// --- Fiche calculée ---------------------------------------------------------

export type Proficiency = 'none' | 'proficient' | 'expertise';

export type AbilitySheet = {
  score: number;
  modifier: number;
  savingThrow: { bonus: number; proficient: boolean };
};

export type SkillSheet = { ability: Ability; bonus: number; proficiency: Proficiency };

export type ArmorClassSheet = {
  value: number;
  /** D'où vient la base : sans armure (10 + Dex), armure portée, ou Défense sans armure. */
  base: 'unarmored' | 'armor' | 'unarmoredDefense';
  armorId: string | null;
  shieldId: string | null;
};

export type SpellcastingSheet = {
  classId: string;
  ability: Ability;
  saveDc: number;
  attackBonus: number;
  /** Emplacements des sorts de niveau 1 à 9 (index 0 = niveau 1). */
  slots: number[];
  pactMagic: { slots: number; slotLevel: number } | null;
  cantrips: number | null;
  preparedSpells: number | null;
};

export type CharacterSheet = {
  level: number;
  classId: string;
  subclassId: string | null;
  proficiencyBonus: number;
  abilities: Record<Ability, AbilitySheet>;
  skills: Record<Skill, SkillSheet>;
  passivePerception: number;
  initiative: number;
  size: CreatureSize;
  speedFt: number;
  armorClass: ArmorClassSheet;
  hitPoints: { max: number; hitDice: { die: number; count: number } };
  spellcasting: SpellcastingSheet | null;
  carrying: { weightLb: number; capacityLb: number; dragLiftPushLb: number; overCapacity: boolean };
};

/**
 * Résultat du calcul. `sheet` vaut `null` quand il manque l'essentiel (une classe au niveau 1,
 * les six caractéristiques). `issues` liste ce qui empêche de valider le brouillon, champ par
 * champ, au format FieldError de l'API (code à traduire côté client, ADR-0004).
 */
export type CharacterResult = { sheet: CharacterSheet | null; issues: FieldError[] };
